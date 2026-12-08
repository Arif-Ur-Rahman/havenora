# Image for running the booking API on a server.
#
#   docker build -t havenora-api backend
#   docker run --env-file backend/.env -p 8000:8000 havenora-api
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY alembic.ini .
COPY alembic ./alembic
COPY app ./app

# The API needs no write access to its own files.
RUN useradd --system --no-create-home api
USER api

EXPOSE 8000

# Applies any new database migrations, then starts the API.
# One process on purpose: the rate limiter counts in memory (app/ratelimit.py).
CMD ["sh", "-c", "alembic upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
