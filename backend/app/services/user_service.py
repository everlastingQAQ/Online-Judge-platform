"""User-related business logic."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import get_password_hash, verify_password
from app.models.user import User
from app.schemas.user import UserCreate


def get_user_by_username(db: Session, username: str) -> User | None:
    """Fetch a user by username."""
    return db.scalar(select(User).where(User.username == username))


def get_user_by_email(db: Session, email: str) -> User | None:
    """Fetch a user by email."""
    return db.scalar(select(User).where(User.email == email))


def create_user(db: Session, payload: UserCreate) -> User:
    """Create and persist a new user."""
    user = User(
        username=payload.username,
        email=payload.email,
        password_hash=get_password_hash(payload.password),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def update_user_email(db: Session, user: User, email: str) -> User:
    """Update and persist the user's email."""
    user.email = email
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def update_user_username(db: Session, user: User, username: str) -> User:
    """Update and persist the user's username."""
    user.username = username
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def update_user_password(db: Session, user: User, new_password: str) -> User:
    """Update and persist the user's password hash."""
    user.password_hash = get_password_hash(new_password)
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def validate_user_password(user: User, plain_password: str) -> bool:
    """Check whether the provided password matches the user's current hash."""
    return verify_password(plain_password, user.password_hash)
