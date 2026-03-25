# Use Python 3.11 to match the target runtime.
FROM python:3.11-slim

# Keep Python output unbuffered for easier container debugging.
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

WORKDIR /app

# Install Python dependencies first to improve build caching.
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy application source and migration files.
COPY app ./app
COPY alembic ./alembic
COPY alembic.ini ./
COPY scripts ./scripts
COPY problem_packages ./problem_packages

EXPOSE 8000

# Start the API server with Uvicorn.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
