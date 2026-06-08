"""YAML pipeline parser — converts pipeline YAML into validated PipelineDefinition objects."""

import yaml

from pykins.schemas.pipeline import PipelineDefinition


class PipelineParseError(Exception):
    """Raised when pipeline YAML is invalid."""
    pass


def parse_pipeline(yaml_str: str) -> PipelineDefinition:
    """
    Parse a YAML pipeline definition string into a validated PipelineDefinition.

    Args:
        yaml_str: Raw YAML string defining the pipeline.

    Returns:
        A validated PipelineDefinition object.

    Raises:
        PipelineParseError: If the YAML is malformed or fails validation.
    """
    try:
        raw = yaml.safe_load(yaml_str)
    except yaml.YAMLError as e:
        raise PipelineParseError(f"Invalid YAML syntax: {e}") from e

    if not isinstance(raw, dict):
        raise PipelineParseError("Pipeline YAML must be a mapping (dict) at the top level.")

    # Support both top-level keys and nested under 'pipeline:'
    pipeline_data = raw.get("pipeline", raw)

    if not isinstance(pipeline_data, dict):
        raise PipelineParseError("Pipeline definition must be a mapping.")

    if "stages" not in pipeline_data:
        raise PipelineParseError("Pipeline must define at least one 'stages' list.")

    # Validate stage names are unique
    stage_names = [s.get("name", "") for s in pipeline_data.get("stages", []) if isinstance(s, dict)]
    duplicates = [n for n in stage_names if stage_names.count(n) > 1]
    if duplicates:
        raise PipelineParseError(f"Duplicate stage names: {set(duplicates)}")

    try:
        pipeline = PipelineDefinition(**pipeline_data)
        
        # Validate that each step has either run or uses, but not both
        for stage in pipeline.stages:
            for step in stage.steps:
                if step.run and step.uses:
                    raise ValueError(f"Step '{step.name or 'unnamed'}' cannot have both 'run' and 'uses'")
                if not step.run and not step.uses:
                    raise ValueError(f"Step '{step.name or 'unnamed'}' must have either 'run' or 'uses'")
                    
    except Exception as e:
        raise PipelineParseError(f"Pipeline validation failed: {e}") from e

    return pipeline


def validate_pipeline_yaml(yaml_str: str) -> tuple[bool, str | None]:
    """
    Validate a pipeline YAML string without executing it.

    Returns:
        Tuple of (is_valid, error_message).
    """
    try:
        parse_pipeline(yaml_str)
        return True, None
    except PipelineParseError as e:
        return False, str(e)
