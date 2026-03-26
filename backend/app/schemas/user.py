"""User-related request and response schemas."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, EmailStr, Field


class UserBase(BaseModel):
    """Shared user fields exposed in request and response models."""

    username: str = Field(min_length=3, max_length=50)
    email: EmailStr
    avatar_key: str | None = None


class UserCreate(UserBase):
    """Payload used to create a new user account."""

    password: str = Field(min_length=6, max_length=128)


class UserRead(UserBase):
    """Public user representation returned by the API."""

    id: int
    role: str
    is_super_admin: bool = False
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class PublicUserRead(BaseModel):
    """Public user representation exposed on public profile pages."""

    id: int
    username: str
    avatar_key: str | None = None
    role: str
    is_super_admin: bool = False
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class UserEmailUpdate(BaseModel):
    """Payload for changing the current user's email."""

    email: EmailStr
    current_password: str = Field(min_length=6, max_length=128)


class UserPasswordUpdate(BaseModel):
    """Payload for changing the current user's password."""

    current_password: str = Field(min_length=6, max_length=128)
    new_password: str = Field(min_length=6, max_length=128)


class UserAvatarUpdate(BaseModel):
    """Payload for changing the current user's avatar."""

    avatar_key: str = Field(min_length=1, max_length=32)


class UserActionMessage(BaseModel):
    """Simple message payload for account actions."""

    message: str


class AdminUserListItem(BaseModel):
    """Compact user representation for admin management screens."""

    id: int
    username: str
    email: EmailStr
    avatar_key: str | None = None
    role: Literal["user", "admin"]
    is_super_admin: bool = False
    is_active: bool
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class AdminUserCreate(BaseModel):
    """Payload for manually creating one account from admin panel."""

    username: str = Field(min_length=3, max_length=50)
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    role: Literal["user", "admin"] = "user"
    is_super_admin: bool = False


class AdminUserUpdate(BaseModel):
    """Payload for editing one account from admin panel."""

    username: str = Field(min_length=3, max_length=50)
    email: EmailStr
    role: Literal["user", "admin"] = "user"
    is_super_admin: bool = False
    is_active: bool = True
    new_password: str | None = Field(default=None, min_length=6, max_length=128)


class AdminUserImportItem(AdminUserCreate):
    """One imported user item."""


class AdminUserImportPayload(BaseModel):
    """Bulk import payload for users."""

    items: list[AdminUserImportItem]


class AdminUserImportErrorItem(BaseModel):
    """Structured import error details."""

    index: int
    username: str | None = None
    email: str | None = None
    field: str | None = None
    message: str


class AdminUserImportResult(BaseModel):
    """Bulk import result payload."""

    created_items: list[AdminUserListItem]
    errors: list[AdminUserImportErrorItem]


class AdminUserGeneratePayload(BaseModel):
    """Payload for generating many accounts at once."""

    prefix: str = Field(min_length=1, max_length=24)
    count: int = Field(ge=1, le=200)
    start_index: int = Field(default=1, ge=1, le=1000000)
    role: Literal["user", "admin"] = "user"
    is_super_admin: bool = False
    email_domain: str = Field(default="users.local", min_length=3, max_length=120)
    password_length: int = Field(default=10, ge=6, le=32)


class AdminGeneratedUserItem(AdminUserListItem):
    """Generated account plus its initial password."""

    generated_password: str


class AdminUserGenerateResult(BaseModel):
    """Batch generate result payload."""

    created_items: list[AdminGeneratedUserItem]
