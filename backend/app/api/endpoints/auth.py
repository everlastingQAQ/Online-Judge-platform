"""Authentication endpoints."""

from datetime import timedelta
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.core.config import settings
from app.core.security import create_access_token
from app.models.user import User
from app.schemas.auth import LoginRequest, TokenResponse
from app.schemas.user import UserActionMessage, UserAvatarUpdate, UserCreate, UserEmailUpdate, UserPasswordUpdate, UserRead
from app.services.avatar_service import (
    AVATAR_UPLOAD_MAX_BYTES,
    DEFAULT_MINECRAFT_AVATAR_NAME,
    build_uploaded_avatar_path,
    is_valid_avatar_key,
    normalize_avatar_content_type,
    normalize_uploaded_avatar,
    pick_random_avatar_key,
    remove_uploaded_avatar_file,
    sanitize_avatar_name,
)
from app.services.auth_service import authenticate_user
from app.services.user_service import (
    create_user,
    get_user_by_email,
    get_user_by_username,
    update_user_avatar,
    update_user_email,
    update_user_password,
    validate_user_password,
)

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=UserRead, status_code=status.HTTP_201_CREATED)
def register_user(payload: UserCreate, db: Session = Depends(get_db)) -> User:
    """Register a new user with basic duplicate checks."""
    if get_user_by_username(db, payload.username):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Username already exists")

    if get_user_by_email(db, payload.email):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Email already exists")

    return create_user(db, payload)


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    """Authenticate a user and return a JWT access token."""
    user = authenticate_user(db, payload.login, payload.password)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username/email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    access_token = create_access_token(
        subject=str(user.id),
        expires_delta=timedelta(minutes=settings.access_token_expire_minutes),
    )
    return TokenResponse(access_token=access_token, user=UserRead.model_validate(user))


@router.get("/me", response_model=UserRead)
def read_current_user(current_user: User = Depends(get_current_user)) -> User:
    """Return the currently authenticated user."""
    return current_user


@router.patch("/me/email", response_model=UserRead)
def change_current_user_email(
    payload: UserEmailUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> User:
    """Change the current user's email after validating the current password."""
    if not validate_user_password(current_user, payload.current_password):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect")

    existing = get_user_by_email(db, payload.email)
    if existing and existing.id != current_user.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Email already exists")

    return update_user_email(db, current_user, payload.email)


@router.patch("/me/password", response_model=UserActionMessage)
def change_current_user_password(
    payload: UserPasswordUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> UserActionMessage:
    """Change the current user's password after validating the current password."""
    if not validate_user_password(current_user, payload.current_password):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect")

    if payload.current_password == payload.new_password:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="New password must be different")

    update_user_password(db, current_user, payload.new_password)
    return UserActionMessage(message="Password updated successfully")


@router.patch("/me/avatar", response_model=UserRead)
def change_current_user_avatar(
    payload: UserAvatarUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> User:
    """Change the current user's generated default avatar."""
    if not is_valid_avatar_key(payload.avatar_key):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Avatar must be 1-16 letters, digits, or underscores",
        )

    avatar_seed = (
        pick_random_avatar_key()
        if payload.avatar_key == "random"
        else sanitize_avatar_name(payload.avatar_key)
        or sanitize_avatar_name(current_user.username)
        or DEFAULT_MINECRAFT_AVATAR_NAME
    )
    old_avatar = current_user.avatar_key

    user = update_user_avatar(db, current_user, avatar_seed)
    remove_uploaded_avatar_file(settings.public_upload_dir, old_avatar)
    return user


@router.post("/me/avatar/upload", response_model=UserRead)
async def upload_current_user_avatar(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> User:
    """Upload a custom avatar image for the current user."""
    if not settings.public_upload_dir:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Avatar uploads are not configured")

    upload_dir = Path(settings.public_upload_dir)
    if not upload_dir.exists():
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Avatar upload directory is unavailable")

    content_type = normalize_avatar_content_type(file.content_type, file.filename)
    if content_type not in {"image/png", "image/jpeg", "image/webp", "image/gif"}:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Avatar image must be png, jpg, webp, or gif")

    body = await file.read()
    if not body:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Avatar image is empty")
    if len(body) > 2 * 1024 * 1024:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Avatar image must be 2MB or smaller")

    try:
        normalized_body, normalized_content_type = normalize_uploaded_avatar(body)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Avatar image could not be processed") from exc

    old_avatar = current_user.avatar_key
    file_path, public_path = build_uploaded_avatar_path(
        public_upload_dir=settings.public_upload_dir,
        public_upload_url_prefix=settings.public_upload_url_prefix,
        user_id=current_user.id,
        content_type=normalized_content_type,
    )
    if len(normalized_body) > AVATAR_UPLOAD_MAX_BYTES:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Avatar image must be 512KB or smaller")
    file_path.write_bytes(normalized_body)

    try:
        user = update_user_avatar(db, current_user, public_path)
    except Exception:
        if file_path.exists():
            file_path.unlink()
        raise

    remove_uploaded_avatar_file(settings.public_upload_dir, old_avatar)
    return user
