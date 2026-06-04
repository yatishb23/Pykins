"""Pipeline executor — the core build engine that runs pipeline stages and steps."""

import asyncio
import time
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from pykins.database import async_session
from pykins.engine.log_streamer import LogStreamer, log_hub
from pykins.engine.parser import parse_pipeline, PipelineParseError
from pykins.engine.step_runner import run_step
from pykins.engine.workspace import create_workspace, cleanup_workspace, get_log_path
from pykins.models.build import Build, BuildStatus
from pykins.models.job import Job
from pykins.models.stage import StageExecution, StageStatus
from pykins.schemas.pipeline import PipelineDefinition, StageDefinition


# Track active builds for cancellation
_active_builds: dict[int, asyncio.Event] = {}


def get_cancel_event(build_id: int) -> asyncio.Event | None:
    """Get the cancellation event for an active build."""
    return _active_builds.get(build_id)


async def execute_build(build_id: int) -> None:
    """
    Execute a build end-to-end: parse pipeline, run stages, update statuses.

    This is the main entry point called by the queue consumer.

    Args:
        build_id: The database ID of the Build to execute.
    """
    cancel_event = asyncio.Event()
    _active_builds[build_id] = cancel_event

    try:
        async with async_session() as session:
            # Load build and job
            build = await session.get(Build, build_id)
            if not build:
                return

            job = await session.get(Job, build.job_id)
            if not job:
                build.status = BuildStatus.FAILURE
                build.error_message = "Job not found"
                await session.commit()
                return

            # Parse pipeline
            try:
                pipeline = parse_pipeline(job.pipeline_yaml)
            except PipelineParseError as e:
                build.status = BuildStatus.FAILURE
                build.error_message = f"Pipeline parse error: {e}"
                build.started_at = datetime.now(timezone.utc)
                build.finished_at = datetime.now(timezone.utc)
                build.duration_ms = 0
                await session.commit()
                return

            # Create workspace and log streamer
            workspace = create_workspace(job.name, build.build_number)
            log_path = get_log_path(job.name, build.build_number)
            streamer = log_hub.create_streamer(build_id, log_path)
            await streamer.start()

            # Update build status to RUNNING
            build.status = BuildStatus.RUNNING
            build.started_at = datetime.now(timezone.utc)
            build.log_path = str(log_path)
            await session.commit()

            start_time = time.monotonic()

            await streamer.write_line(f"╔{'═'*58}╗")
            await streamer.write_line(f"║  PYKINS BUILD #{build.build_number:<41}  ║")
            await streamer.write_line(f"║  Job: {job.name:<49}  ║")
            await streamer.write_line(f"║  Trigger: {build.trigger:<45}  ║")
            await streamer.write_line(f"╚{'═'*58}╝")
            await streamer.write_line("")

            # Clone Repository if configured
            if job.scm_url:
                await streamer.write_line(f"\n{'─'*60}")
                await streamer.write_line("📥 SCM Checkout")
                await streamer.write_line(f"{'─'*60}")
                await streamer.write_line(f"Cloning {job.scm_url} (branch: {job.scm_branch})...")
                try:
                    from pykins.scm.git import clone_repo
                    sha = await clone_repo(job.scm_url, job.scm_branch, workspace)
                    await streamer.write_line(f"✓ Checked out {sha[:7]}")
                except Exception as e:
                    build.status = BuildStatus.FAILURE
                    build.error_message = f"SCM checkout failed: {e}"
                    await streamer.write_line(f"✗ ERROR: {build.error_message}")
                    await streamer.stop()
                    await session.commit()
                    return

            # Create stage execution records
            stage_records: list[StageExecution] = []
            for i, stage_def in enumerate(pipeline.stages):
                stage = StageExecution(
                    build_id=build_id,
                    name=stage_def.name,
                    status=StageStatus.PENDING,
                    order=i,
                )
                session.add(stage)
                stage_records.append(stage)
            await session.commit()

            # Set up environment
            env = dict(pipeline.environment or {})
            env["PYKINS_JOB_NAME"] = job.name
            env["PYKINS_BUILD_NUMBER"] = str(build.build_number)
            env["PYKINS_WORKSPACE"] = str(workspace)

            if build.parameters:
                for k, v in build.parameters.items():
                    env[f"PYKINS_PARAM_{k.upper()}"] = str(v)

            # Fetch all secrets securely from the database for the user who triggered the build
            secrets = {}
            if build.triggered_by_user_id:
                try:
                    from pykins.services.secret_service import get_all_secrets
                    from pykins.security.encryption import decrypt_data
                    
                    db_secrets = await get_all_secrets(session, user_id=build.triggered_by_user_id)
                    for secret in db_secrets:
                        try:
                            decrypted = decrypt_data(secret.value_encrypted)
                            secrets[secret.name] = decrypted.get("value", "")
                        except Exception as e:
                            logger.error(f"Failed to decrypt secret {secret.name}: {e}")
                except Exception as e:
                    logger.error(f"Failed to load secrets from DB: {e}")
            env.update(secrets)

            # Execute stages
            build_success = True
            for stage_def, stage_record in zip(pipeline.stages, stage_records):
                if cancel_event.is_set():
                    stage_record.status = StageStatus.SKIPPED
                    await session.commit()
                    build_success = False
                    continue

                # Evaluate 'when' condition (simple evaluation)
                if stage_def.when:
                    should_run = _evaluate_when(stage_def.when, env, build)
                    if not should_run:
                        await streamer.write_line(
                            f"\n⏭ Skipping stage '{stage_def.name}' (when: {stage_def.when})"
                        )
                        stage_record.status = StageStatus.SKIPPED
                        await session.commit()
                        continue

                # Run the stage
                stage_success = await _execute_stage(
                    stage_def=stage_def,
                    stage_record=stage_record,
                    workspace=workspace,
                    env=env,
                    streamer=streamer,
                    session=session,
                    cancel_event=cancel_event,
                )

                if not stage_success and not stage_def.allow_failure:
                    build_success = False
                    # Skip remaining stages
                    for remaining in stage_records[stage_records.index(stage_record) + 1:]:
                        remaining.status = StageStatus.SKIPPED
                    await session.commit()
                    break

            # Run post actions
            if pipeline.post:
                await _run_post_actions(
                    pipeline.post, build_success, workspace, env, streamer, cancel_event
                )

            # Finalize build
            elapsed = int((time.monotonic() - start_time) * 1000)
            if cancel_event.is_set():
                build.status = BuildStatus.ABORTED
                await streamer.write_line(f"\n\n🚫 BUILD ABORTED after {elapsed}ms")
            elif build_success:
                build.status = BuildStatus.SUCCESS
                await streamer.write_line(f"\n\n✅ BUILD SUCCESS in {elapsed}ms")
            else:
                build.status = BuildStatus.FAILURE
                await streamer.write_line(f"\n\n❌ BUILD FAILED in {elapsed}ms")

            build.finished_at = datetime.now(timezone.utc)
            build.duration_ms = elapsed
            await session.commit()

            # Cleanup
            await streamer.stop()
            log_hub.remove_streamer(build_id)

    except Exception as e:
        # Last-resort error handling
        try:
            async with async_session() as session:
                build = await session.get(Build, build_id)
                if build:
                    build.status = BuildStatus.FAILURE
                    build.error_message = f"Unexpected error: {e}"
                    build.finished_at = datetime.now(timezone.utc)
                    await session.commit()
        except Exception:
            pass
    finally:
        _active_builds.pop(build_id, None)


async def _execute_stage(
    stage_def: StageDefinition,
    stage_record: StageExecution,
    workspace: Path,
    env: dict[str, str],
    streamer: LogStreamer,
    session: AsyncSession,
    cancel_event: asyncio.Event,
) -> bool:
    """Execute a single pipeline stage. Returns True if successful."""
    await streamer.write_line(f"\n{'─'*60}")
    await streamer.write_line(f"📋 Stage: {stage_def.name}")
    await streamer.write_line(f"{'─'*60}")

    stage_record.status = StageStatus.RUNNING
    stage_record.started_at = datetime.now(timezone.utc)
    stage_record.log_offset = streamer.line_count
    await session.commit()

    stage_start = time.monotonic()
    success = True

    for step in stage_def.steps:
        if cancel_event.is_set():
            success = False
            break

        result = await run_step(
            step=step,
            workspace=workspace,
            env=env,
            log_callback=streamer.write_line,
            cancel_event=cancel_event,
        )

        if result.failed:
            success = False
            break

    elapsed = int((time.monotonic() - stage_start) * 1000)
    stage_record.finished_at = datetime.now(timezone.utc)
    stage_record.duration_ms = elapsed
    stage_record.status = StageStatus.SUCCESS if success else StageStatus.FAILURE
    await session.commit()

    return success


async def _run_post_actions(post, build_success, workspace, env, streamer, cancel_event):
    """Run post-build actions based on build outcome."""
    await streamer.write_line(f"\n{'─'*60}")
    await streamer.write_line("📌 Post Actions")
    await streamer.write_line(f"{'─'*60}")

    actions = []
    if post.always:
        actions.extend(post.always)
    if build_success and post.success:
        actions.extend(post.success)
    if not build_success and post.failure:
        actions.extend(post.failure)

    for step in actions:
        await run_step(
            step=step,
            workspace=workspace,
            env=env,
            log_callback=streamer.write_line,
            cancel_event=cancel_event,
        )


def _evaluate_when(condition: str, env: dict[str, str], build: Build) -> bool:
    """
    Evaluate a simple 'when' condition.

    Supports:
        - branch == "main"
        - trigger == "webhook"
        - env.VAR_NAME == "value"
    """
    try:
        condition = condition.strip()
        if "==" in condition:
            left, right = condition.split("==", 1)
            left = left.strip()
            right = right.strip().strip('"').strip("'")

            if left == "branch":
                return env.get("PYKINS_BRANCH", "main") == right
            elif left == "trigger":
                return build.trigger == right
            elif left.startswith("env."):
                var_name = left[4:]
                return env.get(var_name, "") == right
            else:
                return env.get(left, "") == right
        elif "!=" in condition:
            left, right = condition.split("!=", 1)
            left = left.strip()
            right = right.strip().strip('"').strip("'")
            return env.get(left, "") != right
        else:
            # Treat as truthy check on env var
            return bool(env.get(condition, ""))
    except Exception:
        return True  # Default to running the stage if condition fails


async def abort_build(build_id: int) -> bool:
    """
    Signal a running build to abort.

    Returns True if the build was found and signaled, False otherwise.
    """
    event = _active_builds.get(build_id)
    if event:
        event.set()
        return True
    return False
