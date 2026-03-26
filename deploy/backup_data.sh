#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
BACKEND_ENV_FILE="${PROJECT_ROOT}/backend/.env.compose"
BACKEND_ENV_TEMPLATE="${PROJECT_ROOT}/backend/.env.compose.example"
BACKUP_ROOT="/tmp/oj-backup"
UPLOAD_DIR=""
QDUOJ_SQL=""
QDUOJ_TESTCASE=""

usage() {
  cat <<'EOF'
Usage:
  bash deploy/backup_data.sh [backup-root] [options]

Arguments:
  backup-root                  Backup output directory. Default: /tmp/oj-backup

Options:
  --upload-dir PATH            Archive the current public upload directory.
  --qduoj-sql PATH             Copy legacy QingdaoU oj_problem.sql into the backup.
  --qduoj-testcase PATH        Archive legacy QingdaoU test_case directory.
  -h, --help                   Show this help.
EOF
}

if [[ $# -gt 0 && "${1:-}" != -* ]]; then
  BACKUP_ROOT="$1"
  shift
fi

while [[ $# -gt 0 ]]; do
  case "$1" in
    --upload-dir)
      UPLOAD_DIR="$2"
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

command -v docker >/dev/null 2>&1 || {
  echo "Missing required command: docker" >&2
  exit 1
}

if [[ ! -f "${BACKEND_ENV_FILE}" ]]; then
  cp "${BACKEND_ENV_TEMPLATE}" "${BACKEND_ENV_FILE}"
fi

cd "${SCRIPT_DIR}"

mkdir -p "${BACKUP_ROOT}"
TIMESTAMP="$(date +%Y%m%d-%H%M%S)"
TARGET_DIR="${BACKUP_ROOT}/oj-backup-${TIMESTAMP}"
mkdir -p "${TARGET_DIR}"

echo "[backup] exporting PostgreSQL database"
docker compose exec -T db pg_dump -U oj_demo_user -d oj_demo > "${TARGET_DIR}/oj_demo.sql"

if [[ -n "${UPLOAD_DIR}" ]]; then
  [[ -d "${UPLOAD_DIR}" ]] || { echo "Upload dir not found: ${UPLOAD_DIR}" >&2; exit 1; }
  echo "[backup] archiving upload directory"
  tar czf "${TARGET_DIR}/public_upload.tar.gz" -C "$(dirname "${UPLOAD_DIR}")" "$(basename "${UPLOAD_DIR}")"
fi

if [[ -n "${QDUOJ_SQL}" ]]; then
  [[ -f "${QDUOJ_SQL}" ]] || { echo "QDUOJ SQL not found: ${QDUOJ_SQL}" >&2; exit 1; }
  echo "[backup] copying QingdaoU SQL dump"
  cp "${QDUOJ_SQL}" "${TARGET_DIR}/oj_problem.sql"
fi

if [[ -n "${QDUOJ_TESTCASE}" ]]; then
  [[ -d "${QDUOJ_TESTCASE}" ]] || { echo "QDUOJ test_case dir not found: ${QDUOJ_TESTCASE}" >&2; exit 1; }
  echo "[backup] archiving QingdaoU test_case directory"
  tar czf "${TARGET_DIR}/test_case.tar.gz" -C "$(dirname "${QDUOJ_TESTCASE}")" "$(basename "${QDUOJ_TESTCASE}")"
fi

cat > "${TARGET_DIR}/README.txt" <<EOF
Backup created at: ${TIMESTAMP}

Generated files:
- oj_demo.sql
- public_upload.tar.gz (if --upload-dir was provided)
- oj_problem.sql (if --qduoj-sql was provided)
- test_case.tar.gz (if --qduoj-testcase was provided)

Restore on Ubuntu server with:
- deploy/install_and_deploy_ubuntu.sh
- deploy/restore_data.sh
- deploy/full_deploy_with_data.sh
EOF

echo "[backup] done: ${TARGET_DIR}"
