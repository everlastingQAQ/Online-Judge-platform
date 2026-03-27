FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

WORKDIR /workspace

ARG INSTALL_DOCKER_CLI=1

RUN if [ "${INSTALL_DOCKER_CLI}" = "1" ]; then \
      apt-get update && apt-get install -y --no-install-recommends docker.io && \
      if [ ! -x /usr/bin/docker ] && [ -x /usr/bin/docker.io ]; then ln -s /usr/bin/docker.io /usr/bin/docker; fi && \
      rm -rf /var/lib/apt/lists/*; \
    fi

COPY backend/requirements.txt /workspace/backend/requirements.txt
RUN pip install --no-cache-dir -r /workspace/backend/requirements.txt

COPY backend/app /workspace/backend/app
COPY worker /workspace/worker

CMD ["python", "worker/run_worker.py"]
