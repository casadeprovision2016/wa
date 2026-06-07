# =============================================================================
# backend/Dockerfile — Python 3 + Alpine | FastAPI + Celery | Poetry
# Multi-stage build: base → deps → development → production
# =============================================================================

# ── Stage 1: Base ─────────────────────────────────────────────────────────────
FROM python:3-alpine AS base

LABEL org.opencontainers.image.title="saas-campaigns-backend"
LABEL org.opencontainers.image.description="Backend API e Workers — Python / FastAPI"
LABEL org.opencontainers.image.authors="devops@example.com"

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONFAULTHANDLER=1 \
    PYTHONHASHSEED=random \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PIP_DEFAULT_TIMEOUT=100 \
    POETRY_VERSION=2.4.1 \
    POETRY_VIRTUALENVS_CREATE=false \
    POETRY_CACHE_DIR=/tmp/poetry-cache \
    APP_HOME=/app

WORKDIR ${APP_HOME}

RUN apk add --no-cache \
    postgresql-dev \
    curl \
    gcc \
    musl-dev \
    build-base

# ── Stage 2: Dependências Python ─────────────────────────────────────────────
FROM base AS deps

COPY pyproject.toml ./

RUN pip install "poetry==$POETRY_VERSION" && \
    poetry install --only main --no-root && \
    python -c "import sysconfig, tarfile, os; p=sysconfig.get_path('purelib'); rel=os.path.relpath(p, '/usr/local/lib'); t=tarfile.open('/deps.tar.gz', 'w:gz'); t.add(p, arcname=rel); t.close()"

# ── Stage 3: Development ──────────────────────────────────────────────────────
FROM deps AS development

COPY --chown=nobody:nogroup . .
RUN poetry install --with dev

USER root

EXPOSE 8000

ENTRYPOINT ["./entrypoint.sh"]
CMD ["uvicorn", "app.main:app", \
     "--host", "0.0.0.0", \
     "--port", "8000", \
     "--reload", \
     "--log-level", "debug"]

# ── Stage 4: Production ───────────────────────────────────────────────────────
FROM base AS production

RUN addgroup -S appgroup && \
    adduser -S appuser -G appgroup

WORKDIR ${APP_HOME}

COPY --from=deps /deps.tar.gz /deps.tar.gz
RUN tar xzf /deps.tar.gz -C /usr/local/lib/ && rm /deps.tar.gz
COPY --from=deps /usr/local/bin /usr/local/bin

COPY --chown=appuser:appgroup . .

USER appuser

EXPOSE 8000

ENTRYPOINT ["./entrypoint.sh"]

HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
    CMD curl -sf http://localhost:8000/health || exit 1

CMD ["gunicorn", "app.main:app", \
     "--bind", "0.0.0.0:8000", \
     "--workers", "4", \
     "--worker-class", "uvicorn.workers.UvicornWorker", \
     "--worker-connections", "1000", \
     "--timeout", "30", \
     "--keep-alive", "5", \
     "--access-logfile", "-", \
     "--error-logfile", "-", \
     "--log-level", "info"]
