"""
Client HTTP assíncrono gerenciado via lifecycle do FastAPI.

Uso:
    from app.http_client import init_http_client, close_http_client, get_http_client

    @app.on_event("startup")
    async def startup():
        await init_http_client()

    @app.on_event("shutdown")
    async def shutdown():
        await close_http_client()

    async def some_call():
        client = await get_http_client()
        resp = await client.get(...)
"""

from __future__ import annotations

import logging
import ssl
from pathlib import Path
from typing import Optional

import httpx

from app.config import settings

logger = logging.getLogger(__name__)

_http_client: Optional[httpx.AsyncClient] = None


def _build_verify() -> bool | str | ssl.SSLContext:
    """
    Resolve o parâmetro `verify` do httpx com base nas settings.

    Ordem de precedência:
      1. OIDC_INSECURE_SKIP_VERIFY=true  → desabilita verificação (apenas dev).
      2. OIDC_SSL_CA_FILE=/path/to.pem   → usa o CA bundle informado.
      3. default (verify=True)           → trust store do sistema.
    """
    if settings.OIDC_INSECURE_SKIP_VERIFY:
        logger.warning(
            "OIDC_INSECURE_SKIP_VERIFY=true — verificação TLS desabilitada (NÃO USE EM PRODUÇÃO)"
        )
        return False
    ca_file = settings.OIDC_SSL_CA_FILE
    if ca_file:
        ca_path = Path(ca_file)
        if ca_path.is_file():
            logger.info("httpx usando CA bundle customizado: %s", ca_file)
            return ssl.create_default_context(cafile=str(ca_path))
        logger.warning(
            "OIDC_SSL_CA_FILE=%s não encontrado — usando trust store do sistema", ca_file
        )
    return True


async def init_http_client() -> None:
    """Inicializa o client HTTP global. Idempotente."""
    global _http_client
    if _http_client is not None:
        logger.warning("httpx.AsyncClient já inicializado; ignorando reinit")
        return

    timeout = httpx.Timeout(
        connect=3.0,
        read=settings.HTTP_TIMEOUT_SECONDS,
        write=settings.HTTP_TIMEOUT_SECONDS,
        pool=settings.HTTP_TIMEOUT_SECONDS,
    )
    limits = httpx.Limits(
        max_keepalive_connections=20,
        max_connections=100,
        keepalive_expiry=30.0,
    )
    _http_client = httpx.AsyncClient(
        timeout=timeout,
        limits=limits,
        http2=False,
        follow_redirects=False,
        verify=_build_verify(),
    )
    logger.info("httpx.AsyncClient inicializado (timeout=%.1fs)", settings.HTTP_TIMEOUT_SECONDS)


async def close_http_client() -> None:
    """Fecha o client HTTP global. Idempotente."""
    global _http_client
    if _http_client is None:
        return
    try:
        await _http_client.aclose()
        logger.info("httpx.AsyncClient fechado")
    except Exception as exc:  # noqa: BLE001
        logger.error("Erro ao fechar httpx.AsyncClient: %s", exc)
    finally:
        _http_client = None


def get_http_client() -> httpx.AsyncClient:
    """Retorna o client global. Deve ser chamado após init_http_client."""
    if _http_client is None:
        raise RuntimeError(
            "httpx.AsyncClient não inicializado — chame init_http_client() no startup"
        )
    return _http_client
