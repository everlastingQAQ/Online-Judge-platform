"""Profile endpoints."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.models.user import User
from app.schemas.profile import ProfileResponse, PublicProfileResponse
from app.services.profile_service import get_profile, get_public_profile

router = APIRouter(prefix="/profile", tags=["profile"])


@router.get("/me", response_model=ProfileResponse)
def read_my_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProfileResponse:
    """Return a compact personal homepage payload for the current user."""
    return get_profile(db, current_user)


@router.get("/{username}", response_model=PublicProfileResponse)
def read_public_profile(
    username: str,
    db: Session = Depends(get_db),
) -> PublicProfileResponse:
    """Return a public profile payload for the requested username."""
    user = db.query(User).filter(User.username == username).first()
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")
    return get_public_profile(db, user)
