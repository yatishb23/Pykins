"""Pykins — FastAPI application entry point."""

import logging
import sys
import asyncio
from contextlib import asynccontextmanager
from pathlib import Path

# Force ProactorEventLoop on Windows to support subprocesses
if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pykins.api import builds, jobs, queue, system, websocket, auth, secrets

from pykins.config import settings
from pykins.database import init_db, close_db, async_session
from pykins.services.queue_service import build_queue
from pykins.services.auth_service import create_default_admin

# Configure logging
from pykins.observability import setup_observability
# (Logging will be configured by setup_observability inside the app init,
# but we can grab the logger here for module level use)
logger = logging.getLogger("pykins")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifecycle manager — startup and shutdown."""
    # === STARTUP ===
    logger.info(f"🚀 Starting {settings.APP_NAME} v{settings.APP_VERSION}")

    # Ensure directories exist
    settings.ensure_dirs()

    # Initialize database
    await init_db()
    logger.info("✅ Database initialized")

    # Create default admin user
    async with async_session() as session:
        admin = await create_default_admin(
            session,
            username=settings.DEFAULT_ADMIN_USERNAME,
            password=settings.DEFAULT_ADMIN_PASSWORD,
            email=settings.DEFAULT_ADMIN_EMAIL,
        )
        if admin:
            logger.info(f"✅ Default admin user created: {admin.username}")
        await session.commit()

    # Start the build queue consumer
    await build_queue.start()
    logger.info(f"✅ Build queue started ({settings.MAX_EXECUTORS} executors)")

    logger.info(f"🌐 Pykins is ready at http://{settings.SERVER_HOST}:{settings.SERVER_PORT}")

    yield

    # === SHUTDOWN ===
    logger.info("🛑 Shutting down Pykins...")
    await build_queue.stop()
    await close_db()
    logger.info("👋 Pykins stopped")


# Create FastAPI application
app = FastAPI(
    title=settings.APP_NAME,
    description="A high-performance CI/CD server built with Python & FastAPI",
    version=settings.APP_VERSION,
    lifespan=lifespan,
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
)

# Setup Observability (Metrics & Structured Logging)
setup_observability(app)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register API routers
from pykins.api.jobs import router as jobs_router
from pykins.api.builds import router as builds_router
from pykins.api.queue import router as queue_router
from pykins.api.system import router as system_router
from pykins.api.auth import router as auth_router
from pykins.api.websocket import router as ws_router
from pykins.api.secrets import router as secrets_router
from pykins.api.webhooks import router as webhooks_router

app.include_router(jobs_router)
app.include_router(builds_router)
app.include_router(queue_router)
app.include_router(system_router)
app.include_router(auth_router)
app.include_router(secrets_router)
app.include_router(ws_router)
app.include_router(webhooks_router)

# Serve static web dashboard
web_dir = Path(__file__).parent.parent / "web"
if web_dir.exists():
    app.mount("/", StaticFiles(directory=str(web_dir), html=True), name="web")


def main():
    """Run the application with uvicorn."""
    import uvicorn
    uvicorn.run(
        "pykins.main:app",
        host=settings.SERVER_HOST,
        port=settings.SERVER_PORT,
        reload=False,  # disabled because writing to workspaces/logs triggers server restarts
        log_level="info",
        loop="asyncio",
    )


if __name__ == "__main__":
    main()
