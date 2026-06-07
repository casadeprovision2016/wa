"""
Test fixtures compartilhadas.
"""

from __future__ import annotations

import os

# Define envs ANTES de importar a app
os.environ.setdefault("ENV", "test")
os.environ.setdefault("KC_CLIENT_SECRET", "test-secret")
os.environ.setdefault("OIDC_ISSUER_URL", "https://test.localhost/realms/test")
os.environ.setdefault("REDIS_URL", "redis://localhost:6379/0")
os.environ.setdefault("META_APP_SECRET", "test-meta-secret")
os.environ.setdefault("META_VERIFY_TOKEN", "test-verify-token")
os.environ.setdefault("TELEGRAM_WEBHOOK_SECRET", "test-telegram-secret")
os.environ.setdefault("WA_UNOFFICIAL_API_TOKEN", "test-wa-token")
os.environ.setdefault("TRACING_ENABLED", "false")
os.environ.setdefault("LOG_LEVEL", "warning")

import asyncio
from typing import AsyncGenerator

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient

from app.http_client import close_http_client, init_http_client
from app.main import app
from app.redis_cache import close_redis, init_redis


@pytest.fixture(scope="session")
def event_loop():
    loop = asyncio.new_event_loop()
    yield loop
    loop.close()


@pytest_asyncio.fixture(scope="session", autouse=True)
async def _lifecycle():
    """Inicializa recursos uma vez por sessão de testes."""
    await init_http_client()
    try:
        await init_redis()
    except Exception:
        # Redis pode não estar disponível em CI sem serviço
        pass
    yield
    await close_redis()
    await close_http_client()


@pytest_asyncio.fixture
async def client() -> AsyncGenerator[AsyncClient, None]:
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac


@pytest.fixture(autouse=True)
def _reset_keycloak_admin_token_cache():
    """Reseta o cache do token service-account do Keycloak entre testes."""
    from app import keycloak_admin

    keycloak_admin._token_cache["token"] = None
    keycloak_admin._token_cache["expires_at"] = 0.0
    yield
    keycloak_admin._token_cache["token"] = None
    keycloak_admin._token_cache["expires_at"] = 0.0
