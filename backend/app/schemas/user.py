"""User-related request and response schemas."""

from datetime import datetime

from pydantic import BaseModel, EmailStr, Field


class UserBase(BaseModel):
    """Shared user fields exposed in request and response models."""

    username: str = Field(min_length=3, max_length=50)
    email: EmailStr


class UserCreate(UserBase):
    """Payload used to create a new user account."""

    password: str = Field(min_length=6, max_length=128)


class UserRead(UserBase):
    """Public user representation returned by the API."""

    id: int
    role: str
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class UserEmailUpdate(BaseModel):
    """Payload for changing the current user's email."""

    email: EmailStr
    current_password: str = Field(min_length=6, max_length=128)


class UserUsernameUpdate(BaseModel):
    """Payload for changing the current user's username."""

    username: str = Field(min_length=3, max_length=50)
    current_password: str = Field(min_length=6, max_length=128)


class UserPasswordUpdate(BaseModel):
    """Payload for changing the current user's password."""

    current_password: str = Field(min_length=6, max_length=128)
    new_password: str = Field(min_length=6, max_length=128)


class UserActionMessage(BaseModel):
    """Simple message payload for account actions."""

    message: str
