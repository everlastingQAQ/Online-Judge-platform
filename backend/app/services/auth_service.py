"""Authentication service helpers."""

from sqlalchemy.orm import Session

from app.core.security import verify_password
from app.models.user import User
from app.services.user_service import get_user_by_username


def authenticate_user(db: Session, username: str, password: str) -> User | None:
    """Validate credentials and return the active user when valid."""
    user = get_user_by_username(db, username)
    if user is None:
        return None

    if not verify_password(password, user.password_hash):
        return None

    if not user.is_active:
        return None

    return user
