"""Application configuration loaded from environment variables."""

from pathlib import Path

from pydantic import computed_field
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    """Central settings object for the backend service."""

    app_name: str = "wustacm_oj-beta Backend"
    app_env: str = "development"
    app_host: str = "0.0.0.0"
    app_port: int = 8000
    api_prefix: str = "/api"
    cors_origins_raw: str = "http://127.0.0.1:5173,http://localhost:5173"
    cors_origin_regex: str = r"https?://(localhost|127\.0\.0\.1)(:\d+)?$"

    postgres_host: str = "127.0.0.1"
    postgres_port: int = 5432
    postgres_db: str = "oj_demo"
    postgres_user: str = "oj_demo_user"
    postgres_password: str = "oj_demo_pass_2026"

    jwt_secret_key: str = "replace-with-a-long-random-secret"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60

    redis_host: str = "127.0.0.1"
    redis_port: int = 6379
    redis_db: int = 0
    judge_queue_name: str = "oj:judge_queue"
    judge_worker_heartbeat_key: str = "oj:judge_worker_heartbeat"
    judge_worker_heartbeat_interval_seconds: int = 5
    judge_worker_heartbeat_timeout_seconds: int = 20
    judge0_active_submission_key: str = "oj:judge0_active_submissions"
    judge0_active_submission_ttl_seconds: int = 300

    judge_backend: str = "docker"
    judge_docker_binary: str = "docker"
    judge_workdir_root: str = "/tmp/oj_runner"
    judge_docker_c_image: str = "gcc:13"
    judge_docker_cpp_image: str = "gcc:13"
    judge_docker_csharp_image: str = "mcr.microsoft.com/dotnet/sdk:8.0"
    judge_docker_go_image: str = "golang:1.22"
    judge_docker_java_image: str = "eclipse-temurin:17-jdk"
    judge_docker_javascript_image: str = "node:20-bookworm-slim"
    judge_docker_kotlin_image: str = "zenika/kotlin:latest"
    judge_docker_php_image: str = "php:8.3-cli"
    judge_docker_python_image: str = "python:3.11-slim"
    judge_docker_rust_image: str = "rust:1.77-slim"
    judge_image_pull_timeout_seconds: int = 600
    judge_compile_timeout_seconds: int = 45
    judge_run_extra_timeout_seconds: int = 2
    judge_runs_per_testcase: int = 3
    judge_max_retry_attempts: int = 2
    judge_memory_limit_mb_default: int = 512
    judge_java_memory_floor_mb: int = 1024
    judge_java_heap_reserve_mb: int = 256
    judge_runner_cpus: float = 2.0
    judge_runner_pids_limit: int = 512
    judge_runner_nofile_limit: int = 1024
    judge_runner_uid: int = 65534
    judge_runner_gid: int = 65534
    judge_runner_tmpfs_size_mb: int = 256
    judge_seccomp_profile_path: str = ""
    judge0_base_url: str = "http://127.0.0.1:2358"
    judge0_wait_timeout_seconds: int = 180
    judge0_poll_interval_seconds: float = 0.2
    judge0_batch_tokens_per_request: int = 16
    judge0_multifile_max_cpu_time_seconds: float = 15.0
    judge0_multifile_max_wall_time_seconds: float = 20.0
    judge0_submission_probe_batch_size: int = 1
    judge0_submission_conservative_batch_size: int = 2
    judge0_submission_parallel_batch_size: int = 16
    judge0_fast_lane_queue_threshold: int = 0
    judge0_fast_lane_active_submission_threshold: int = 1
    judge0_api_token: str = ""
    contest_leaderboard_cache_seconds: int = 15

    domjudge_enabled: bool = False
    domjudge_base_url: str = "http://127.0.0.1:12345/domjudge/api"
    domjudge_username: str = "admin"
    domjudge_password: str = "admin"
    domjudge_contest_id: str = "1"
    domjudge_poll_interval_seconds: int = 2
    domjudge_max_poll_seconds: int = 120
    domjudge_language_c11: str = "c"
    domjudge_language_cpp20: str = "cpp"
    domjudge_language_csharp: str = "csharp"
    domjudge_language_go: str = "go"
    domjudge_language_java17: str = "java"
    domjudge_language_javascript: str = "js"
    domjudge_language_kotlin: str = "kt"
    domjudge_language_php: str = "php"
    domjudge_language_python311: str = "py3"
    domjudge_language_rust: str = "rust"

    rate_limit_enabled: bool = True
    rate_limit_login_limit: int = 10
    rate_limit_login_window_seconds: int = 60
    rate_limit_register_limit: int = 5
    rate_limit_register_window_seconds: int = 600
    rate_limit_submission_limit: int = 20
    rate_limit_submission_window_seconds: int = 60
    rate_limit_contest_register_limit: int = 10
    rate_limit_contest_register_window_seconds: int = 60

    public_upload_dir: str = ""
    public_upload_url_prefix: str = "/public/upload"

    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    @computed_field  # type: ignore[prop-decorator]
    @property
    def database_url(self) -> str:
        """Build the PostgreSQL DSN from individual environment variables."""
        return (
            f"postgresql+psycopg2://{self.postgres_user}:{self.postgres_password}"
            f"@{self.postgres_host}:{self.postgres_port}/{self.postgres_db}"
        )

    @computed_field  # type: ignore[prop-decorator]
    @property
    def cors_origins(self) -> list[str]:
        """Parse comma-separated CORS origins for frontend development."""
        return [origin.strip() for origin in self.cors_origins_raw.split(",") if origin.strip()]

    @computed_field  # type: ignore[prop-decorator]
    @property
    def redis_url(self) -> str:
        """Build the Redis connection string for queue operations."""
        return f"redis://{self.redis_host}:{self.redis_port}/{self.redis_db}"

    @computed_field  # type: ignore[prop-decorator]
    @property
    def domjudge_api_base_url(self) -> str:
        """Normalize DOMjudge API base URL."""
        normalized = self.domjudge_base_url.rstrip("/")
        return normalized if normalized.endswith("/api") else f"{normalized}/api"


settings = Settings()
