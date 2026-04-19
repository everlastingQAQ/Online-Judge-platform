#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
DEFAULT_CONFIG_FILE="${SCRIPT_DIR}/transfer.env"
CONFIG_FILE=""

REMOTE=""
REMOTE_PROJECT_DIR=""
REMOTE_DATA_DIR=""
QDUOJ_SQL=""
QDUOJ_TESTCASE=""
UPLOAD_DIR=""
SQL_BACKUP=""
JUDGE_BACKEND="judge0"
JUDGE0_WORKER_REPLICAS=1
ADMIN_USERNAME="admin"
ADMIN_EMAIL="admin@example.com"
ADMIN_PASSWORD="admin123456"
IMPORT_PROJECT_PACKAGES=1
REMOTE_PROJECT_PACKAGE_DIR=""
RUN_REWRITE_IMAGES=0
RUN_REPLACE_MISSING_IMAGES=0
RUN_DEDUPE_PROBLEMS=0

usage() {
  cat <<'EOF'
Usage:
  bash deploy/transfer_and_full_deploy.sh [options]

Options:
  --config PATH                    Load defaults from a shell-style config file.
  --remote USER@HOST                Remote SSH target. Required.
  --remote-project-dir PATH         Remote project directory. Default: ~/Online_judge_platform
  --remote-data-dir PATH            Remote migration data directory. Default: ~/oj_migration
  --judge-backend docker|judge0     Judge backend to deploy. Default: judge0
  --judge0-worker-replicas N        Judge0 worker replica count. Default: 1
  --admin-username NAME             Admin username for remote deploy
  --admin-email EMAIL               Admin email for remote deploy
  --admin-password PASSWORD         Admin password for remote deploy
  --import-project-packages         Import problem packages already stored inside the uploaded repository. Default: on.
  --no-import-project-packages      Skip importing repository problem packages.
  --remote-project-package-dir PATH Remote repository package directory. Defaults to auto-detect.
  --sql-backup PATH                 Local SQL backup to upload and restore directly
  --qduoj-sql PATH                  Local QingdaoU oj_problem.sql to upload
  --qduoj-testcase PATH             Local QingdaoU test_case directory to upload
  --upload-dir PATH                 Local upload directory to upload and mount
  --rewrite-images                  Rewrite legacy /public/upload URLs after restore
  --replace-missing-images          Replace broken image tags after restore
  --dedupe-problems                 Deduplicate fully identical imported problems after restore
  -h, --help                        Show this help

Examples:
  bash deploy/transfer_and_full_deploy.sh

  bash deploy/transfer_and_full_deploy.sh \
    --remote user@example-host \
    --judge-backend judge0 \
    --qduoj-sql /home/user/downloads/oj_problem.sql \
    --qduoj-testcase /home/user/downloads/test_case \
    --upload-dir /home/user/downloads/upload \
    --rewrite-images \
    --replace-missing-images \
    --dedupe-problems
EOF
}

load_config() {
  local path="$1"
  [[ -f "${path}" ]] || {
    echo "Config file not found: ${path}" >&2
    exit 1
  }
  # shellcheck disable=SC1090
  source "${path}"
}

if [[ -f "${DEFAULT_CONFIG_FILE}" ]]; then
  load_config "${DEFAULT_CONFIG_FILE}"
fi

ARGS=("$@")
for ((i = 0; i < ${#ARGS[@]}; i++)); do
  if [[ "${ARGS[i]}" == "--config" ]]; then
    if (( i + 1 >= ${#ARGS[@]} )); then
      echo "--config requires a path." >&2
      exit 1
    fi
    CONFIG_FILE="${ARGS[i + 1]}"
    break
  fi
done

if [[ -n "${CONFIG_FILE}" ]]; then
  load_config "${CONFIG_FILE}"
fi

while [[ $# -gt 0 ]]; do
  case "$1" in
    --config)
      shift 2
      ;;
    --remote) REMOTE="$2"; shift 2 ;;
    --remote-project-dir) REMOTE_PROJECT_DIR="$2"; shift 2 ;;
    --remote-data-dir) REMOTE_DATA_DIR="$2"; shift 2 ;;
    --judge-backend) JUDGE_BACKEND="$2"; shift 2 ;;
    --judge0-worker-replicas) JUDGE0_WORKER_REPLICAS="$2"; shift 2 ;;
    --admin-username) ADMIN_USERNAME="$2"; shift 2 ;;
    --admin-email) ADMIN_EMAIL="$2"; shift 2 ;;
    --admin-password) ADMIN_PASSWORD="$2"; shift 2 ;;
    --import-project-packages) IMPORT_PROJECT_PACKAGES=1; shift ;;
    --no-import-project-packages) IMPORT_PROJECT_PACKAGES=0; shift ;;
    --remote-project-package-dir) REMOTE_PROJECT_PACKAGE_DIR="$2"; shift 2 ;;
    --sql-backup) SQL_BACKUP="$2"; shift 2 ;;
    --qduoj-sql) QDUOJ_SQL="$2"; shift 2 ;;
    --qduoj-testcase) QDUOJ_TESTCASE="$2"; shift 2 ;;
    --upload-dir) UPLOAD_DIR="$2"; shift 2 ;;
    --rewrite-images) RUN_REWRITE_IMAGES=1; shift ;;
    --replace-missing-images) RUN_REPLACE_MISSING_IMAGES=1; shift ;;
    --dedupe-problems) RUN_DEDUPE_PROBLEMS=1; shift ;;
    -h|--help) usage; exit 0 ;;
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

quote() {
  printf '%q' "$1"
}

if [[ -z "${REMOTE}" ]]; then
  echo "--remote is required." >&2
  exit 1
fi

if [[ -n "${SQL_BACKUP}" && (-n "${QDUOJ_SQL}" || -n "${QDUOJ_TESTCASE}") ]]; then
  echo "Use either --sql-backup or --qduoj-sql/--qduoj-testcase, not both." >&2
  exit 1
fi

if [[ -n "${QDUOJ_SQL}" || -n "${QDUOJ_TESTCASE}" ]]; then
  [[ -n "${QDUOJ_SQL}" && -n "${QDUOJ_TESTCASE}" ]] || {
    echo "Both --qduoj-sql and --qduoj-testcase are required together." >&2
    exit 1
  }
fi

need_cmd rsync
need_cmd ssh

REMOTE_HOME=""
if [[ -z "${REMOTE_PROJECT_DIR}" || -z "${REMOTE_DATA_DIR}" ]]; then
  REMOTE_HOME="$(ssh "${REMOTE}" 'printf %s "$HOME"')"
  [[ -n "${REMOTE_HOME}" ]] || {
    echo "Failed to resolve remote home directory." >&2
    exit 1
  }
fi

if [[ -z "${REMOTE_PROJECT_DIR}" ]]; then
  REMOTE_PROJECT_DIR="${REMOTE_HOME}/Online_judge_platform"
fi

if [[ -z "${REMOTE_DATA_DIR}" ]]; then
  REMOTE_DATA_DIR="${REMOTE_HOME}/oj_migration"
fi

[[ -z "${SQL_BACKUP}" || -f "${SQL_BACKUP}" ]] || { echo "SQL backup not found: ${SQL_BACKUP}" >&2; exit 1; }
[[ -z "${QDUOJ_SQL}" || -f "${QDUOJ_SQL}" ]] || { echo "QDUOJ SQL not found: ${QDUOJ_SQL}" >&2; exit 1; }
[[ -z "${QDUOJ_TESTCASE}" || -d "${QDUOJ_TESTCASE}" ]] || { echo "QDUOJ test_case dir not found: ${QDUOJ_TESTCASE}" >&2; exit 1; }
[[ -z "${UPLOAD_DIR}" || -d "${UPLOAD_DIR}" ]] || { echo "Upload dir not found: ${UPLOAD_DIR}" >&2; exit 1; }

echo "[transfer] preparing remote directories"
ssh "${REMOTE}" "mkdir -p $(quote "${REMOTE_PROJECT_DIR}") $(quote "${REMOTE_DATA_DIR}")"

echo "[transfer] uploading project repository"
rsync -avP \
  --exclude '.git' \
  --exclude '.venv' \
  --exclude 'backend/.venv' \
  --exclude 'backend/.env.compose' \
  --exclude 'deploy/transfer.env' \
  --exclude 'frontend/node_modules' \
  --exclude 'frontend/dist' \
  --exclude '__pycache__' \
  --exclude '.pytest_cache' \
  --exclude '.mypy_cache' \
  --exclude '.DS_Store' \
  --exclude 'oj_backup' \
  --exclude 'backup' \
  --exclude 'backups' \
  --exclude 'qduoj-converted' \
  --exclude 'qduoj-converted-smoke' \
  "${PROJECT_ROOT}/" \
  "${REMOTE}:$(quote "${REMOTE_PROJECT_DIR}")/"

REMOTE_SQL_BACKUP=""
REMOTE_QDUOJ_SQL=""
REMOTE_QDUOJ_TESTCASE=""
REMOTE_UPLOAD_DIR=""

if [[ -n "${SQL_BACKUP}" ]]; then
  REMOTE_SQL_BACKUP="${REMOTE_DATA_DIR}/$(basename "${SQL_BACKUP}")"
  echo "[transfer] uploading SQL backup"
  rsync -avP "${SQL_BACKUP}" "${REMOTE}:$(quote "${REMOTE_SQL_BACKUP}")"
fi

if [[ -n "${QDUOJ_SQL}" ]]; then
  REMOTE_QDUOJ_SQL="${REMOTE_DATA_DIR}/oj_problem.sql"
  echo "[transfer] uploading QingdaoU SQL dump"
  rsync -avP "${QDUOJ_SQL}" "${REMOTE}:$(quote "${REMOTE_QDUOJ_SQL}")"
fi

if [[ -n "${QDUOJ_TESTCASE}" ]]; then
  REMOTE_QDUOJ_TESTCASE="${REMOTE_DATA_DIR}/test_case"
  echo "[transfer] uploading QingdaoU test_case directory"
  rsync -avP "${QDUOJ_TESTCASE}/" "${REMOTE}:$(quote "${REMOTE_QDUOJ_TESTCASE}")/"
fi

if [[ -n "${UPLOAD_DIR}" ]]; then
  REMOTE_UPLOAD_DIR="${REMOTE_DATA_DIR}/upload"
  echo "[transfer] uploading public upload directory"
  rsync -avP "${UPLOAD_DIR}/" "${REMOTE}:$(quote "${REMOTE_UPLOAD_DIR}")/"
fi

REMOTE_CMD="cd $(quote "${REMOTE_PROJECT_DIR}") && sudo bash deploy/full_deploy_with_data.sh --judge-backend $(quote "${JUDGE_BACKEND}") --admin-username $(quote "${ADMIN_USERNAME}") --admin-email $(quote "${ADMIN_EMAIL}") --admin-password $(quote "${ADMIN_PASSWORD}")"
REMOTE_CMD+=" --judge0-worker-replicas $(quote "${JUDGE0_WORKER_REPLICAS}")"

if [[ "${IMPORT_PROJECT_PACKAGES}" -eq 1 ]]; then
  REMOTE_CMD+=" --import-project-packages"
fi
if [[ -n "${REMOTE_PROJECT_PACKAGE_DIR}" ]]; then
  REMOTE_CMD+=" --project-package-dir $(quote "${REMOTE_PROJECT_PACKAGE_DIR}")"
fi
if [[ -n "${REMOTE_UPLOAD_DIR}" ]]; then
  REMOTE_CMD+=" --public-upload-dir $(quote "${REMOTE_UPLOAD_DIR}")"
fi
if [[ -n "${REMOTE_SQL_BACKUP}" ]]; then
  REMOTE_CMD+=" --sql-backup $(quote "${REMOTE_SQL_BACKUP}")"
fi
if [[ -n "${REMOTE_QDUOJ_SQL}" ]]; then
  REMOTE_CMD+=" --qduoj-sql $(quote "${REMOTE_QDUOJ_SQL}")"
fi
if [[ -n "${REMOTE_QDUOJ_TESTCASE}" ]]; then
  REMOTE_CMD+=" --qduoj-testcase $(quote "${REMOTE_QDUOJ_TESTCASE}")"
fi
if [[ "${RUN_REWRITE_IMAGES}" -eq 1 ]]; then
  REMOTE_CMD+=" --rewrite-images"
fi
if [[ "${RUN_REPLACE_MISSING_IMAGES}" -eq 1 ]]; then
  REMOTE_CMD+=" --replace-missing-images"
fi
if [[ "${RUN_DEDUPE_PROBLEMS}" -eq 1 ]]; then
  REMOTE_CMD+=" --dedupe-problems"
fi

echo "[transfer] running remote deployment"
ssh -t "${REMOTE}" "${REMOTE_CMD}"

cat <<EOF

[transfer] completed.

Remote project dir: ${REMOTE_PROJECT_DIR}
Remote data dir: ${REMOTE_DATA_DIR}
Remote target: ${REMOTE}
EOF
