#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
BACKEND_ENV_FILE="${PROJECT_ROOT}/backend/.env.compose"
BACKEND_ENV_TEMPLATE="${PROJECT_ROOT}/backend/.env.compose.example"

SQL_BACKUP=""
QDUOJ_SQL=""
QDUOJ_TESTCASE=""
IMPORT_ROOT=""
UPLOAD_DIR=""
REWRITE_IMAGES=0
REPLACE_MISSING_IMAGES=0
DEDUPE_PROBLEMS=0
CLEAN_CONVERT_OUTPUT=1
CONVERT_OUTPUT="/tmp/qduoj-converted"

usage() {
  cat <<'EOF'
Usage:
  bash deploy/restore_data.sh [options]

Options:
  --sql-backup PATH            Restore a PostgreSQL SQL dump directly into oj_demo.
  --qduoj-sql PATH             Path to legacy QingdaoU oj_problem.sql.
  --qduoj-testcase PATH        Path to legacy QingdaoU test_case directory.
  --import-root PATH           Import existing problem package directories from PATH.
  --upload-dir PATH            Host upload directory used for /public/upload images.
  --rewrite-images             Rewrite legacy /public/upload links in problem statements.
  --replace-missing-images     Replace broken image tags with placeholders.
  --dedupe-problems            Remove fully duplicated imported problems after restore.
  --convert-output PATH        Temporary output directory for converted QDUOJ packages.
  --no-clean-convert-output    Keep existing convert output directory contents.
  -h, --help                   Show this help.

Examples:
  bash deploy/restore_data.sh --sql-backup /srv/backup/oj.sql
  bash deploy/restore_data.sh --qduoj-sql /srv/backup/oj_problem.sql --qduoj-testcase /srv/backup/test_case
  bash deploy/restore_data.sh --import-root /srv/packages --upload-dir /srv/oj/public_upload --rewrite-images
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --sql-backup)
      SQL_BACKUP="$2"
      shift 2
      ;;
    --qduoj-sql)
      QDUOJ_SQL="$2"
      shift 2
      ;;
    --qduoj-testcase)
      QDUOJ_TESTCASE="$2"
      shift 2
      ;;
    --import-root)
      IMPORT_ROOT="$2"
      shift 2
      ;;
    --upload-dir)
      UPLOAD_DIR="$2"
      shift 2
      ;;
    --rewrite-images)
      REWRITE_IMAGES=1
      shift
      ;;
    --replace-missing-images)
      REPLACE_MISSING_IMAGES=1
      shift
      ;;
    --dedupe-problems)
      DEDUPE_PROBLEMS=1
      shift
      ;;
    --convert-output)
      CONVERT_OUTPUT="$2"
      shift 2
      ;;
    --no-clean-convert-output)
      CLEAN_CONVERT_OUTPUT=0
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

need_cmd() {
  command -v "$1" >/dev/null 2>&1 || {
    echo "Missing required command: $1" >&2
    exit 1
  }
}

compose() {
  docker compose "$@"
}

backend_container_id() {
  local id
  id="$(compose ps -q backend)"
  if [[ -z "${id}" ]]; then
    echo "Backend container is not running." >&2
    exit 1
  fi
  printf '%s\n' "${id}"
}

ensure_running() {
  cd "${SCRIPT_DIR}"
  compose ps backend db >/dev/null
}

restore_sql_backup() {
  local sql_file="$1"
  echo "[restore] importing SQL backup: ${sql_file}"
  compose exec -T db psql -U oj_demo_user -d oj_demo < "${sql_file}"
}

convert_qduoj_dump() {
  local sql_file="$1"
  local testcase_root="$2"
  local output_root="$3"
  local work_root="/tmp/restore-qduoj"
  local container_id
  local clean_flag=()
  if [[ "${CLEAN_CONVERT_OUTPUT}" -eq 1 ]]; then
    clean_flag+=(--clean)
  fi

  echo "[restore] converting QingdaoU dump to packages"
  container_id="$(backend_container_id)"
  compose exec -T backend sh -lc "rm -rf '${work_root}' '${output_root}' && mkdir -p '${work_root}'"
  docker cp "${sql_file}" "${container_id}:${work_root}/oj_problem.sql"
  docker cp "${testcase_root}" "${container_id}:${work_root}/test_case"
  compose exec -T backend python scripts/convert_qduoj_dump.py \
    "${work_root}/oj_problem.sql" \
    "${work_root}/test_case" \
    "${output_root}" \
    "${clean_flag[@]}"
}

import_problem_packages() {
  local root="$1"
  local container_root="$1"
  local work_root="/tmp/restore-import"
  local container_id
  echo "[restore] importing problem packages from: ${root}"
  if [[ -d "${root}" ]]; then
    container_id="$(backend_container_id)"
    compose exec -T backend sh -lc "rm -rf '${work_root}' && mkdir -p '${work_root}'"
    docker cp "${root}" "${container_id}:${work_root}/packages"
    container_root="${work_root}/packages"
  fi
  compose exec -T backend python scripts/import_problem_packages.py "${container_root}" --upsert
}

rewrite_problem_images() {
  echo "[restore] rewriting legacy image URLs"
  compose exec -T backend python scripts/rewrite_problem_image_urls.py
}

replace_missing_problem_images() {
  echo "[restore] replacing broken image tags"
  compose exec -T backend python scripts/replace_missing_problem_images.py
}

dedupe_problem_records() {
  echo "[restore] deduplicating fully identical problems"
  compose exec -T backend python scripts/dedupe_problems.py
}

print_notes() {
  cat <<EOF

[restore] completed.

Notes:
- If you restored raw SQL, verify migrations and schema compatibility.
- If you imported QDUOJ packages, review skipped packages in the conversion output.
- If you passed --upload-dir, make sure deploy/.env or the deploy command uses:
  PUBLIC_UPLOAD_HOST_DIR=${UPLOAD_DIR:-/srv/oj/public_upload}
- If images still do not display, run:
  bash deploy/restore_data.sh --upload-dir <dir> --rewrite-images --replace-missing-images
EOF
}

need_cmd docker
if [[ ! -f "${BACKEND_ENV_FILE}" ]]; then
  cp "${BACKEND_ENV_TEMPLATE}" "${BACKEND_ENV_FILE}"
fi
ensure_running

if [[ -n "${SQL_BACKUP}" ]]; then
  [[ -f "${SQL_BACKUP}" ]] || { echo "SQL backup not found: ${SQL_BACKUP}" >&2; exit 1; }
  restore_sql_backup "${SQL_BACKUP}"
fi

if [[ -n "${QDUOJ_SQL}" || -n "${QDUOJ_TESTCASE}" ]]; then
  [[ -n "${QDUOJ_SQL}" && -n "${QDUOJ_TESTCASE}" ]] || {
    echo "Both --qduoj-sql and --qduoj-testcase are required together." >&2
    exit 1
  }
  [[ -f "${QDUOJ_SQL}" ]] || { echo "QDUOJ SQL dump not found: ${QDUOJ_SQL}" >&2; exit 1; }
  [[ -d "${QDUOJ_TESTCASE}" ]] || { echo "QDUOJ test_case dir not found: ${QDUOJ_TESTCASE}" >&2; exit 1; }
  convert_qduoj_dump "${QDUOJ_SQL}" "${QDUOJ_TESTCASE}" "${CONVERT_OUTPUT}"
  import_problem_packages "${CONVERT_OUTPUT}"
fi

if [[ -n "${IMPORT_ROOT}" ]]; then
  [[ -d "${IMPORT_ROOT}" ]] || { echo "Import root not found: ${IMPORT_ROOT}" >&2; exit 1; }
  import_problem_packages "${IMPORT_ROOT}"
fi

if [[ -n "${UPLOAD_DIR}" ]]; then
  [[ -d "${UPLOAD_DIR}" ]] || { echo "Upload dir not found: ${UPLOAD_DIR}" >&2; exit 1; }
  echo "[restore] upload directory present: ${UPLOAD_DIR}"
fi

if [[ "${REWRITE_IMAGES}" -eq 1 ]]; then
  rewrite_problem_images
fi

if [[ "${REPLACE_MISSING_IMAGES}" -eq 1 ]]; then
  replace_missing_problem_images
fi

if [[ "${DEDUPE_PROBLEMS}" -eq 1 ]]; then
  dedupe_problem_records
fi

print_notes
