"""Admin-side user management helpers."""

from __future__ import annotations

from secrets import choice
from string import ascii_letters, digits

from sqlalchemy import Select, func, or_, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.roles import ROLE_ADMIN
from app.core.security import get_password_hash
from app.models.user import User
from app.schemas.user import (
    AdminGeneratedUserItem,
    AdminUserCreate,
    AdminUserGeneratePayload,
    AdminUserImportErrorItem,
    AdminUserImportItem,
    AdminUserListItem,
    AdminUserUpdate,
)
from app.services.avatar_service import pick_default_avatar_key, remove_uploaded_avatar_file, resolve_avatar_name
from app.services.user_service import get_user_by_email, get_user_by_username


def list_admin_users(db: Session, *, keyword: str | None = None) -> list[User]:
    """Return users for the admin list page."""
    stmt: Select[tuple[User]] = select(User).order_by(User.created_at.desc(), User.id.desc())
    normalized = (keyword or "").strip()
    if normalized:
        like = f"%{normalized}%"
        stmt = stmt.where(
            or_(
                User.username.ilike(like),
                User.email.ilike(like),
                User.role.ilike(like),
            )
        )
    return list(db.scalars(stmt))


def get_admin_user_by_id(db: Session, user_id: int) -> User | None:
    """Fetch one user for admin editing."""
    return db.get(User, user_id)


def count_active_super_admins(db: Session) -> int:
    """Return the number of active super-admin accounts."""
    return int(
        db.scalar(
            select(func.count(User.id)).where(
                User.role == ROLE_ADMIN,
                User.is_super_admin.is_(True),
                User.is_active.is_(True),
            )
        )
        or 0
    )


def create_admin_managed_user(db: Session, payload: AdminUserCreate) -> User:
    """Create one user from admin panel with duplicate checks."""
    if get_user_by_username(db, payload.username):
        raise ValueError("用户名已存在")
    if get_user_by_email(db, payload.email):
        raise ValueError("邮箱已存在")

    avatar_seed = resolve_avatar_name(payload.username, payload.username) or pick_default_avatar_key(payload.username)
    user = User(
        username=payload.username.strip(),
        email=payload.email.strip().lower(),
        avatar_key=avatar_seed,
        password_hash=get_password_hash(payload.password),
        role=payload.role,
        is_super_admin=bool(payload.is_super_admin and payload.role == ROLE_ADMIN),
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def update_admin_managed_user(db: Session, user: User, payload: AdminUserUpdate) -> User:
    """Edit an existing account from admin panel."""
    existing_username = get_user_by_username(db, payload.username)
    if existing_username and existing_username.id != user.id:
        raise ValueError("用户名已存在")

    existing_email = get_user_by_email(db, payload.email)
    if existing_email and existing_email.id != user.id:
        raise ValueError("邮箱已存在")

    user.username = payload.username.strip()
    user.email = payload.email.strip().lower()
    user.role = payload.role
    user.is_super_admin = bool(payload.is_super_admin and payload.role == ROLE_ADMIN)
    user.is_active = payload.is_active
    if payload.new_password:
        user.password_hash = get_password_hash(payload.new_password)
    if not user.avatar_key or not user.avatar_key.startswith("/public/upload/"):
        user.avatar_key = resolve_avatar_name(user.avatar_key, user.username)
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def bulk_set_admin_users_active(
    db: Session,
    *,
    user_ids: list[int],
    is_active: bool,
) -> list[User]:
    """Batch enable or disable users."""
    if not user_ids:
        return []

    users = list(db.scalars(select(User).where(User.id.in_(user_ids))))
    user_map = {user.id: user for user in users}

    for user_id in user_ids:
        user = user_map.get(user_id)
        if user is not None:
            user.is_active = is_active

    db.commit()
    return list(db.scalars(select(User).where(User.id.in_(user_ids)).order_by(User.created_at.desc(), User.id.desc())))


def delete_admin_managed_user(db: Session, user: User) -> None:
    """Delete one user account from admin panel."""
    avatar_key = user.avatar_key
    db.delete(user)
    db.commit()
    remove_uploaded_avatar_file(settings.public_upload_dir, avatar_key)


def validate_admin_user_import(db: Session, items: list[AdminUserImportItem]) -> list[AdminUserImportErrorItem]:
    """Validate bulk-import payload and return all discovered errors."""
    errors: list[AdminUserImportErrorItem] = []
    seen_usernames: set[str] = set()
    seen_emails: set[str] = set()

    if not items:
        return [AdminUserImportErrorItem(index=0, field="items", message="导入内容为空")]

    for index, item in enumerate(items, start=1):
        username = item.username.strip()
        email = item.email.strip().lower()
        if username in seen_usernames:
            errors.append(
                AdminUserImportErrorItem(index=index, username=username, email=email, field="username", message="导入内容中用户名重复")
            )
        else:
            seen_usernames.add(username)

        if email in seen_emails:
            errors.append(
                AdminUserImportErrorItem(index=index, username=username, email=email, field="email", message="导入内容中邮箱重复")
            )
        else:
            seen_emails.add(email)

        if get_user_by_username(db, username):
            errors.append(
                AdminUserImportErrorItem(index=index, username=username, email=email, field="username", message="用户名已存在")
            )
        if get_user_by_email(db, email):
            errors.append(
                AdminUserImportErrorItem(index=index, username=username, email=email, field="email", message="邮箱已存在")
            )

    return errors


def create_imported_users(db: Session, items: list[AdminUserImportItem]) -> list[User]:
    """Create many users after validation passed."""
    created: list[User] = []
    for item in items:
        created.append(create_admin_managed_user(db, AdminUserCreate(**item.model_dump())))
    return created


def generate_admin_managed_users(db: Session, payload: AdminUserGeneratePayload) -> list[AdminGeneratedUserItem]:
    """Generate a batch of accounts and return plain passwords once."""
    created_items: list[AdminGeneratedUserItem] = []
    alphabet = ascii_letters + digits

    generated_specs: list[tuple[str, str, str]] = []
    for offset in range(payload.count):
        index = payload.start_index + offset
        username = f"{payload.prefix}{index:03d}"
        email = f"{username}@{payload.email_domain}".lower()
        password = "".join(choice(alphabet) for _ in range(payload.password_length))
        generated_specs.append((username, email, password))

    for offset, (username, email, _) in enumerate(generated_specs, start=1):
        if get_user_by_username(db, username):
            raise ValueError(f"生成失败：用户名 {username} 已存在")
        if get_user_by_email(db, email):
            raise ValueError(f"生成失败：邮箱 {email} 已存在")

    for username, email, password in generated_specs:
        created = create_admin_managed_user(
            db,
            AdminUserCreate(username=username, email=email, password=password, role=payload.role),
        )
        created_items.append(
            AdminGeneratedUserItem(
                **AdminUserListItem.model_validate(created).model_dump(),
                generated_password=password,
            )
        )
    return created_items
