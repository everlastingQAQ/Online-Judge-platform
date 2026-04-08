from __future__ import annotations

import asyncio
from io import BytesIO
from datetime import timedelta
from types import SimpleNamespace

import pytest
from fastapi import HTTPException, UploadFile
from PIL import Image

from app.api.endpoints import admin_users as admin_users_endpoint
from app.api.endpoints import admin_judge as admin_judge_endpoint
from app.api.endpoints import avatars as avatars_endpoint
from app.api.endpoints import blogs as blogs_endpoint
from app.api.endpoints import judge as judge_endpoint
from app.api.endpoints import problem_discussion as problem_discussion_endpoint
from app.api.endpoints import submissions as submissions_endpoint
from app.api.endpoints.auth import change_current_user_avatar, upload_current_user_avatar
from app.api.endpoints.contests import read_contest, unregister_contest
from app.api.endpoints.problems import read_problems
from app.core.config import settings
from app.core.enums import JudgeStatus
from app.models import User
from app.services.avatar_service import resolve_avatar_name
from tests.helpers import (
    attach_problem_to_contest,
    create_blog_comment,
    create_blog_post,
    create_blog_post_like,
    create_contest,
    create_contest_announcement,
    create_contest_participant,
    create_judge_result,
    create_problem,
    create_problem_discussion_comment,
    create_problem_discussion_comment_like,
    create_submission,
)


def _stub_judge_overview_dependencies(monkeypatch) -> None:
    monkeypatch.setattr(judge_endpoint, "get_queue_length", lambda: 3)
    monkeypatch.setattr(judge_endpoint, "get_worker_heartbeat", lambda: None)
    monkeypatch.setattr(judge_endpoint, "get_accepted_trend", lambda db: [{"hour": "2026-03-24T10:00:00+00:00", "count": 4}])
    monkeypatch.setattr(judge_endpoint, "get_wrong_answer_trend", lambda db: [{"hour": "2026-03-24T10:00:00+00:00", "count": 2}])
    monkeypatch.setattr(judge_endpoint, "get_submission_status_counts", lambda db: {"accepted": 5, "pending": 1, "running": 2, "failed": 3})
    monkeypatch.setattr(judge_endpoint, "get_failure_breakdown", lambda db: {"WA": 1, "TLE": 1, "RE": 1, "CE": 0})


def test_judge_overview_hides_failed_submissions_for_non_admin(db_session, sample_user, monkeypatch) -> None:
    problem = create_problem(db_session, problem_id=1, title="A", slug="a", tags_raw='["math"]')
    submission = create_submission(
        db_session,
        submission_id=1,
        user_id=sample_user.id,
        problem_id=problem.id,
        status=JudgeStatus.RE,
    )
    create_judge_result(
        db_session,
        judge_result_id=1,
        submission_id=submission.id,
        testcase_index=1,
        status=JudgeStatus.RE,
        execution_time_ms=50,
        memory_kb=1024,
    )

    _stub_judge_overview_dependencies(monkeypatch)
    payload = judge_endpoint.read_judge_overview(current_user=sample_user, db=db_session)

    assert payload.can_view_failed_submissions is False
    assert payload.accepted_count == 5
    assert payload.recent_failed_submissions == []


def test_judge_overview_exposes_failed_submissions_for_admin(db_session, sample_user, admin_user, monkeypatch) -> None:
    problem = create_problem(db_session, problem_id=2, title="B", slug="b")
    submission = create_submission(
        db_session,
        submission_id=2,
        user_id=sample_user.id,
        problem_id=problem.id,
        status=JudgeStatus.CE,
    )
    create_judge_result(
        db_session,
        judge_result_id=2,
        submission_id=submission.id,
        testcase_index=1,
        status=JudgeStatus.CE,
        execution_time_ms=60,
        memory_kb=2048,
    )

    _stub_judge_overview_dependencies(monkeypatch)
    payload = judge_endpoint.read_judge_overview(status_filter=JudgeStatus.CE, current_user=admin_user, db=db_session)

    assert payload.can_view_failed_submissions is True
    assert len(payload.recent_failed_submissions) == 1
    assert payload.recent_failed_submissions[0].id == submission.id


def test_submission_detail_allows_admin_to_view_other_users_submission(db_session, sample_user, admin_user) -> None:
    problem = create_problem(db_session, problem_id=3, title="Admin Read Submission", slug="admin-read-submission")
    submission = create_submission(
        db_session,
        submission_id=3,
        user_id=sample_user.id,
        problem_id=problem.id,
        status=JudgeStatus.AC,
    )
    create_judge_result(
        db_session,
        judge_result_id=3,
        submission_id=submission.id,
        testcase_index=1,
        status=JudgeStatus.AC,
        execution_time_ms=25,
        memory_kb=256,
    )

    payload = submissions_endpoint.read_submission(
        submission_id=submission.id,
        current_user=admin_user,
        db=db_session,
    )

    assert payload.id == submission.id
    assert payload.user_id == sample_user.id
    assert len(payload.judge_results) == 1


def test_submission_list_includes_time_and_memory_summary(db_session, sample_user) -> None:
    problem = create_problem(db_session, problem_id=4, title="List Summary", slug="list-summary")
    submission = create_submission(
        db_session,
        submission_id=4,
        user_id=sample_user.id,
        problem_id=problem.id,
        status=JudgeStatus.AC,
    )
    create_judge_result(
        db_session,
        judge_result_id=4,
        submission_id=submission.id,
        testcase_index=1,
        status=JudgeStatus.AC,
        execution_time_ms=25,
        memory_kb=512,
    )
    create_judge_result(
        db_session,
        judge_result_id=5,
        submission_id=submission.id,
        testcase_index=2,
        status=JudgeStatus.AC,
        execution_time_ms=31,
        memory_kb=768,
    )

    payload = submissions_endpoint.read_submissions(
        status_filter=None,
        language=None,
        problem_id=None,
        contest_id=None,
        q=None,
        page=1,
        page_size=20,
        current_user=sample_user,
        db=db_session,
    )

    assert payload.total == 1
    assert payload.items[0].id == submission.id
    assert payload.items[0].max_execution_time_ms == 31
    assert payload.items[0].max_memory_kb == 768


def test_problems_endpoint_returns_solved_flags_tags_and_pagination(db_session, sample_user) -> None:
    solved_problem = create_problem(
        db_session,
        problem_id=10,
        title="Shortest Path",
        slug="shortest-path",
        tags_raw='["graph","dijkstra"]',
        source="图论专题",
    )
    create_problem(
        db_session,
        problem_id=11,
        title="Math Basics",
        slug="math-basics",
        tags_raw='["math"]',
    )
    create_submission(
        db_session,
        submission_id=10,
        user_id=sample_user.id,
        problem_id=solved_problem.id,
        status=JudgeStatus.AC,
    )

    payload = read_problems(
        q=None,
        difficulty=None,
        tag="graph",
        solved=None,
        page=1,
        page_size=5,
        db=db_session,
        current_user=sample_user,
    )

    assert payload.total == 1
    assert payload.items[0].slug == "shortest-path"
    assert payload.items[0].source == "图论专题"
    assert payload.items[0].is_solved is True
    assert payload.available_tags == ["dijkstra", "graph", "math"]


def test_avatar_cache_endpoint_fetches_and_returns_local_file(tmp_path, monkeypatch) -> None:
    monkeypatch.setattr(settings, "public_upload_dir", str(tmp_path))
    monkeypatch.setattr(settings, "public_upload_url_prefix", "/public/upload")

    class _FakeResponse:
        def __init__(self) -> None:
            self.content = b"png-bytes"

        def raise_for_status(self) -> None:
            return None

    monkeypatch.setattr(avatars_endpoint, "fetch_and_cache_minecraft_avatar", lambda **kwargs: (
        (tmp_path / "avatars" / "minecraft" / "Notch.png"),
        "/public/upload/avatars/minecraft/Notch.png",
    ))
    cached_path = tmp_path / "avatars" / "minecraft" / "Notch.png"
    cached_path.parent.mkdir(parents=True, exist_ok=True)
    cached_path.write_bytes(_FakeResponse().content)

    response = avatars_endpoint.read_cached_minecraft_avatar("Notch")

    assert str(response.path) == str(cached_path)
    assert response.media_type == "image/png"
    assert response.headers["cache-control"] == "public, max-age=604800"

def test_public_contest_detail_only_returns_published_announcements(db_session, sample_user) -> None:
    problem = create_problem(db_session, problem_id=31, title="Contest Problem", slug="contest-problem")
    contest = create_contest(db_session, contest_id=31)
    attach_problem_to_contest(db_session, link_id=31, contest_id=contest.id, problem_id=problem.id, display_order=1)
    create_contest_announcement(
        db_session,
        announcement_id=31,
        contest_id=contest.id,
        title="公开公告",
        content="visible",
        is_published=True,
    )
    create_contest_announcement(
        db_session,
        announcement_id=32,
        contest_id=contest.id,
        title="草稿公告",
        content="hidden",
        is_published=False,
    )

    payload = read_contest(contest_id=contest.id, db=db_session, current_user=sample_user)

    assert [item.title for item in payload.announcements] == ["公开公告"]


def test_public_contest_detail_hides_problems_before_start(db_session, sample_user) -> None:
    problem = create_problem(db_session, problem_id=33, title="Future Contest Problem", slug="future-contest-problem")
    contest = create_contest(db_session, contest_id=33)
    contest.start_time = contest.start_time + timedelta(days=2)
    contest.end_time = contest.end_time + timedelta(days=2)
    db_session.add(contest)
    db_session.commit()
    attach_problem_to_contest(db_session, link_id=33, contest_id=contest.id, problem_id=problem.id, display_order=1)

    payload = read_contest(contest_id=contest.id, db=db_session, current_user=sample_user)

    assert payload.problem_count == 1
    assert payload.problems == []


def test_unregister_contest_removes_registration_before_start(db_session, sample_user) -> None:
    contest = create_contest(db_session, contest_id=34)
    contest.start_time = contest.start_time + timedelta(days=2)
    contest.end_time = contest.end_time + timedelta(days=2)
    db_session.add(contest)
    db_session.commit()
    create_contest_participant(db_session, participant_id=34, contest_id=contest.id, user_id=sample_user.id)

    unregister_contest(contest_id=contest.id, current_user=sample_user, db=db_session)
    refreshed = read_contest(contest_id=contest.id, db=db_session, current_user=sample_user)

    assert refreshed.is_registered is False
    assert refreshed.participant_count == 0


def test_admin_rejudge_problem_requeues_finished_submissions_only(db_session, sample_user, admin_user, monkeypatch) -> None:
    problem = create_problem(db_session, problem_id=41, title="Rejudge Problem", slug="rejudge-problem")
    done_submission = create_submission(
        db_session,
        submission_id=41,
        user_id=sample_user.id,
        problem_id=problem.id,
        status=JudgeStatus.WA,
    )
    running_submission = create_submission(
        db_session,
        submission_id=42,
        user_id=sample_user.id,
        problem_id=problem.id,
        status=JudgeStatus.RUNNING,
    )
    create_judge_result(
        db_session,
        judge_result_id=41,
        submission_id=done_submission.id,
        testcase_index=1,
        status=JudgeStatus.WA,
        execution_time_ms=30,
        memory_kb=512,
    )
    queued = []
    monkeypatch.setattr(admin_judge_endpoint, "rejudge_submissions", lambda db, **kwargs: (2, [done_submission.id], [f"#{running_submission.id}: Submission is already pending or running"]))

    payload = admin_judge_endpoint.rejudge_problem_submissions(
        problem_id=problem.id,
        payload=SimpleNamespace(status=None),
        _=admin_user,
        db=db_session,
    )

    assert payload.matched_count == 2
    assert payload.queued_count == 1
    assert payload.rejected_count == 1


def test_problem_discussion_endpoint_returns_comments_with_replies(db_session, sample_user, admin_user) -> None:
    problem = create_problem(db_session, problem_id=51, title="Discuss", slug="discuss")
    root = create_problem_discussion_comment(
        db_session,
        comment_id=51,
        problem_id=problem.id,
        user_id=sample_user.id,
        content="Root **comment**",
    )
    create_problem_discussion_comment(
        db_session,
        comment_id=52,
        problem_id=problem.id,
        user_id=admin_user.id,
        parent_id=root.id,
        content="Reply",
    )

    payload = problem_discussion_endpoint.read_problem_discussion(
        problem_ref=problem.slug,
        page=1,
        page_size=20,
        db=db_session,
        current_user=sample_user,
    )

    assert payload.total == 1
    assert payload.items[0].content == "Root **comment**"
    assert payload.items[0].replies[0].content == "Reply"
    assert payload.items[0].can_edit is True


def test_change_current_user_avatar_updates_avatar_key(db_session, sample_user) -> None:
    payload = change_current_user_avatar(
        payload=SimpleNamespace(avatar_key="Notch"),
        db=db_session,
        current_user=sample_user,
    )

    assert payload.avatar_key == "Notch"


def test_resolve_avatar_name_falls_back_to_steve_for_non_english_username() -> None:
    assert resolve_avatar_name(None, "张三同学很长很长") == "Steve"


def test_change_current_user_avatar_random_updates_to_supported_key(db_session, sample_user) -> None:
    payload = change_current_user_avatar(
        payload=SimpleNamespace(avatar_key="random"),
        db=db_session,
        current_user=sample_user,
    )

    assert payload.avatar_key in {
        "Notch",
        "jeb_",
        "Dinnerbone",
        "Dream",
        "Technoblade",
        "Etho",
        "MumboJumbo",
        "Grian",
        "Ph1LzA",
        "CaptainSparklez",
    }


def test_upload_current_user_avatar_saves_file(sample_user, db_session, tmp_path) -> None:
    old_dir = settings.public_upload_dir
    old_prefix = settings.public_upload_url_prefix
    settings.public_upload_dir = str(tmp_path)
    settings.public_upload_url_prefix = "/public/upload"
    output = BytesIO()
    Image.new("RGB", (32, 16), color=(255, 0, 0)).save(output, format="PNG")
    try:
        payload = asyncio.run(
            upload_current_user_avatar(
                file=UploadFile(filename="avatar.png", file=BytesIO(output.getvalue()), headers={"content-type": "image/png"}),
                db=db_session,
                current_user=sample_user,
            )
        )
    finally:
        settings.public_upload_dir = old_dir
        settings.public_upload_url_prefix = old_prefix

    assert payload.avatar_key.startswith("/public/upload/avatars/")
    saved_file = tmp_path / "avatars" / payload.avatar_key.split("/")[-1]
    assert saved_file.exists()
    assert saved_file.suffix == ".webp"


def test_super_admin_user_create_endpoint_creates_admin(db_session, super_admin_user) -> None:
    payload = admin_users_endpoint.create_admin_user(
        payload=SimpleNamespace(username="root2", email="root2@example.com", password="secret123", role="admin", is_super_admin=False),
        current_admin=super_admin_user,
        db=db_session,
    )

    assert payload.role == "admin"
    assert payload.username == "root2"


def test_admin_user_create_endpoint_rejects_admin_role_assignment(db_session, admin_user) -> None:
    with pytest.raises(HTTPException) as exc_info:
        admin_users_endpoint.create_admin_user(
            payload=SimpleNamespace(username="root2", email="root2@example.com", password="secret123", role="admin", is_super_admin=False),
            current_admin=admin_user,
            db=db_session,
        )

    assert exc_info.value.status_code == 403
    assert "super 管理员" in exc_info.value.detail


def test_admin_user_generate_endpoint_returns_generated_passwords(db_session, admin_user) -> None:
    payload = admin_users_endpoint.generate_admin_users(
        payload=SimpleNamespace(prefix="stu", count=2, start_index=1, role="user", is_super_admin=False, email_domain="school.edu", password_length=8),
        current_admin=admin_user,
        db=db_session,
    )

    assert len(payload.created_items) == 2
    assert payload.created_items[0].username == "stu001"
    assert len(payload.created_items[0].generated_password) == 8

def test_admin_user_update_endpoint_edits_account(db_session, sample_user, admin_user) -> None:
    payload = admin_users_endpoint.update_admin_user(
        user_id=sample_user.id,
        payload=SimpleNamespace(
            username="alice2",
            email="alice2@example.com",
            role="user",
            is_super_admin=False,
            is_active=False,
            new_password="newpassword123",
        ),
        current_admin=admin_user,
        db=db_session,
    )

    assert payload.username == "alice2"
    assert payload.email == "alice2@example.com"
    assert payload.is_active is False


def test_admin_user_update_endpoint_rejects_promoting_admin(db_session, sample_user, admin_user) -> None:
    with pytest.raises(HTTPException) as exc_info:
        admin_users_endpoint.update_admin_user(
            user_id=sample_user.id,
            payload=SimpleNamespace(
                username="alice",
                email="alice@example.com",
                role="admin",
                is_super_admin=False,
                is_active=True,
                new_password=None,
            ),
            current_admin=admin_user,
            db=db_session,
        )

    assert exc_info.value.status_code == 403
    assert "super 管理员" in exc_info.value.detail


def test_admin_user_delete_endpoint_removes_regular_user(db_session, sample_user, admin_user) -> None:
    payload = admin_users_endpoint.delete_admin_user(
        user_id=sample_user.id,
        current_admin=admin_user,
        db=db_session,
    )

    assert payload.message == "用户已删除"
    assert db_session.get(User, sample_user.id) is None


def test_admin_user_delete_endpoint_rejects_deleting_self(db_session, admin_user) -> None:
    with pytest.raises(HTTPException) as exc_info:
        admin_users_endpoint.delete_admin_user(
            user_id=admin_user.id,
            current_admin=admin_user,
            db=db_session,
        )

    assert exc_info.value.status_code == 400
    assert "不能删除当前管理员自己" in exc_info.value.detail


def test_problem_discussion_create_reply_normalizes_to_root_comment(db_session, sample_user, admin_user) -> None:
    problem = create_problem(db_session, problem_id=52, title="Discuss", slug="discuss-2")
    root = create_problem_discussion_comment(
        db_session,
        comment_id=61,
        problem_id=problem.id,
        user_id=sample_user.id,
        content="Root",
    )
    reply = create_problem_discussion_comment(
        db_session,
        comment_id=62,
        problem_id=problem.id,
        user_id=admin_user.id,
        parent_id=root.id,
        content="Reply",
    )

    created = problem_discussion_endpoint.create_problem_comment(
        problem_ref=problem.slug,
        payload=SimpleNamespace(content="Nested reply", parent_id=reply.id),
        db=db_session,
        current_user=sample_user,
    )

    assert created.parent_id == root.id


def test_problem_discussion_hides_hidden_comments_for_regular_users(db_session, sample_user, admin_user) -> None:
    problem = create_problem(db_session, problem_id=53, title="Discuss", slug="discuss-3")
    create_problem_discussion_comment(
        db_session,
        comment_id=71,
        problem_id=problem.id,
        user_id=sample_user.id,
        content="Visible",
    )
    hidden = create_problem_discussion_comment(
        db_session,
        comment_id=72,
        problem_id=problem.id,
        user_id=admin_user.id,
        content="Hidden",
        is_hidden=True,
    )

    user_payload = problem_discussion_endpoint.read_problem_discussion(
        problem_ref=problem.slug,
        page=1,
        page_size=20,
        db=db_session,
        current_user=sample_user,
    )
    admin_payload = problem_discussion_endpoint.read_problem_discussion(
        problem_ref=problem.slug,
        page=1,
        page_size=20,
        db=db_session,
        current_user=admin_user,
    )

    assert [item.id for item in user_payload.items] == [71]
    assert [item.id for item in admin_payload.items] == [hidden.id, 71]


def test_problem_discussion_delete_replaces_content_with_placeholder(db_session, sample_user) -> None:
    problem = create_problem(db_session, problem_id=54, title="Discuss", slug="discuss-4")
    comment = create_problem_discussion_comment(
        db_session,
        comment_id=81,
        problem_id=problem.id,
        user_id=sample_user.id,
        content="To delete",
    )

    message = problem_discussion_endpoint.delete_problem_comment(
        problem_ref=problem.slug,
        comment_id=comment.id,
        db=db_session,
        current_user=sample_user,
    )
    payload = problem_discussion_endpoint.read_problem_discussion(
        problem_ref=problem.slug,
        page=1,
        page_size=20,
        db=db_session,
        current_user=sample_user,
    )

    assert message.message == "评论已删除"
    assert payload.items[0].content == "该评论已删除。"


def test_problem_discussion_admin_can_hide_and_unhide_comment(db_session, sample_user, admin_user) -> None:
    problem = create_problem(db_session, problem_id=55, title="Discuss", slug="discuss-5")
    comment = create_problem_discussion_comment(
        db_session,
        comment_id=91,
        problem_id=problem.id,
        user_id=sample_user.id,
        content="Moderate me",
    )

    hidden_payload = problem_discussion_endpoint.hide_problem_comment(
        problem_ref=problem.slug,
        comment_id=comment.id,
        db=db_session,
        _=admin_user,
        current_user=admin_user,
    )
    unhidden_payload = problem_discussion_endpoint.unhide_problem_comment(
        problem_ref=problem.slug,
        comment_id=comment.id,
        db=db_session,
        _=admin_user,
        current_user=admin_user,
    )

    assert hidden_payload.is_hidden is True
    assert unhidden_payload.is_hidden is False


def test_problem_discussion_like_and_unlike_updates_state(db_session, sample_user, admin_user) -> None:
    problem = create_problem(db_session, problem_id=56, title="Discuss", slug="discuss-6")
    comment = create_problem_discussion_comment(
        db_session,
        comment_id=101,
        problem_id=problem.id,
        user_id=admin_user.id,
        content="Like me",
    )

    liked = problem_discussion_endpoint.like_problem_comment(
        problem_ref=problem.slug,
        comment_id=comment.id,
        db=db_session,
        current_user=sample_user,
    )
    unliked = problem_discussion_endpoint.unlike_problem_comment(
        problem_ref=problem.slug,
        comment_id=comment.id,
        db=db_session,
        current_user=sample_user,
    )

    assert liked.like_count == 1
    assert liked.is_liked is True
    assert unliked.like_count == 0
    assert unliked.is_liked is False


def test_problem_discussion_pinned_comment_stays_first_in_hot_sort(db_session, sample_user, admin_user) -> None:
    problem = create_problem(db_session, problem_id=57, title="Discuss", slug="discuss-7")
    pinned = create_problem_discussion_comment(
        db_session,
        comment_id=111,
        problem_id=problem.id,
        user_id=admin_user.id,
        content="Pinned",
    )
    popular = create_problem_discussion_comment(
        db_session,
        comment_id=112,
        problem_id=problem.id,
        user_id=sample_user.id,
        content="Popular",
    )
    create_problem_discussion_comment_like(db_session, like_id=111, comment_id=popular.id, user_id=admin_user.id)

    problem_discussion_endpoint.pin_problem_comment(
        problem_ref=problem.slug,
        comment_id=pinned.id,
        db=db_session,
        current_user=admin_user,
    )
    payload = problem_discussion_endpoint.read_problem_discussion(
        problem_ref=problem.slug,
        page=1,
        page_size=20,
        sort="hot",
        db=db_session,
        current_user=sample_user,
    )

    assert payload.items[0].id == pinned.id
    assert payload.items[0].is_pinned is True


def test_problem_discussion_overview_lists_problems_with_counts(db_session, sample_user, admin_user) -> None:
    first_problem = create_problem(db_session, problem_id=58, title="Alpha Problem", slug="alpha-problem")
    second_problem = create_problem(db_session, problem_id=59, title="Beta Problem", slug="beta-problem")
    first_comment = create_problem_discussion_comment(
        db_session,
        comment_id=121,
        problem_id=first_problem.id,
        user_id=sample_user.id,
        content="Alpha root",
    )
    create_problem_discussion_comment(
        db_session,
        comment_id=122,
        problem_id=first_problem.id,
        user_id=admin_user.id,
        parent_id=first_comment.id,
        content="Alpha reply",
    )
    second_comment = create_problem_discussion_comment(
        db_session,
        comment_id=123,
        problem_id=second_problem.id,
        user_id=admin_user.id,
        content="Beta root",
    )
    create_problem_discussion_comment_like(db_session, like_id=123, comment_id=second_comment.id, user_id=sample_user.id)

    payload = problem_discussion_endpoint.read_problem_discussion_overview(page=1, page_size=20, q=None, db=db_session)

    assert payload.total == 2
    assert {item.problem_slug for item in payload.items} == {"alpha-problem", "beta-problem"}
    alpha_item = next(item for item in payload.items if item.problem_slug == "alpha-problem")
    beta_item = next(item for item in payload.items if item.problem_slug == "beta-problem")
    assert alpha_item.total_comment_count == 2
    assert alpha_item.root_comment_count == 1
    assert beta_item.like_count == 1


def test_blog_list_hot_sort_keeps_pinned_first(db_session, sample_user, admin_user) -> None:
    pinned = create_blog_post(
        db_session,
        post_id=201,
        user_id=admin_user.id,
        title="Pinned blog",
        content="Pinned content",
        is_pinned=True,
    )
    popular = create_blog_post(
        db_session,
        post_id=202,
        user_id=sample_user.id,
        title="Popular blog",
        content="Popular content",
    )
    create_blog_post_like(db_session, like_id=201, post_id=popular.id, user_id=admin_user.id)
    payload = blogs_endpoint.read_blogs(page=1, page_size=10, sort="hot", q=None, author_id=None, db=db_session, current_user=sample_user)

    assert payload.items[0].id == pinned.id
    assert payload.items[0].is_pinned is True


def test_blog_detail_returns_comments_and_like_state(db_session, sample_user, admin_user) -> None:
    post = create_blog_post(db_session, post_id=203, user_id=admin_user.id, title="Blog", content="Body")
    create_blog_post_like(db_session, like_id=202, post_id=post.id, user_id=sample_user.id)
    create_blog_comment(db_session, comment_id=203, post_id=post.id, user_id=sample_user.id, content="Nice writeup")

    payload = blogs_endpoint.read_blog(post_id=post.id, db=db_session, current_user=sample_user)

    assert payload.is_liked is True
    assert payload.like_count == 1
    assert payload.comments[0].content == "Nice writeup"


def test_blog_create_comment_like_and_delete_flow(db_session, sample_user) -> None:
    post = create_blog_post(db_session, post_id=204, user_id=sample_user.id, title="My blog", content="Body")

    commented = blogs_endpoint.create_blog_comment_endpoint(
        post_id=post.id,
        payload=SimpleNamespace(content="First"),
        db=db_session,
        current_user=sample_user,
    )
    liked = blogs_endpoint.like_blog(post_id=post.id, db=db_session, current_user=sample_user)
    deleted = blogs_endpoint.delete_blog_comment_endpoint(
        post_id=post.id,
        comment_id=commented.comments[0].id,
        db=db_session,
        current_user=sample_user,
    )

    assert commented.comment_count == 1
    assert liked.like_count == 1
    assert deleted.comments[0].content == "该评论已删除。"


def test_blog_pin_endpoint_requires_admin_semantics(db_session, sample_user, admin_user) -> None:
    post = create_blog_post(db_session, post_id=205, user_id=sample_user.id, title="Author blog", content="Body")

    payload = blogs_endpoint.pin_blog(post_id=post.id, db=db_session, current_user=admin_user)

    assert payload.is_pinned is True
