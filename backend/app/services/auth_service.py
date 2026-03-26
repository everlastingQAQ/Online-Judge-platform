"""Authentication service helpers."""

from sqlalchemy.orm import Session

from app.core.security import verify_password
from app.models.user import User
from app.services.user_service import get_user_by_email, get_user_by_username


def authenticate_user(db: Session, login: str, password: str) -> User | None:
    """Validate credentials by email or username and return the active user when valid."""
    login_value = (login or "").strip()
    user = get_user_by_email(db, login_value)
    if user is None:
        user = get_user_by_username(db, login_value)
    if user is None:
        return None

    if not verify_password(password, user.password_hash):
        return None

    if not user.is_active:
        return None

    return user
