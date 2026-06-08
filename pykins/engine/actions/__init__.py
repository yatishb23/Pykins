"""Action plugin dispatcher for reusable steps."""

import asyncio
from typing import Callable, Awaitable
from pykins.schemas.pipeline import StepDefinition
from pykins.engine.step_runner import StepResult

from .ssh_deploy import run_ssh_deploy

async def run_action(
    step: StepDefinition,
    env: dict[str, str],
    log_callback: Callable[[str], Awaitable[None]] | None = None,
    cancel_event: asyncio.Event | None = None,
) -> StepResult:
    """Dispatch an action to the appropriate handler."""
    action_name = step.uses
    if not action_name:
        return StepResult(name=step.name or "unnamed", exit_code=1, output="No action specified", duration_ms=0, success=False)
        
    if action_name == "ssh-deploy":
        return await run_ssh_deploy(step, env, log_callback, cancel_event)
        
    return StepResult(
        name=step.name or action_name,
        exit_code=1,
        output=f"Unknown action: {action_name}",
        duration_ms=0,
        success=False
    )
