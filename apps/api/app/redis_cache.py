"""
Cache assíncrono de tokens em Redis.

Chave: hash SHA-256 do token (não armazena o token puro).
Valor: JSON com claims validados.
TTL: min(exp - now, AUTH_CACHE_TTL_SECONDS).
"""

from __future__ import annotations

import hashlib
import json
import logging
from typing import Optional

import redis.asyncio as aioredis

from app.config import settings

logger = logging.getLogger(__name__)

_redis: Optional[aioredis.Redis] = None


async def init_redis() -> None:
    """Inicializa o pool Redis. Se falhar, deixa _redis=None (modo degradado)."""
    global _redis
    if _redis is not None:
        return
    _redis = aioredis.from_url(
        settings.REDIS_URL,
        encoding="utf-8",
        decode_responses=True,
        max_connections=50,
        socket_timeout=2.0,
        socket_connect_timeout=2.0,
        retry_on_timeout=True,
    )
    # ping para validar conexão (silencioso em dev/test)
    try:
        await _redis.ping()
        logger.info("Redis conectado em %s", settings.REDIS_URL.split("@")[-1])
    except Exception as exc:  # noqa: BLE001
        logger.warning("Redis indisponível: %s — modo degradado (sem cache)", exc)
        _redis = None


async def close_redis() -> None:
    """Fecha o pool Redis."""
    global _redis
    if _redis is None:
        return
    try:
        await _redis.aclose()
        logger.info("Redis fechado")
    except Exception as exc:  # noqa: BLE001
        logger.error("Erro ao fechar Redis: %s", exc)
    finally:
        _redis = None


def _key(token: str) -> str:
    return f"auth:token:{hashlib.sha256(token.encode()).hexdigest()}"


async def get_cached_claims(token: str) -> Optional[dict]:
    """Recupera claims do cache. Retorna None se ausente."""
    if _redis is None:
        return None
    try:
        data = await _redis.get(_key(token))
        return json.loads(data) if data else None
    except Exception as exc:  # noqa: BLE001
        logger.warning("Erro ao ler cache de token: %s", exc)
        return None


async def cache_claims(token: str, claims: dict, ttl_seconds: int) -> None:
    """Armazena claims no cache com TTL."""
    if _redis is None or ttl_seconds <= 0:
        return
    try:
        await _redis.setex(_key(token), ttl_seconds, json.dumps(claims))
    except Exception as exc:  # noqa: BLE001
        logger.warning("Erro ao gravar cache de token: %s", exc)


async def invalidate_claims(token: str) -> None:
    """Remove entrada do cache (logout / revoke)."""
    if _redis is None:
        return
    try:
        await _redis.delete(_key(token))
    except Exception as exc:  # noqa: BLE001
        logger.warning("Erro ao invalidar cache de token: %s", exc)
