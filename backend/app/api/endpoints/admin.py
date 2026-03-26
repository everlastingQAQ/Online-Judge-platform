"""Admin problem and testcase management endpoints."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.deps import get_current_admin_user, get_db
from app.models.user import User
from app.schemas.problem import (
    AdminProblemListItem,
    ProblemBulkExportPayload,
    ProblemBulkImportPayload,
    ProblemBulkImportResult,
    ProblemImportErrorItem,
    ProblemImportItem,
    AdminProblemDetail,
    ProblemExportItem,
    ProblemCreate,
    ProblemUpdate,
    TestCaseBulkReplacePayload,
    TestCaseCreate,
    TestCaseRead,
    TestCaseUpdate,
)
from app.services.admin_problem_service import (
    create_problem,
    create_problem_with_test_cases,
    create_test_case,
    delete_problem,
    delete_test_case,
    get_admin_problem_by_id,
    get_problem_by_slug,
    get_test_case_by_id,
    list_admin_problems,
    replace_test_cases_for_problem,
    update_problem,
    update_test_case,
)
from app.services.problem_package_service import export_problem_packages_zip

router = APIRouter(prefix="/admin", tags=["admin"])


class ProblemBulkDeletePayload(BaseModel):
    """Bulk delete payload for problems."""

    ids: list[int] = Field(default_factory=list)


def _build_problem_import_template_items() -> list[ProblemImportItem]:
    sample_problem = {
        "title": "Sample Problem",
        "slug": "sample-problem",
        "domjudge_problem_id": None,
        "source": "AcWing 蓝桥杯算法提高课",
        "description": "Describe the task here.",
        "input_description": "Describe the input format.",
        "output_description": "Describe the output format.",
        "sample_input": "1 2",
        "sample_output": "3",
        "difficulty": "easy",
        "time_limit_ms": 1000,
        "memory_limit_mb": 128,
        "test_cases": [
            {
                "input_data": "1 2",
                "expected_output": "3",
                "is_sample": True,
            },
            {
                "input_data": "10 20",
                "expected_output": "30",
                "is_sample": False,
            },
        ],
    }
    return ProblemBulkImportPayload(items=[sample_problem]).items


def _build_problem_import_template_export_items() -> list[ProblemExportItem]:
    now = datetime.now(timezone.utc)
    export_items: list[ProblemExportItem] = []
    for problem_id, import_item in enumerate(_build_problem_import_template_items(), start=1):
        export_items.append(
            ProblemExportItem(
                id=problem_id,
                public_id=import_item.slug,
                created_at=now,
                samples=[{"input": import_item.sample_input, "output": import_item.sample_output}],
                test_cases=[
                    TestCaseRead(
                        id=index,
                        problem_id=problem_id,
                        input_data=test_case.input_data,
                        expected_output=test_case.expected_output,
                        is_sample=test_case.is_sample,
                    )
                    for index, test_case in enumerate(import_item.test_cases, start=1)
                ],
                **import_item.model_dump(exclude={"test_cases"}),
            )
        )
    return export_items


@router.get("/problems", response_model=list[AdminProblemListItem])
def read_admin_problems(
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> list[AdminProblemListItem]:
    """Return all problems for the admin list page."""
    return [AdminProblemListItem.model_validate(problem) for problem in list_admin_problems(db)]


@router.get("/problems/export", response_model=ProblemBulkExportPayload)
def export_admin_problems(
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> ProblemBulkExportPayload:
    """Export all problems and testcases as JSON."""
    problems = list_admin_problems(db)
    exported_items = []
    for problem in problems:
        detailed = get_admin_problem_by_id(db, problem.id)
        exported_items.append(ProblemExportItem.model_validate(detailed))
    return ProblemBulkExportPayload(items=exported_items)


@router.get("/problems/export.zip")
def export_admin_problems_zip(
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> Response:
    """Export all problems and testcases as one zip archive."""
    problems = list_admin_problems(db)
    exported_items = []
    for problem in problems:
        detailed = get_admin_problem_by_id(db, problem.id)
        exported_items.append(ProblemExportItem.model_validate(detailed))
    payload = export_problem_packages_zip(exported_items, root_name="oj-problem-packages", naming="slug")
    return Response(
        content=payload,
        media_type="application/zip",
        headers={"Content-Disposition": 'attachment; filename="oj-problem-packages.zip"'},
    )


@router.get("/problems/import/template", response_model=ProblemBulkImportPayload)
def export_admin_problem_import_template(
    _: User = Depends(get_current_admin_user),
) -> ProblemBulkImportPayload:
    """Return a sample problem import template."""
    return ProblemBulkImportPayload(items=_build_problem_import_template_items())


@router.get("/problems/import/template.zip")
def export_admin_problem_import_template_zip(
    _: User = Depends(get_current_admin_user),
) -> Response:
    """Return the sample problem import template as a zip archive."""
    payload = export_problem_packages_zip(
        _build_problem_import_template_export_items(),
        root_name="oj-problem-package-template",
        naming="slug",
    )
    return Response(
        content=payload,
        media_type="application/zip",
        headers={"Content-Disposition": 'attachment; filename="oj-problem-package-template.zip"'},
    )


@router.post("/problems/import", response_model=ProblemBulkImportResult, status_code=status.HTTP_201_CREATED)
def import_admin_problems(
    payload: ProblemBulkImportPayload,
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> ProblemBulkImportResult:
    """Bulk import problems and testcases from JSON payload."""
    created_problems: list[AdminProblemDetail] = []
    errors: list[ProblemImportErrorItem] = []
    seen_slugs: set[str] = set()
    for index, item in enumerate(payload.items, start=1):
        if item.slug in seen_slugs:
            errors.append(ProblemImportErrorItem(index=index, slug=item.slug, field="slug", message="导入文件中存在重复 slug"))
            continue
        seen_slugs.add(item.slug)
        existing = get_problem_by_slug(db, item.slug)
        if existing is not None:
            errors.append(ProblemImportErrorItem(index=index, slug=item.slug, field="slug", message="题目 slug 已存在"))

    if not payload.items:
        errors.append(ProblemImportErrorItem(index=0, field="items", message="导入文件中没有题目数据"))

    if errors:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "message": "导入失败，请修正后重试。",
                "errors": [item.model_dump() for item in errors],
            },
        )

    for item in payload.items:
        problem = create_problem_with_test_cases(
            db,
            ProblemCreate(**item.model_dump(exclude={"test_cases"})),
            item.test_cases,
        )
        created_problems.append(AdminProblemDetail.model_validate(get_admin_problem_by_id(db, problem.id)))

    return ProblemBulkImportResult(created_items=created_problems, errors=[])


@router.get("/problems/{problem_id}/export", response_model=ProblemExportItem)
def export_admin_problem(
    problem_id: int,
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> ProblemExportItem:
    """Export one problem and its testcases as JSON."""
    problem = get_admin_problem_by_id(db, problem_id)
    if problem is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")
    return ProblemExportItem.model_validate(problem)


@router.get("/problems/{problem_id}/export.zip")
def export_admin_problem_zip(
    problem_id: int,
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> Response:
    """Export one problem and its testcases as one zip archive."""
    problem = get_admin_problem_by_id(db, problem_id)
    if problem is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")
    exported = ProblemExportItem.model_validate(problem)
    root_name = exported.slug or f"problem-{problem_id}"
    payload = export_problem_packages_zip([exported], root_name=root_name, naming="slug")
    filename = f"{root_name}.zip"
    return Response(
        content=payload,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/problems", response_model=AdminProblemDetail, status_code=status.HTTP_201_CREATED)
def create_admin_problem(
    payload: ProblemCreate,
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> AdminProblemDetail:
    """Create a new problem."""
    existing = get_problem_by_slug(db, payload.slug)
    if existing is not None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Problem slug already exists")

    problem = create_problem(db, payload)
    problem = get_admin_problem_by_id(db, problem.id)
    return AdminProblemDetail.model_validate(problem)


@router.get("/problems/{problem_id}", response_model=AdminProblemDetail)
def read_admin_problem(
    problem_id: int,
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> AdminProblemDetail:
    """Return one problem with testcase details."""
    problem = get_admin_problem_by_id(db, problem_id)
    if problem is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")

    return AdminProblemDetail.model_validate(problem)


@router.put("/problems/{problem_id}", response_model=AdminProblemDetail)
def update_admin_problem(
    problem_id: int,
    payload: ProblemUpdate,
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> AdminProblemDetail:
    """Update one problem."""
    problem = get_admin_problem_by_id(db, problem_id)
    if problem is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")

    existing = get_problem_by_slug(db, payload.slug)
    if existing is not None and existing.id != problem_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Problem slug already exists")

    update_problem(db, problem, payload)
    refreshed = get_admin_problem_by_id(db, problem_id)
    return AdminProblemDetail.model_validate(refreshed)


@router.delete("/problems/{problem_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_admin_problem(
    problem_id: int,
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> Response:
    """Delete one problem."""
    problem = get_admin_problem_by_id(db, problem_id)
    if problem is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")

    delete_problem(db, problem)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/problems/bulk-delete")
def bulk_delete_admin_problems(
    payload: ProblemBulkDeletePayload,
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
):
    """Delete many problems."""
    ids = [problem_id for problem_id in dict.fromkeys(payload.ids) if problem_id > 0]
    if not ids:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="未选择题目")

    deleted_ids: list[int] = []
    for problem_id in ids:
        problem = get_admin_problem_by_id(db, problem_id)
        if problem is None:
            continue
        delete_problem(db, problem)
        deleted_ids.append(problem_id)

    return {"deleted_ids": deleted_ids, "deleted_count": len(deleted_ids)}


@router.post("/problems/{problem_id}/test-cases", response_model=TestCaseRead, status_code=status.HTTP_201_CREATED)
def create_admin_test_case(
    problem_id: int,
    payload: TestCaseCreate,
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> TestCaseRead:
    """Create a testcase for one problem."""
    problem = get_admin_problem_by_id(db, problem_id)
    if problem is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")

    test_case = create_test_case(db, problem_id, payload)
    return TestCaseRead.model_validate(test_case)


@router.put("/test-cases/{test_case_id}", response_model=TestCaseRead)
def update_admin_test_case(
    test_case_id: int,
    payload: TestCaseUpdate,
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> TestCaseRead:
    """Update one testcase."""
    test_case = get_test_case_by_id(db, test_case_id)
    if test_case is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Test case not found")

    updated = update_test_case(db, test_case, payload)
    return TestCaseRead.model_validate(updated)


@router.put("/problems/{problem_id}/test-cases/bulk", response_model=list[TestCaseRead])
def replace_admin_test_cases(
    problem_id: int,
    payload: TestCaseBulkReplacePayload,
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> list[TestCaseRead]:
    """Replace all testcases for one problem in a single request."""
    problem = get_admin_problem_by_id(db, problem_id)
    if problem is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")
    if not payload.items:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="至少保留一个测试点")

    test_cases = replace_test_cases_for_problem(db, problem_id, payload.items)
    return [TestCaseRead.model_validate(item) for item in test_cases]


@router.delete("/test-cases/{test_case_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_admin_test_case(
    test_case_id: int,
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> Response:
    """Delete one testcase."""
    test_case = get_test_case_by_id(db, test_case_id)
    if test_case is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Test case not found")

    delete_test_case(db, test_case)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
