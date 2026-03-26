"""FastAPI application entrypoint."""

from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api.router import api_router
from app.core.config import settings
from app.middleware.rate_limit import RateLimitMiddleware


def create_application() -> FastAPI:
    """Create and configure the FastAPI application."""
    app = FastAPI(title=settings.app_name)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_origin_regex=settings.cors_origin_regex,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.add_middleware(RateLimitMiddleware)
    if settings.public_upload_dir:
        upload_dir = Path(settings.public_upload_dir)
        if upload_dir.is_dir():
            app.mount(
                settings.public_upload_url_prefix.rstrip("/") or "/public/upload",
                StaticFiles(directory=upload_dir),
                name="public_upload",
            )
    app.include_router(api_router, prefix=settings.api_prefix)
    return app


app = create_application()
