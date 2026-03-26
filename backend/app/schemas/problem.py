"""Problem and testcase schemas."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.core.enums import DifficultyLevel


class ProblemBase(BaseModel):
    """Fields shared by problem schemas."""

    title: str = Field(min_length=1, max_length=200)
    slug: str = Field(min_length=1, max_length=100)
    domjudge_problem_id: str | None = Field(default=None, max_length=100)
    source: str | None = Field(default=None, max_length=200)
    description: str
    input_description: str
    output_description: str
    sample_input: str
    sample_output: str
    difficulty: DifficultyLevel
    tags: list[str] = Field(default_factory=list)
    time_limit_ms: int = Field(gt=0)
    memory_limit_mb: int = Field(gt=0)


class ProblemListItem(BaseModel):
    """Problem summary used by the list endpoint."""

    id: int
    title: str
    slug: str
    public_id: str
    source: str | None = None
    difficulty: DifficultyLevel
    tags: list[str] = Field(default_factory=list)
    time_limit_ms: int
    memory_limit_mb: int
    created_at: datetime
    is_solved: bool = False

    model_config = ConfigDict(from_attributes=True)


class ProblemRead(ProblemBase):
    """Full public problem payload."""

    id: int
    public_id: str
    created_at: datetime
    samples: list["ProblemSampleRead"] = Field(default_factory=list)

    model_config = ConfigDict(from_attributes=True)


class ProblemSampleRead(BaseModel):
    """Public-facing sample pair."""

    input: str
    output: str


class TestCaseRead(BaseModel):
    """Testcase schema reserved for internal or future admin APIs."""

    id: int
    problem_id: int
    input_data: str
    expected_output: str
    is_sample: bool

    model_config = ConfigDict(from_attributes=True)


class TestCaseCreate(BaseModel):
    """Payload used by admins to create a testcase."""

    input_data: str = ""
    expected_output: str = ""
    is_sample: bool = False


class TestCaseUpdate(BaseModel):
    """Payload used by admins to update a testcase."""

    input_data: str = ""
    expected_output: str = ""
    is_sample: bool = False


class ProblemCreate(ProblemBase):
    """Payload used by admins to create a problem."""

    pass


class ProblemUpdate(ProblemBase):
    """Payload used by admins to update a problem."""

    pass


class ProblemImportItem(ProblemBase):
    """One importable problem bundle including testcases."""

    test_cases: list[TestCaseCreate] = Field(default_factory=list)


class ProblemBulkImportPayload(BaseModel):
    """Bulk import payload for multiple problems."""

    items: list[ProblemImportItem] = Field(default_factory=list)


class ProblemImportErrorItem(BaseModel):
    """One validation or import error for bulk problem import."""

    index: int
    slug: str | None = None
    field: str | None = None
    message: str


class ProblemBulkImportResult(BaseModel):
    """Structured result for bulk problem import."""

    created_items: list["AdminProblemDetail"] = Field(default_factory=list)
    errors: list[ProblemImportErrorItem] = Field(default_factory=list)


class TestCaseBulkReplacePayload(BaseModel):
    """Replace all testcases for one problem."""

    items: list[TestCaseCreate] = Field(default_factory=list)


class ProblemExportItem(ProblemRead):
    """Exportable problem bundle including testcases."""

    test_cases: list[TestCaseRead] = Field(default_factory=list)


class ProblemBulkExportPayload(BaseModel):
    """Bulk export payload for multiple problems."""

    items: list[ProblemExportItem] = Field(default_factory=list)


class ProblemListPage(BaseModel):
    """Paginated public problem list response."""

    items: list[ProblemListItem] = Field(default_factory=list)
    total: int
    page: int
    page_size: int
    total_pages: int
    available_tags: list[str] = Field(default_factory=list)


class AdminProblemListItem(ProblemListItem):
    """Admin-facing problem list item."""

    domjudge_problem_id: str | None = None


class AdminProblemDetail(ProblemRead):
    """Full admin-facing problem payload including testcases."""

    test_cases: list[TestCaseRead] = Field(default_factory=list)


ProblemRead.model_rebuild()
ProblemBulkImportResult.model_rebuild()
