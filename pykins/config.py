"""Application configuration using Pydantic Settings."""

import os
import secrets
from pathlib import Path

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    """Global application settings, loaded from environment variables."""

    # Application
    APP_NAME: str = "Pykins"
    APP_VERSION: str = "0.1.0"
    DEBUG: bool = True

    # Server
    SERVER_HOST: str = "0.0.0.0"
    SERVER_PORT: int = 8000

    # Database
    DATABASE_URL: str = "sqlite+aiosqlite:///./pykins.db"

    # Security
    SECRET_KEY: str = secrets.token_urlsafe(32)
    ENCRYPTION_KEY: str = secrets.token_urlsafe(32)
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24  # 24 hours
    ALGORITHM: str = "HS256"

    # Paths
    BASE_DIR: Path = Path(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    WORKSPACE_DIR: Path = Path("workspaces")
    ARTIFACT_DIR: Path = Path("artifacts")
    LOG_DIR: Path = Path("logs")

    # Build execution
    MAX_EXECUTORS: int = 4
    DEFAULT_STEP_TIMEOUT: int = 3600  # 1 hour
    DEFAULT_PIPELINE_TIMEOUT: int = 7200  # 2 hours

    # Default admin
    DEFAULT_ADMIN_USERNAME: str = "admin"
    DEFAULT_ADMIN_PASSWORD: str = "admin"
    DEFAULT_ADMIN_EMAIL: str = "admin@pykins.local"

    model_config = {
        "env_prefix": "PYKINS_",
        "env_file": ".env",
        "case_sensitive": True,
    }

    def ensure_dirs(self) -> None:
        """Create necessary directories if they don't exist."""
        for d in [self.WORKSPACE_DIR, self.ARTIFACT_DIR, self.LOG_DIR]:
            d.mkdir(parents=True, exist_ok=True)


settings = Settings()
