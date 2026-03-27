"""Public avatar caching endpoints."""

from pathlib import Path

from fastapi import APIRouter, HTTPException, status
from fastapi.responses import FileResponse

from app.core.config import settings
from app.services.avatar_service import fetch_and_cache_minecraft_avatar, sanitize_avatar_name

router = APIRouter(prefix="/avatars", tags=["avatars"])


@router.get("/minecraft/{avatar_name}.png")
def read_cached_minecraft_avatar(avatar_name: str) -> FileResponse:
    """Return one locally cached minecraft-style avatar, fetching it on first request."""
    normalized_name = sanitize_avatar_name(avatar_name)
    if not normalized_name:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid avatar name")
    if not settings.public_upload_dir:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Avatar cache is not configured")

    upload_dir = Path(settings.public_upload_dir)
    if not upload_dir.exists():
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Avatar cache directory is unavailable")

    try:
        file_path, _ = fetch_and_cache_minecraft_avatar(
            public_upload_dir=settings.public_upload_dir,
            public_upload_url_prefix=settings.public_upload_url_prefix,
            avatar_name=normalized_name,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Avatar image could not be fetched") from exc

    return FileResponse(
        path=file_path,
        media_type="image/png",
        headers={"Cache-Control": "public, max-age=604800"},
    )
