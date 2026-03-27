"""Admin user management endpoints."""

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.deps import get_current_admin_user, get_db
from app.core.roles import is_admin_role, is_super_admin_user
from app.models.user import User
from app.schemas.user import (
    AdminUserCreate,
    AdminUserGeneratePayload,
    AdminUserGenerateResult,
    AdminUserImportPayload,
    AdminUserImportResult,
    AdminUserListItem,
    AdminUserUpdate,
    UserActionMessage,
)
from app.services.admin_user_service import (
    bulk_set_admin_users_active,
    count_active_super_admins,
    create_admin_managed_user,
    create_imported_users,
    delete_admin_managed_user,
    generate_admin_managed_users,
    get_admin_user_by_id,
    list_admin_users,
    update_admin_managed_user,
    validate_admin_user_import,
)

router = APIRouter(prefix="/admin/users", tags=["admin-users"])


class AdminUserBulkActivePayload(BaseModel):
    """Bulk activate/deactivate payload."""

    ids: list[int] = Field(default_factory=list)
    is_active: bool


def _ensure_super_admin_can_assign_role(current_admin: User, role: str, is_super_admin: bool = False) -> None:
    """Only super admins may assign privileged roles."""
    if is_super_admin and role != "admin":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="super 管理员必须是管理员账号")
    if (is_admin_role(role) or is_super_admin) and not is_super_admin_user(current_admin):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="只有 super 管理员可以设置管理员身份")


def _ensure_super_admin_can_manage_target(current_admin: User, target_user: User) -> None:
    """Only super admins may directly manage existing admin accounts."""
    if (is_admin_role(target_user.role) or target_user.is_super_admin) and not is_super_admin_user(current_admin):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="只有 super 管理员可以修改管理员账号")


@router.get("", response_model=list[AdminUserListItem])
def read_admin_users(
    q: str | None = None,
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> list[AdminUserListItem]:
    """Return users for admin management."""
    return [AdminUserListItem.model_validate(user) for user in list_admin_users(db, keyword=q)]


@router.post("", response_model=AdminUserListItem, status_code=status.HTTP_201_CREATED)
def create_admin_user(
    payload: AdminUserCreate,
    current_admin: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> AdminUserListItem:
    """Create one user or admin account."""
    _ensure_super_admin_can_assign_role(current_admin, payload.role, payload.is_super_admin)
    try:
        user = create_admin_managed_user(db, payload)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return AdminUserListItem.model_validate(user)


@router.post("/import", response_model=AdminUserImportResult, status_code=status.HTTP_201_CREATED)
def import_admin_users(
    payload: AdminUserImportPayload,
    current_admin: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> AdminUserImportResult:
    """Bulk import users from admin panel."""
    for item in payload.items:
        _ensure_super_admin_can_assign_role(current_admin, item.role, item.is_super_admin)
    errors = validate_admin_user_import(db, payload.items)
    if errors:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"message": "导入失败，请修正后重试。", "errors": [item.model_dump() for item in errors]},
        )

    created = create_imported_users(db, payload.items)
    return AdminUserImportResult(
        created_items=[AdminUserListItem.model_validate(user) for user in created],
        errors=[],
    )


@router.post("/generate", response_model=AdminUserGenerateResult, status_code=status.HTTP_201_CREATED)
def generate_admin_users(
    payload: AdminUserGeneratePayload,
    current_admin: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> AdminUserGenerateResult:
    """Generate many accounts at once."""
    _ensure_super_admin_can_assign_role(current_admin, payload.role, payload.is_super_admin)
    try:
        created = generate_admin_managed_users(db, payload)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return AdminUserGenerateResult(created_items=created)


@router.patch("/{user_id}", response_model=AdminUserListItem)
def update_admin_user(
    user_id: int,
    payload: AdminUserUpdate,
    current_admin: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> AdminUserListItem:
    """Edit one account from admin panel."""
    user = get_admin_user_by_id(db, user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    _ensure_super_admin_can_manage_target(current_admin, user)
    if payload.role != user.role or payload.is_super_admin != user.is_super_admin:
        _ensure_super_admin_can_assign_role(current_admin, payload.role, payload.is_super_admin)

    if user.id == current_admin.id and is_super_admin_user(current_admin) and (payload.role != "admin" or not payload.is_super_admin):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="不能移除当前 super 管理员自己的身份")
    if user.is_super_admin and (payload.role != "admin" or not payload.is_super_admin) and count_active_super_admins(db) <= 1:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="系统至少需要保留一个启用中的 super 管理员")
    if user.is_super_admin and not payload.is_active and user.is_active and count_active_super_admins(db) <= 1:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="系统至少需要保留一个启用中的 super 管理员")

    try:
        updated = update_admin_managed_user(db, user, payload)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return AdminUserListItem.model_validate(updated)


@router.post("/bulk-active")
def bulk_update_admin_users_active(
    payload: AdminUserBulkActivePayload,
    current_admin: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
):
    """Batch enable or disable users."""
    ids = [user_id for user_id in dict.fromkeys(payload.ids) if user_id > 0]
    if not ids:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="未选择用户")
    if not payload.is_active and current_admin.id in ids:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="不能停用当前管理员自己")

    target_users = [user for user in (get_admin_user_by_id(db, user_id) for user_id in ids) if user is not None]
    if not is_super_admin_user(current_admin) and any(is_admin_role(user.role) or user.is_super_admin for user in target_users):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="只有 super 管理员可以停用或启用管理员账号")
    active_super_admin_targets = [user for user in target_users if user.is_super_admin and user.is_active]
    if not payload.is_active and active_super_admin_targets and count_active_super_admins(db) <= len(active_super_admin_targets):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="系统至少需要保留一个启用中的 super 管理员")

    updated = bulk_set_admin_users_active(db, user_ids=ids, is_active=payload.is_active)
    return {
        "updated_ids": [user.id for user in updated],
        "updated_count": len(updated),
        "is_active": payload.is_active,
    }


@router.delete("/{user_id}", response_model=UserActionMessage)
def delete_admin_user(
    user_id: int,
    current_admin: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> UserActionMessage:
    """Delete one account from admin panel."""
    if user_id == current_admin.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="不能删除当前管理员自己")

    user = get_admin_user_by_id(db, user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    _ensure_super_admin_can_manage_target(current_admin, user)

    if user.is_super_admin and user.is_active and count_active_super_admins(db) <= 1:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="系统至少需要保留一个启用中的 super 管理员")

    delete_admin_managed_user(db, user)
    return UserActionMessage(message="用户已删除")
