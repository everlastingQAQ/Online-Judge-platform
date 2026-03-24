"""Shared enums used across models, schemas and services."""

from enum import Enum


class DifficultyLevel(str, Enum):
    """Difficulty labels used by problems."""

    EASY = "easy"
    MEDIUM = "medium"
    HARD = "hard"


class ProgrammingLanguage(str, Enum):
    """Languages currently supported by the OJ."""

    CPP20 = "cpp20"
    PYTHON311 = "python311"


class JudgeStatus(str, Enum):
    """Unified status enum for submissions and testcase results."""

    PENDING = "PENDING"
    RUNNING = "RUNNING"
    AC = "AC"
    WA = "WA"
    TLE = "TLE"
    RE = "RE"
    CE = "CE"
