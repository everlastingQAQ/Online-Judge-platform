"""Top-level API router."""

from fastapi import APIRouter

from app.api.endpoints.admin import router as admin_router
from app.api.endpoints.admin_contests import router as admin_contests_router
from app.api.endpoints.admin_judge import router as admin_judge_router
from app.api.endpoints.admin_users import router as admin_users_router
from app.api.endpoints.avatars import router as avatars_router
from app.api.endpoints.auth import router as auth_router
from app.api.endpoints.blogs import router as blogs_router
from app.api.endpoints.contests import router as contests_router
from app.api.endpoints.health import router as health_router
from app.api.endpoints.judge import router as judge_router
from app.api.endpoints.leaderboard import router as leaderboard_router
from app.api.endpoints.problem_discussion import overview_router as problem_discussion_overview_router
from app.api.endpoints.problem_discussion import router as problem_discussion_router
from app.api.endpoints.problems import router as problems_router
from app.api.endpoints.profile import router as profile_router
from app.api.endpoints.submissions import router as submissions_router

api_router = APIRouter()
api_router.include_router(health_router)
api_router.include_router(avatars_router)
api_router.include_router(auth_router)
api_router.include_router(blogs_router)
api_router.include_router(problems_router)
api_router.include_router(problem_discussion_overview_router)
api_router.include_router(problem_discussion_router)
api_router.include_router(contests_router)
api_router.include_router(submissions_router)
api_router.include_router(leaderboard_router)
api_router.include_router(judge_router)
api_router.include_router(profile_router)
api_router.include_router(admin_router)
api_router.include_router(admin_contests_router)
api_router.include_router(admin_judge_router)
api_router.include_router(admin_users_router)
