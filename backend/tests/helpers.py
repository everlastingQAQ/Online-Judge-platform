from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.core.enums import DifficultyLevel, JudgeStatus, ProgrammingLanguage
from app.models import BlogComment, BlogPost, BlogPostLike, Contest, ContestAnnouncement, ContestParticipant, ContestProblem, JudgeResult, Problem, ProblemDiscussionComment, ProblemDiscussionCommentLike, ProblemTag, ProblemTagAssignment, Submission, TestCase
from app.services.problem_tag_service import parse_problem_tags


def create_problem(
    db_session: Session,
    *,
    problem_id: int,
    title: str,
    slug: str,
    difficulty: DifficultyLevel = DifficultyLevel.EASY,
    tags_raw: str = "[]",
    source: str | None = None,
) -> Problem:
    problem = Problem(
        id=problem_id,
        title=title,
        slug=slug,
        description="desc",
        input_description="input",
        output_description="output",
        sample_input="1 2",
        sample_output="3",
        difficulty=difficulty,
        tags_raw=tags_raw,
        source=source,
        time_limit_ms=1000,
        memory_limit_mb=128,
    )
    db_session.add(problem)
    db_session.flush()
    for sort_order, tag_name in enumerate(parse_problem_tags(tags_raw)):
        tag = db_session.query(ProblemTag).filter_by(name=tag_name).first()
        if tag is None:
            tag = ProblemTag(name=tag_name)
            db_session.add(tag)
            db_session.flush()
        db_session.add(ProblemTagAssignment(problem_id=problem.id, tag_id=tag.id, sort_order=sort_order))
    db_session.commit()
    return problem


def create_submission(
    db_session: Session,
    *,
    submission_id: int,
    user_id: int,
    problem_id: int,
    status: JudgeStatus,
    language: ProgrammingLanguage = ProgrammingLanguage.CPP20,
    contest_id: int | None = None,
    created_at: datetime | None = None,
) -> Submission:
    submission = Submission(
        id=submission_id,
        user_id=user_id,
        problem_id=problem_id,
        contest_id=contest_id,
        language=language,
        source_code="int main() { return 0; }",
        status=status,
        created_at=created_at or datetime.now(timezone.utc),
    )
    db_session.add(submission)
    db_session.commit()
    return submission


def create_judge_result(
    db_session: Session,
    *,
    judge_result_id: int,
    submission_id: int,
    testcase_index: int,
    status: JudgeStatus,
    execution_time_ms: int | None = None,
    memory_kb: int | None = None,
) -> JudgeResult:
    result = JudgeResult(
        id=judge_result_id,
        submission_id=submission_id,
        testcase_index=testcase_index,
        status=status,
        execution_time_ms=execution_time_ms,
        memory_kb=memory_kb,
        stdout="",
        stderr="",
    )
    db_session.add(result)
    db_session.commit()
    return result


def create_contest(
    db_session: Session,
    *,
    contest_id: int = 1,
    freeze_offset_minutes: int | None = None,
    released: bool = False,
) -> Contest:
    now = datetime.now(timezone.utc)
    freeze_time = None if freeze_offset_minutes is None else now + timedelta(minutes=freeze_offset_minutes)
    contest = Contest(
        id=contest_id,
        title="Spring Training Demo Contest",
        slug=f"contest-{contest_id}",
        description="contest",
        start_time=now - timedelta(hours=2),
        end_time=now + timedelta(hours=2),
        freeze_time=freeze_time,
        scoreboard_released_at=now if released else None,
        is_published=True,
    )
    db_session.add(contest)
    db_session.commit()
    return contest


def attach_problem_to_contest(
    db_session: Session,
    *,
    link_id: int,
    contest_id: int,
    problem_id: int,
    display_order: int,
) -> ContestProblem:
    link = ContestProblem(
        id=link_id,
        contest_id=contest_id,
        problem_id=problem_id,
        display_order=display_order,
    )
    db_session.add(link)
    db_session.commit()
    return link


def create_contest_announcement(
    db_session: Session,
    *,
    announcement_id: int,
    contest_id: int,
    title: str,
    content: str,
    is_published: bool,
) -> ContestAnnouncement:
    announcement = ContestAnnouncement(
        id=announcement_id,
        contest_id=contest_id,
        title=title,
        content=content,
        is_published=is_published,
    )
    db_session.add(announcement)
    db_session.commit()
    return announcement


def create_contest_participant(
    db_session: Session,
    *,
    participant_id: int,
    contest_id: int,
    user_id: int,
) -> ContestParticipant:
    participant = ContestParticipant(
        id=participant_id,
        contest_id=contest_id,
        user_id=user_id,
    )
    db_session.add(participant)
    db_session.commit()
    return participant


def create_test_case(
    db_session: Session,
    *,
    testcase_id: int,
    problem_id: int,
    input_data: str,
    expected_output: str,
) -> TestCase:
    test_case = TestCase(
        id=testcase_id,
        problem_id=problem_id,
        input_data=input_data,
        expected_output=expected_output,
        is_sample=False,
    )
    db_session.add(test_case)
    db_session.commit()
    return test_case


def create_problem_discussion_comment(
    db_session: Session,
    *,
    comment_id: int,
    problem_id: int,
    user_id: int,
    content: str,
    parent_id: int | None = None,
    is_hidden: bool = False,
    is_deleted: bool = False,
) -> ProblemDiscussionComment:
    comment = ProblemDiscussionComment(
        id=comment_id,
        problem_id=problem_id,
        user_id=user_id,
        parent_id=parent_id,
        content=content,
        is_hidden=is_hidden,
        is_deleted=is_deleted,
    )
    db_session.add(comment)
    db_session.commit()
    return comment


def create_problem_discussion_comment_like(
    db_session: Session,
    *,
    like_id: int,
    comment_id: int,
    user_id: int,
) -> ProblemDiscussionCommentLike:
    like = ProblemDiscussionCommentLike(
        id=like_id,
        comment_id=comment_id,
        user_id=user_id,
    )
    db_session.add(like)
    db_session.commit()
    return like


def create_blog_post(
    db_session: Session,
    *,
    post_id: int,
    user_id: int,
    title: str,
    content: str,
    is_pinned: bool = False,
) -> BlogPost:
    post = BlogPost(
        id=post_id,
        user_id=user_id,
        title=title,
        content=content,
        is_pinned=is_pinned,
    )
    db_session.add(post)
    db_session.commit()
    return post


def create_blog_post_like(
    db_session: Session,
    *,
    like_id: int,
    post_id: int,
    user_id: int,
) -> BlogPostLike:
    like = BlogPostLike(id=like_id, post_id=post_id, user_id=user_id)
    db_session.add(like)
    db_session.commit()
    return like


def create_blog_comment(
    db_session: Session,
    *,
    comment_id: int,
    post_id: int,
    user_id: int,
    content: str,
    is_hidden: bool = False,
    is_deleted: bool = False,
) -> BlogComment:
    comment = BlogComment(
        id=comment_id,
        post_id=post_id,
        user_id=user_id,
        content=content,
        is_hidden=is_hidden,
        is_deleted=is_deleted,
    )
    db_session.add(comment)
    db_session.commit()
    return comment
