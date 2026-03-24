"""Leaderboard endpoint."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.schemas.leaderboard import LeaderboardResponse
from app.services.leaderboard_service import get_leaderboard

router = APIRouter(prefix="/leaderboard", tags=["leaderboard"])


@router.get("", response_model=LeaderboardResponse)
def read_leaderboard(db: Session = Depends(get_db)) -> LeaderboardResponse:
    """Return the public leaderboard."""
    return get_leaderboard(db)
