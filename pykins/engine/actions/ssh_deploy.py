"""SSH Deploy action plugin."""

import asyncio
import os
import tempfile
import time
from typing import Callable, Awaitable
from pykins.schemas.pipeline import StepDefinition
from pykins.engine.step_runner import StepResult

async def run_ssh_deploy(
    step: StepDefinition,
    env: dict[str, str],
    log_callback: Callable[[str], Awaitable[None]] | None = None,
    cancel_event: asyncio.Event | None = None,
) -> StepResult:
    """Run a script over SSH safely."""
    start_time = time.monotonic()
    args = step.with_args or {}
    
    host = args.get("host")
    user = args.get("user")
    key = args.get("key")
    script = args.get("script")
    
    if not all([host, user, key, script]):
        return StepResult(
            name=step.name or "ssh-deploy",
            exit_code=1,
            output="Missing required arguments in 'with'. Need host, user, key, and script.",
            duration_ms=0,
            success=False
        )

    # Resolve environment variables in host, user, key
    def resolve_vars(text: str) -> str:
        res = text
        for k, v in env.items():
            res = res.replace(f"%{k}%", v)
        return res
        
    host = resolve_vars(host)
    user = resolve_vars(user)
    key = resolve_vars(key)

    if log_callback:
        await log_callback(f"\n{'='*60}")
        await log_callback(f"▶ Action: {step.name or 'ssh-deploy'}")
        await log_callback(f"  Host: {user}@{host}")
        await log_callback(f"{'='*60}\n")
        
    # Write key to secure temporary file
    fd, key_path = tempfile.mkstemp(suffix=".pem")
    try:
        os.write(fd, key.replace("\\r\\n", "\n").replace("\\n", "\n").encode("utf-8"))
        if not key.endswith("\n"):
            os.write(fd, b"\n")
        os.close(fd)
        
        # On Windows, set basic permissions (icacls could be used if strictly needed, but temp file is usually safe enough for local runner)
        if os.name == "nt":
            import subprocess
            subprocess.run(["icacls", key_path, "/inheritance:r"], capture_output=True)
            subprocess.run(["icacls", key_path, "/grant:r", f"{os.environ.get('USERNAME')}:(R)"], capture_output=True)
        else:
            os.chmod(key_path, 0o600)
            
        # Write script to temporary file to pipe it
        script_fd, script_path = tempfile.mkstemp(suffix=".sh")
        os.write(script_fd, script.encode("utf-8"))
        os.close(script_fd)
        
        try:
            # Execute SSH
            cmd = ["ssh", "-i", key_path, "-o", "StrictHostKeyChecking=no", f"{user}@{host}", "bash -s"]
            
            with open(script_path, "rb") as f:
                proc = await asyncio.create_subprocess_exec(
                    *cmd,
                    stdin=f,
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.STDOUT
                )
                
                output_lines = []
                assert proc.stdout is not None
                
                async def read_output():
                    async for line_bytes in proc.stdout:
                        line = line_bytes.decode("utf-8", errors="replace").rstrip()
                        output_lines.append(line)
                        if log_callback:
                            await log_callback(line)
                            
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
                            await log_callback("\n⚠ Action ABORTED by user")
                        return StepResult(name=step.name or "ssh-deploy", exit_code=-1, output="\n".join(output_lines), duration_ms=elapsed, success=False)
                else:
                    await asyncio.wait_for(read_output(), timeout=step.timeout)
                    
                await proc.wait()
                
                elapsed = int((time.monotonic() - start_time) * 1000)
                returncode = proc.returncode or 0
                success = returncode == 0
                
                if log_callback:
                    status = "✓ PASSED" if success else f"✗ FAILED (exit code {returncode})"
                    await log_callback(f"\n{status} in {elapsed}ms")

                return StepResult(name=step.name or "ssh-deploy", exit_code=returncode, output="\n".join(output_lines), duration_ms=elapsed, success=success)
                
        finally:
            try:
                os.unlink(script_path)
            except Exception:
                pass

    finally:
        try:
            if os.name == "nt":
                subprocess.run(["icacls", key_path, "/reset"], capture_output=True)
            os.unlink(key_path)
        except Exception:
            pass
