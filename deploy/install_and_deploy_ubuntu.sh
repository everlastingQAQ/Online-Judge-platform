#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
BACKEND_ENV_TEMPLATE="${PROJECT_ROOT}/backend/.env.compose.example"
BACKEND_ENV_FILE="${PROJECT_ROOT}/backend/.env.compose"
DEPLOY_ENV_FILE="${SCRIPT_DIR}/.env"

JUDGE_BACKEND="judge0"
JUDGE0_WORKER_REPLICAS=1
PUBLIC_UPLOAD_HOST_DIR="/srv/oj/public_upload"
ADMIN_USERNAME="admin"
ADMIN_EMAIL="admin@example.com"
ADMIN_PASSWORD="admin123456"

usage() {
  cat <<'EOF'
Usage:
  bash deploy/install_and_deploy_ubuntu.sh [options]

Options:
  --judge-backend docker|judge0   Judge backend to enable. Default: judge0
  --judge0-worker-replicas N      Judge0 worker replica count. Default: 1
  --public-upload-dir PATH        Host directory mounted to /public/upload
  --admin-username NAME           Admin username
  --admin-email EMAIL             Admin email
  --admin-password PASSWORD       Admin password
  -h, --help                      Show this help
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --judge-backend)
      JUDGE_BACKEND="$2"
      shift 2
      ;;
    --judge0-worker-replicas)
      JUDGE0_WORKER_REPLICAS="$2"
      shift 2
      ;;
    --public-upload-dir)
      PUBLIC_UPLOAD_HOST_DIR="$2"
      shift 2
      ;;
    --admin-username)
      ADMIN_USERNAME="$2"
      shift 2
      ;;
    --admin-email)
      ADMIN_EMAIL="$2"
      shift 2
      ;;
    --admin-password)
      ADMIN_PASSWORD="$2"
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

if [[ "${JUDGE_BACKEND}" != "docker" && "${JUDGE_BACKEND}" != "judge0" ]]; then
  echo "Unsupported judge backend: ${JUDGE_BACKEND}" >&2
  exit 1
fi

if ! [[ "${JUDGE0_WORKER_REPLICAS}" =~ ^[0-9]+$ ]] || [[ "${JUDGE0_WORKER_REPLICAS}" -lt 1 ]]; then
  echo "Judge0 worker replicas must be a positive integer." >&2
  exit 1
fi

need_root() {
  if [[ "${EUID}" -ne 0 ]]; then
    echo "Please run this script with sudo." >&2
    exit 1
  fi
}

install_docker() {
  export DEBIAN_FRONTEND=noninteractive

  apt-get update
  apt-get install -y ca-certificates curl gnupg

  install -m 0755 -d /etc/apt/keyrings
  if [[ ! -f /etc/apt/keyrings/docker.asc ]]; then
    curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
    chmod a+r /etc/apt/keyrings/docker.asc
  fi

  . /etc/os-release
  echo \
    "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu \
    ${UBUNTU_CODENAME} stable" \
    > /etc/apt/sources.list.d/docker.list

  apt-get update
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin git
  systemctl enable --now docker
}

prepare_host_dirs() {
  install -d -m 0755 "${PUBLIC_UPLOAD_HOST_DIR}"
  install -d -m 1777 /tmp/oj_runner
}

configure_backend_env() {
  cp "${BACKEND_ENV_TEMPLATE}" "${BACKEND_ENV_FILE}"
  python3 - "${BACKEND_ENV_FILE}" "${JUDGE_BACKEND}" <<'PY'
from pathlib import Path
import sys

path = Path(sys.argv[1])
judge_backend = sys.argv[2]
text = path.read_text(encoding="utf-8")
lines = []
replaced = False
for line in text.splitlines():
    if line.startswith("JUDGE_BACKEND="):
        lines.append(f"JUDGE_BACKEND={judge_backend}")
        replaced = True
    else:
        lines.append(line)
if not replaced:
    lines.append(f"JUDGE_BACKEND={judge_backend}")
path.write_text("\n".join(lines) + "\n", encoding="utf-8")
PY
}

write_deploy_env() {
  local worker_install_docker_cli="1"
  if [[ "${JUDGE_BACKEND}" == "judge0" ]]; then
    worker_install_docker_cli="0"
  fi
  cat > "${DEPLOY_ENV_FILE}" <<EOF
PUBLIC_UPLOAD_HOST_DIR=${PUBLIC_UPLOAD_HOST_DIR}
WORKER_INSTALL_DOCKER_CLI=${worker_install_docker_cli}
JUDGE0_WORKER_REPLICAS=${JUDGE0_WORKER_REPLICAS}
JUDGE0_INTERNAL_WORKERS=1
WORKER_CONCURRENCY=1
EOF
}

start_services() {
  cd "${SCRIPT_DIR}"
  if [[ "${JUDGE_BACKEND}" == "judge0" ]]; then
    docker compose up -d judge0-db judge0-redis judge0-init judge0-server db redis backend worker frontend
    docker compose up -d --scale judge0-worker="${JUDGE0_WORKER_REPLICAS}" judge0-worker
  else
    docker compose up -d db redis backend worker frontend
  fi
}

provision_admin() {
  cd "${SCRIPT_DIR}"
  local attempt
  for attempt in $(seq 1 30); do
    if docker compose exec -T backend python scripts/create_admin.py \
      --username "${ADMIN_USERNAME}" \
      --email "${ADMIN_EMAIL}" \
      --password "${ADMIN_PASSWORD}"; then
      return 0
    fi
    echo "[deploy] admin provisioning is waiting for backend migrations (${attempt}/30)" >&2
    sleep 2
  done
  echo "[deploy] failed to provision admin after waiting for backend migrations" >&2
  return 1
}

print_summary() {
  cat <<EOF

Deployment finished.

Judge backend: ${JUDGE_BACKEND}
Judge0 worker replicas: ${JUDGE0_WORKER_REPLICAS}
Frontend: http://127.0.0.1:5173
Backend API: http://127.0.0.1:8003/docs
Admin username: ${ADMIN_USERNAME}
Admin email: ${ADMIN_EMAIL}

If this server is remote, replace 127.0.0.1 with the server IP or domain.
EOF
}

need_root
install_docker
prepare_host_dirs
configure_backend_env
write_deploy_env
start_services
provision_admin
print_summary
