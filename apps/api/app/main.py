"""
Aplicação FastAPI principal.

Inicialização:
  - HTTP client (httpx)
  - Redis pool
  - JWKS (Keycloak)
  - Background task para refresh de JWKS
  - Prometheus metrics
  - OpenTelemetry tracing (se TRACING_ENABLED)
"""

from __future__ import annotations

import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from prometheus_fastapi_instrumentator import Instrumentator

from app.config import settings
from app.http_client import close_http_client, init_http_client
from app.jwt_utils import init_jwks, jwks_background_refresh
from app.logging_config import configure_logging
from app.redis_cache import close_redis, init_redis
from app.routers import auth, credentials, webhooks
from app.telemetry import init_telemetry, shutdown_telemetry

configure_logging()
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Gerencia o ciclo de vida do app (startup/shutdown)."""
    logger.info("Iniciando %s (env=%s)", settings.OTEL_SERVICE_NAME, settings.ENV)

    # ── HTTP client ────────────────────────────────────────────────────────
    await init_http_client()

    # ── Redis ──────────────────────────────────────────────────────────────
    try:
        await init_redis()
    except Exception as exc:  # noqa: BLE001
        logger.error("Redis indisponível no startup: %s — continuando sem cache", exc)

    # ── JWKS (Keycloak) ────────────────────────────────────────────────────
    try:
        await init_jwks()
    except Exception as exc:  # noqa: BLE001
        logger.error("JWKS indisponível no startup: %s — fallback para introspecção", exc)

    # ── Telemetry ──────────────────────────────────────────────────────────
    init_telemetry(app)

    # ── Background task: refresh JWKS ──────────────────────────────────────
    refresh_task = asyncio.create_task(jwks_background_refresh())

    logger.info("App pronto para receber requisições")

    yield

    # ── Shutdown ───────────────────────────────────────────────────────────
    logger.info("Encerrando app")
    refresh_task.cancel()
    try:
        await refresh_task
    except asyncio.CancelledError:
        pass

    await close_redis()
    await close_http_client()
    shutdown_telemetry()
    logger.info("App encerrado")


app = FastAPI(
    title="SaaS Campaigns API",
    version="1.0.0",
    lifespan=lifespan,
)

# ── Routers ──────────────────────────────────────────────────────────────────
app.include_router(auth.router)
app.include_router(credentials.router)
app.include_router(webhooks.router)


# ── Health ───────────────────────────────────────────────────────────────────
@app.get("/health")
async def health():
    return {"status": "ok"}


@app.get("/")
async def root():
    return {"message": "SaaS Campaigns API"}


# ── Metrics (após definição das rotas) ────────────────────────────────────────
Instrumentator(
    should_group_status_codes=True,
    should_ignore_untemplated=True,
    should_respect_env_var=True,
    env_var_name="ENABLE_METRICS",
    inprogress_name="http_requests_inprogress",
    inprogress_labels=True,
).instrument(app).expose(app, endpoint="/metrics", include_in_schema=False)
