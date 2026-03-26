"""Role helpers shared by authorization checks."""

from __future__ import annotations

from app.models.user import User

ROLE_USER = "user"
ROLE_ADMIN = "admin"

ADMIN_ROLES = {ROLE_ADMIN}
MANAGEABLE_ROLES = {ROLE_USER, ROLE_ADMIN}


def is_admin_role(role: str | None) -> bool:
    """Return whether the role grants admin-panel access."""
    return str(role or "").strip() in ADMIN_ROLES


def is_super_admin_role(role: str | None) -> bool:
    """Role alone does not imply super-admin capability."""
    return False


def is_admin_user(user: User | None) -> bool:
    """Return whether the user can access admin capabilities."""
    return bool(user and is_admin_role(user.role))


def is_super_admin_user(user: User | None) -> bool:
    """Return whether the user can manage admin privileges."""
    return bool(user and is_admin_role(user.role) and bool(getattr(user, "is_super_admin", False)))
