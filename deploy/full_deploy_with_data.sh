#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

JUDGE_BACKEND="judge0"
JUDGE0_WORKER_REPLICAS=1
PUBLIC_UPLOAD_DIR="/srv/oj/public_upload"
ADMIN_USERNAME="admin"
ADMIN_EMAIL="admin@example.com"
ADMIN_PASSWORD="admin123456"
SQL_BACKUP=""
QDUOJ_SQL=""
QDUOJ_TESTCASE=""
IMPORT_ROOT=""
IMPORT_PROJECT_PACKAGES=0
PROJECT_PACKAGE_DIR=""
REWRITE_IMAGES=0
REPLACE_MISSING_IMAGES=0
DEDUPE_PROBLEMS=0

usage() {
  cat <<'EOF'
Usage:
  sudo bash deploy/full_deploy_with_data.sh [options]

Options:
  --judge-backend docker|judge0
  --judge0-worker-replicas N
  --public-upload-dir PATH
  --admin-username NAME
  --admin-email EMAIL
  --admin-password PASSWORD
  --sql-backup PATH
  --qduoj-sql PATH
  --qduoj-testcase PATH
  --import-root PATH
  --import-project-packages
  --project-package-dir PATH
  --rewrite-images
  --replace-missing-images
  --dedupe-problems
  -h, --help
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --judge-backend) JUDGE_BACKEND="$2"; shift 2 ;;
    --judge0-worker-replicas) JUDGE0_WORKER_REPLICAS="$2"; shift 2 ;;
    --public-upload-dir) PUBLIC_UPLOAD_DIR="$2"; shift 2 ;;
    --admin-username) ADMIN_USERNAME="$2"; shift 2 ;;
    --admin-email) ADMIN_EMAIL="$2"; shift 2 ;;
    --admin-password) ADMIN_PASSWORD="$2"; shift 2 ;;
    --sql-backup) SQL_BACKUP="$2"; shift 2 ;;
    --qduoj-sql) QDUOJ_SQL="$2"; shift 2 ;;
    --qduoj-testcase) QDUOJ_TESTCASE="$2"; shift 2 ;;
    --import-root) IMPORT_ROOT="$2"; shift 2 ;;
    --import-project-packages) IMPORT_PROJECT_PACKAGES=1; shift ;;
    --project-package-dir) PROJECT_PACKAGE_DIR="$2"; shift 2 ;;
    --rewrite-images) REWRITE_IMAGES=1; shift ;;
    --replace-missing-images) REPLACE_MISSING_IMAGES=1; shift ;;
    --dedupe-problems) DEDUPE_PROBLEMS=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage >&2; exit 1 ;;
  esac
done

resolve_project_package_dir() {
  local candidate=""
  if [[ -n "${PROJECT_PACKAGE_DIR}" ]]; then
    candidate="${PROJECT_PACKAGE_DIR}"
    [[ -d "${candidate}" ]] || {
      echo "Project package dir not found: ${candidate}" >&2
      exit 1
    }
    if find "${candidate}" -name problem.json -print -quit | grep -q .; then
      printf '%s\n' "${candidate}"
      return 0
    fi
    echo "[deploy] project package dir has no problem.json packages, skipping: ${candidate}" >&2
    return 1
  fi

  for candidate in "${PROJECT_ROOT}/problem_packages" "${PROJECT_ROOT}/backend/problem_packages"; do
    if [[ -d "${candidate}" ]] && find "${candidate}" -name problem.json -print -quit | grep -q .; then
      printf '%s\n' "${candidate}"
      return 0
    fi
  done

  echo "[deploy] no importable project package directory found under ${PROJECT_ROOT}/problem_packages or ${PROJECT_ROOT}/backend/problem_packages" >&2
  return 1
}

INSTALL_CMD=(
  bash "${SCRIPT_DIR}/install_and_deploy_ubuntu.sh"
  --judge-backend "${JUDGE_BACKEND}"
  --judge0-worker-replicas "${JUDGE0_WORKER_REPLICAS}"
  --public-upload-dir "${PUBLIC_UPLOAD_DIR}"
  --admin-username "${ADMIN_USERNAME}"
  --admin-email "${ADMIN_EMAIL}"
  --admin-password "${ADMIN_PASSWORD}"
)

RESTORE_CMD=(bash "${SCRIPT_DIR}/restore_data.sh")

if [[ -n "${SQL_BACKUP}" ]]; then
  RESTORE_CMD+=(--sql-backup "${SQL_BACKUP}")
fi
if [[ -n "${QDUOJ_SQL}" ]]; then
  RESTORE_CMD+=(--qduoj-sql "${QDUOJ_SQL}")
fi
if [[ -n "${QDUOJ_TESTCASE}" ]]; then
  RESTORE_CMD+=(--qduoj-testcase "${QDUOJ_TESTCASE}")
fi
if [[ -n "${IMPORT_ROOT}" ]]; then
  RESTORE_CMD+=(--import-root "${IMPORT_ROOT}")
fi
if [[ "${IMPORT_PROJECT_PACKAGES}" -eq 1 ]]; then
  if RESOLVED_PROJECT_PACKAGE_DIR="$(resolve_project_package_dir)"; then
    RESTORE_CMD+=(--import-root "${RESOLVED_PROJECT_PACKAGE_DIR}")
  fi
fi
if [[ -n "${PUBLIC_UPLOAD_DIR}" ]]; then
  RESTORE_CMD+=(--upload-dir "${PUBLIC_UPLOAD_DIR}")
fi
if [[ "${REWRITE_IMAGES}" -eq 1 ]]; then
  RESTORE_CMD+=(--rewrite-images)
fi
if [[ "${REPLACE_MISSING_IMAGES}" -eq 1 ]]; then
  RESTORE_CMD+=(--replace-missing-images)
fi
if [[ "${DEDUPE_PROBLEMS}" -eq 1 ]]; then
  RESTORE_CMD+=(--dedupe-problems)
fi

"${INSTALL_CMD[@]}"
"${RESTORE_CMD[@]}"

cat <<EOF

Full deployment completed.

Frontend: http://127.0.0.1:5173
Backend API: http://127.0.0.1:8003/docs
Judge backend: ${JUDGE_BACKEND}
Judge0 worker replicas: ${JUDGE0_WORKER_REPLICAS}
EOF
