"""Shared enums used across models, schemas and services."""

from enum import Enum


class DifficultyLevel(str, Enum):
    """Difficulty labels used by problems."""

    EASY = "easy"
    MEDIUM = "medium"
    HARD = "hard"


class ProgrammingLanguage(str, Enum):
    """Languages currently supported by the OJ."""

    C11 = "c11"
    CPP20 = "cpp20"
    CSHARP = "csharp"
    GO = "go"
    JAVA17 = "java17"
    JAVASCRIPT = "javascript"
    KOTLIN = "kotlin"
    PHP = "php"
    PYTHON311 = "python311"
    RUST = "rust"


SUPPORTED_SUBMISSION_LANGUAGES: tuple[ProgrammingLanguage, ...] = (
    ProgrammingLanguage.C11,
    ProgrammingLanguage.CPP20,
    ProgrammingLanguage.JAVA17,
    ProgrammingLanguage.JAVASCRIPT,
    ProgrammingLanguage.PYTHON311,
)


class JudgeStatus(str, Enum):
    """Unified status enum for submissions and testcase results."""

    PENDING = "PENDING"
    RUNNING = "RUNNING"
    AC = "AC"
    WA = "WA"
    TLE = "TLE"
    RE = "RE"
    CE = "CE"
