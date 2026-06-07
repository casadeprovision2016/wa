"""
Validação de tokens OIDC com:
  1. Verificação JWT local (com JWKS do Keycloak) — caminho rápido
  2. Fallback para introspecção no Keycloak
  3. Cache Redis (TTL = exp - now, limitado por AUTH_CACHE_TTL_SECONDS)
  4. Retries com exponential backoff (tenacity) na introspecção
"""

from __future__ import annotations

import logging
import time

import httpx
from fastapi import HTTPException, Request
from tenacity import (
    RetryError,
    retry,
    retry_if_exception_type,
    stop_after_attempt,
    wait_exponential,
)

from app.config import settings
from app.http_client import get_http_client
from app.jwt_utils import claims_to_headers, verify_jwt_locally
from app.redis_cache import cache_claims, get_cached_claims

logger = logging.getLogger(__name__)

INTROSPECT_URL = (
    f"{settings.KC_INTERNAL_URL}/realms/{settings.KC_REALM}"
    "/protocol/openid-connect/token/introspect"
)


@retry(
    stop=stop_after_attempt(settings.AUTH_MAX_RETRIES),
    wait=wait_exponential(multiplier=1, min=0.5, max=4),
    retry=retry_if_exception_type((httpx.RequestError, httpx.TimeoutException)),
    reraise=True,
)
async def _introspect_with_retry(client: httpx.AsyncClient, token: str) -> httpx.Response:
    return await client.post(
        INTROSPECT_URL,
        data={"token": token, "token_type_hint": "access_token"},
        auth=(settings.KC_CLIENT_ID, settings.KC_CLIENT_SECRET),
    )


def _extract_bearer(request: Request) -> str:
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid Authorization header")
    token = auth_header.removeprefix("Bearer ").strip()
    if not token:
        raise HTTPException(status_code=401, detail="Empty token")
    return token


def _ttl_for_claims(claims: dict) -> int:
    """TTL do cache: menor entre exp-now e cap configurado."""
    exp = claims.get("exp")
    if not exp:
        return settings.AUTH_CACHE_TTL_SECONDS
    remaining = int(exp - time.time())
    return max(0, min(remaining, settings.AUTH_CACHE_TTL_SECONDS))


async def validate_token(request: Request) -> dict[str, str]:
    """
    Valida o token do header Authorization e retorna dict de headers X-Auth-*.
    Lança HTTPException 401 (token inválido) ou 502 (Keycloak indisponível).
    """
    token = _extract_bearer(request)

    # ── 1. Cache Redis ─────────────────────────────────────────────────────
    try:
        cached = await get_cached_claims(token)
        if cached:
            logger.debug("Token served from cache")
            return claims_to_headers(cached)
    except Exception:  # noqa: BLE001
        # Falha de cache nunca deve quebrar o fluxo de auth
        logger.debug("Cache lookup falhou; seguindo sem cache")

    # ── 2. Verificação JWT local (rápido, sem rede) ────────────────────────
    jwt_payload = await verify_jwt_locally(token)
    if jwt_payload:
        logger.debug("Token verified locally as JWT")
        await cache_claims(token, jwt_payload, _ttl_for_claims(jwt_payload))
        return claims_to_headers(jwt_payload)

    # ── 3. Fallback: introspecção no Keycloak ──────────────────────────────
    logger.debug("Falling back to Keycloak introspection")
    client = get_http_client()
    try:
        resp = await _introspect_with_retry(client, token)
    except (httpx.RequestError, httpx.TimeoutException) as exc:
        logger.error("Keycloak unreachable after retries: %s", exc)
        raise HTTPException(status_code=502, detail="Auth service unreachable") from exc
    except RetryError as exc:
        logger.error("Keycloak introspect retries exhausted: %s", exc)
        raise HTTPException(status_code=502, detail="Auth service unreachable") from exc

    if resp.status_code != 200:
        logger.error("Keycloak introspect returned %s: %s", resp.status_code, resp.text[:200])
        raise HTTPException(status_code=502, detail="Auth service error")

    try:
        data = resp.json()
    except ValueError as exc:
        logger.error("Keycloak retornou resposta não-JSON: %s", exc)
        raise HTTPException(status_code=502, detail="Auth service malformed response") from exc

    if not data.get("active"):
        raise HTTPException(status_code=401, detail="Token inactive or expired")

    await cache_claims(token, data, _ttl_for_claims(data))
    return claims_to_headers(data)
