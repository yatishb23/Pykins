"""Step runner — executes individual build steps as async subprocesses."""

import asyncio
import os
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable, Awaitable

from pykins.schemas.pipeline import StepDefinition


@dataclass
class StepResult:
    """Result of executing a single build step."""
    name: str
    exit_code: int
    output: str
    duration_ms: int
    success: bool

    @property
    def failed(self) -> bool:
        return not self.success


async def run_step(
    step: StepDefinition,
    workspace: Path,
    env: dict[str, str] | None = None,
    log_callback: Callable[[str], Awaitable[None]] | None = None,
    cancel_event: asyncio.Event | None = None,
) -> StepResult:
    """
    Execute a single build step as an async subprocess.

    Args:
        step: The step definition to execute.
        workspace: Working directory for the step.
        env: Environment variables to merge with system env.
        log_callback: Async callback invoked for each output line (for streaming).
        cancel_event: Event that, when set, signals the step should be cancelled.

    Returns:
        StepResult with exit code, output, and timing.
    """
    step_name = step.name or step.run or step.uses or "unnamed step"
    
    # If the step uses a native action plugin
    if step.uses:
        from pykins.engine.actions import run_action
        return await run_action(step, env or {}, log_callback, cancel_event)
        
    command = step.run
    if not command:
        return StepResult(
            name=step_name, exit_code=0, output="(no command)", duration_ms=0, success=True
        )

    # Merge environment
    process_env = os.environ.copy()
    if env:
        process_env.update(env)
    if step.env:
        process_env.update(step.env)

    # Determine working directory
    work_dir = workspace
    if step.working_dir:
        work_dir = workspace / step.working_dir

    start_time = time.monotonic()
    output_lines: list[str] = []

    try:
        if log_callback:
            await log_callback(f"\n{'='*60}")
            await log_callback(f"▶ Step: {step_name}")
            await log_callback(f"  Command: {command}")
            await log_callback(f"{'='*60}\n")

        import sys
        if sys.platform == "win32":
            import subprocess
            import threading

            proc = subprocess.Popen(
                command,
                shell=True,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                stdin=subprocess.DEVNULL,
                cwd=str(work_dir),
                env=process_env,
                text=True,
                bufsize=1,
                encoding="utf-8",
                errors="replace"
            )

            loop = asyncio.get_running_loop()

            async def _safe_log(line):
                output_lines.append(line)
                if log_callback:
                    await log_callback(line)

            def _read_stream():
                for line in proc.stdout:
                    asyncio.run_coroutine_threadsafe(_safe_log(line.rstrip('\r\n')), loop)

            stream_thread = threading.Thread(target=_read_stream)
            stream_thread.daemon = True
            stream_thread.start()

            # Poll process status to avoid ThreadPoolExecutor deadlocks
            while proc.poll() is None:
                if cancel_event and cancel_event.is_set():
                    proc.terminate()
                    try:
                        proc.wait(timeout=5.0)
                    except subprocess.TimeoutExpired:
                        proc.kill()
                        proc.wait()
                    elapsed = int((time.monotonic() - start_time) * 1000)
                    if log_callback:
                        await log_callback("\n⚠ Step ABORTED by user")
                    return StepResult(
                        name=step_name,
                        exit_code=-1,
                        output="\n".join(output_lines),
                        duration_ms=elapsed,
                        success=False,
                    )
                
                if (time.monotonic() - start_time) > step.timeout:
                    proc.terminate()
                    try:
                        proc.wait(timeout=5.0)
                    except subprocess.TimeoutExpired:
                        proc.kill()
                        proc.wait()
                    elapsed = int((time.monotonic() - start_time) * 1000)
                    if log_callback:
                        await log_callback(f"\n⏱ Step TIMED OUT after {step.timeout}s")
                    return StepResult(
                        name=step_name,
                        exit_code=-2,
                        output="\n".join(output_lines),
                        duration_ms=elapsed,
                        success=False,
                    )
                    
                await asyncio.sleep(0.1)

            stream_thread.join(timeout=1.0)
            returncode = proc.returncode or 0

        else:
            proc = await asyncio.create_subprocess_exec(
                "/bin/sh", "-c", command,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.STDOUT,
                cwd=str(work_dir),
                env=process_env,
            )

            async def read_output():
                assert proc.stdout is not None
                async for line_bytes in proc.stdout:
                    line = line_bytes.decode("utf-8", errors="replace").rstrip()
                    output_lines.append(line)
                    if log_callback:
                        await log_callback(line)

            try:
                if cancel_event:
                    read_task = asyncio.create_task(read_output())
                    cancel_task = asyncio.create_task(cancel_event.wait())
                    done, pending = await asyncio.wait(
                        {read_task, cancel_task},
                        timeout=step.timeout,
                        return_when=asyncio.FIRST_COMPLETED,
                    )
                    for task in pending:
                        task.cancel()

                    if cancel_task in done:
                        proc.terminate()
                        await proc.wait()
                        elapsed = int((time.monotonic() - start_time) * 1000)
                        if log_callback:
                            await log_callback("\n⚠ Step ABORTED by user")
                        return StepResult(
                            name=step_name,
                            exit_code=-1,
                            output="\n".join(output_lines),
                            duration_ms=elapsed,
                            success=False,
                        )
                else:
                    await asyncio.wait_for(read_output(), timeout=step.timeout)

                await proc.wait()

            except asyncio.TimeoutError:
                proc.terminate()
                try:
                    await asyncio.wait_for(proc.wait(), timeout=5)
                except asyncio.TimeoutError:
                    proc.kill()
                    await proc.wait()

                elapsed = int((time.monotonic() - start_time) * 1000)
                if log_callback:
                    await log_callback(f"\n⏱ Step TIMED OUT after {step.timeout}s")
                return StepResult(
                    name=step_name,
                    exit_code=-2,
                    output="\n".join(output_lines),
                    duration_ms=elapsed,
                    success=False,
                )
            
            returncode = proc.returncode or 0

        elapsed = int((time.monotonic() - start_time) * 1000)
        success = returncode == 0

        if log_callback:
            status = "✓ PASSED" if success else f"✗ FAILED (exit code {returncode})"
            await log_callback(f"\n{status} in {elapsed}ms")

        return StepResult(
            name=step_name,
            exit_code=returncode,
            output="\n".join(output_lines),
            duration_ms=elapsed,
            success=success,
        )

    except Exception as e:
        import traceback
        tb = traceback.format_exc()
        elapsed = int((time.monotonic() - start_time) * 1000)
        error_msg = f"Step execution error: {repr(e)}\n{tb}"
        if log_callback:
            await log_callback(f"\n✗ ERROR: {error_msg}")
        return StepResult(
            name=step_name,
            exit_code=-3,
            output=error_msg,
            duration_ms=elapsed,
            success=False,
        )
