#!/usr/bin/env bash

# Recreate a local PostgreSQL container with the same credentials used by backend/.env.
set -euo pipefail

CONTAINER_NAME="oj-postgres"
POSTGRES_DB="oj_demo"
POSTGRES_USER="oj_demo_user"
POSTGRES_PASSWORD="oj_demo_pass_2026"
POSTGRES_PORT="5432"

echo "Recreating demo PostgreSQL container: ${CONTAINER_NAME}"

if docker ps -a --format '{{.Names}}' | grep -Fxq "${CONTAINER_NAME}"; then
  docker rm -f "${CONTAINER_NAME}"
fi

docker run -d \
  --name "${CONTAINER_NAME}" \
  -e POSTGRES_DB="${POSTGRES_DB}" \
  -e POSTGRES_USER="${POSTGRES_USER}" \
  -e POSTGRES_PASSWORD="${POSTGRES_PASSWORD}" \
  -p "${POSTGRES_PORT}:5432" \
  postgres:16

echo "Container started."
echo "Database: ${POSTGRES_DB}"
echo "User: ${POSTGRES_USER}"
echo "Password: ${POSTGRES_PASSWORD}"
