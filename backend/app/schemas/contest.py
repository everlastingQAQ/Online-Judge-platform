"""Contest schemas for public and admin APIs."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.problem import ProblemListItem


class ContestBase(BaseModel):
    """Fields shared by contest creation and updates."""

    title: str = Field(min_length=1, max_length=200)
    slug: str = Field(min_length=1, max_length=100)
    description: str = Field(min_length=1)
    start_time: datetime
    end_time: datetime
    freeze_time: datetime | None = None
    scoreboard_released_at: datetime | None = None
    is_published: bool = False


class ContestCreate(ContestBase):
    """Admin payload for creating contests."""

    problem_ids: list[int] = Field(default_factory=list)


class ContestUpdate(ContestBase):
    """Admin payload for updating contests."""

    problem_ids: list[int] = Field(default_factory=list)


class ContestProblemRead(BaseModel):
    """One problem inside a contest."""

    id: int
    display_order: int
    problem: ProblemListItem

    model_config = ConfigDict(from_attributes=True)


class ContestListItem(BaseModel):
    """Public contest summary."""

    id: int
    title: str
    slug: str
    description: str
    start_time: datetime
    end_time: datetime
    freeze_time: datetime | None
    scoreboard_released_at: datetime | None
    is_published: bool
    created_at: datetime
    problem_count: int = 0
    participant_count: int = 0


class ContestParticipantRead(BaseModel):
    """Public contest participant row."""

    user_id: int
    username: str
    registered_at: datetime


class ContestAnnouncementBase(BaseModel):
    """Shared contest announcement fields."""

    title: str = Field(min_length=1, max_length=200)
    content: str = Field(min_length=1)
    is_published: bool = False


class ContestAnnouncementCreate(ContestAnnouncementBase):
    """Admin payload for creating one contest announcement."""

    pass


class ContestAnnouncementUpdate(ContestAnnouncementBase):
    """Admin payload for updating one contest announcement."""

    pass


class ContestAnnouncementRead(ContestAnnouncementBase):
    """Contest announcement payload."""

    id: int
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ContestScoreboardSnapshotListItem(BaseModel):
    """Historical contest scoreboard snapshot metadata."""

    id: int
    created_at: datetime
    generated_at: datetime | None = None
    released_at: datetime | None = None


class ContestRead(ContestListItem):
    """Full public contest detail."""

    problems: list[ProblemListItem] = Field(default_factory=list)
    participants: list[ContestParticipantRead] = Field(default_factory=list)
    announcements: list[ContestAnnouncementRead] = Field(default_factory=list)
    is_registered: bool = False
    is_frozen: bool = False
    is_scoreboard_released: bool = False
    my_solved_problem_ids: list[int] = Field(default_factory=list)
    my_attempted_problem_ids: list[int] = Field(default_factory=list)


class AdminContestListItem(ContestListItem):
    """Admin contest summary."""

    pass


class AdminContestDetail(ContestListItem):
    """Admin contest detail including ordered problems."""

    problems: list[ContestProblemRead] = Field(default_factory=list)
    participants: list[ContestParticipantRead] = Field(default_factory=list)
    announcements: list[ContestAnnouncementRead] = Field(default_factory=list)
    scoreboard_snapshots: list[ContestScoreboardSnapshotListItem] = Field(default_factory=list)


class ContestLeaderboardProblemSummary(BaseModel):
    """Aggregated one-user one-problem result for contest scoreboard."""

    problem_id: int
    problem_title: str
    problem_slug: str
    status: str
    submission_count: int
    wrong_submission_count: int = 0
    accepted_at: datetime | None
    penalty_minutes: int | None = None
    frozen: bool = False


class ContestLeaderboardEntry(BaseModel):
    """One user row in contest leaderboard."""

    rank: int
    user_id: int
    username: str
    avatar_key: str | None = None
    solved_count: int
    accepted_submission_count: int
    total_submission_count: int
    acceptance_rate: float
    penalty_minutes: int
    latest_accepted_at: datetime | None
    problems: list[ContestLeaderboardProblemSummary] = Field(default_factory=list)


class ContestLeaderboardResponse(BaseModel):
    """Contest leaderboard payload."""

    contest_id: int
    contest_title: str
    is_frozen: bool
    is_scoreboard_released: bool
    items: list[ContestLeaderboardEntry]
    generated_at: datetime


class ContestRegistrationRead(BaseModel):
    """One contest registration response."""

    contest_id: int
    user_id: int
    registered_at: datetime
