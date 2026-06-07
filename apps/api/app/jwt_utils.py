"""
Gerenciamento de JWKS (JSON Web Key Set) do Keycloak.

JWKS é buscado uma vez e cacheado em memória. Refresh em background
a cada JWKS_REFRESH_SECONDS (default 6h) ou forçado via refresh_jwks().
"""

from __future__ import annotations

import asyncio
import logging
import ssl
import time
from pathlib import Path
from typing import Optional

import httpx
import jwt
from jwt import PyJWKClient

from app.config import settings
from app.http_client import get_http_client

logger = logging.getLogger(__name__)

_jwks_client: Optional[PyJWKClient] = None
_jwks_uri: Optional[str] = None
_last_refresh: float = 0.0
_refresh_lock = asyncio.Lock()


def _build_jwks_ssl_context() -> ssl.SSLContext | bool:
    """
    Monta SSLContext para o PyJWKClient a partir das settings.

    Retorna False para desabilitar verificação, ou um SSLContext customizado.
    """
    if settings.OIDC_INSECURE_SKIP_VERIFY:
        ctx = ssl.create_default_context()
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE
        return ctx
    ca_file = settings.OIDC_SSL_CA_FILE
    if ca_file and Path(ca_file).is_file():
        return ssl.create_default_context(cafile=ca_file)
    return True


async def _fetch_jwks_uri(client: httpx.AsyncClient) -> str:
    """Busca jwks_uri no OIDC discovery."""
    discovery_url = f"{settings.OIDC_ISSUER_URL.rstrip('/')}/.well-known/openid-configuration"
    # O http_client global já está configurado com o verify correto
    # (OIDC_SSL_CA_FILE / OIDC_INSECURE_SKIP_VERIFY) — usar diretamente.
    resp = await client.get(discovery_url, timeout=5.0)
    resp.raise_for_status()
    data = resp.json()
    if "jwks_uri" not in data:
        raise RuntimeError(f"jwks_uri ausente em {discovery_url}")
    return data["jwks_uri"]


async def init_jwks() -> None:
    """Inicializa o client JWKS no startup."""
    await refresh_jwks()


async def refresh_jwks() -> None:
    """Recarrega o JWKS. Usa lock para evitar duplicação em refresh concorrente."""
    global _jwks_client, _jwks_uri, _last_refresh

    async with _refresh_lock:
        client = get_http_client()
        try:
            jwks_uri = await _fetch_jwks_uri(client)
            ssl_ctx = _build_jwks_ssl_context()
            _jwks_client = PyJWKClient(
                jwks_uri,
                cache_keys=True,
                lifespan=3600,
                ssl_context=ssl_ctx if isinstance(ssl_ctx, ssl.SSLContext) else None,
            )
            _jwks_uri = jwks_uri
            _last_refresh = time.time()
            logger.info("JWKS carregado de %s", jwks_uri)
        except Exception as exc:  # noqa: BLE001
            logger.error("Falha ao carregar JWKS: %s", exc)
            # Não limpa _jwks_client — mantém o anterior para resiliência


def is_jwt(token: str) -> bool:
    """Heurística: JWT tem 2 pontos."""
    return token.count(".") == 2


async def verify_jwt_locally(token: str) -> Optional[dict]:
    """
    Tenta verificar o token como JWT localmente.
    Retorna o payload decodificado se válido, ou None em qualquer falha
    (assinatura inválida, exp, iss, aud).
    """
    if _jwks_client is None:
        logger.debug("JWKS não carregado — pulando verificação local")
        return None

    if not is_jwt(token):
        return None

    try:
        signing_key = _jwks_client.get_signing_key_from_jwt(token)
        payload = jwt.decode(
            token,
            signing_key.key,
            algorithms=["RS256", "RS384", "RS512", "ES256", "ES384"],
            audience=settings.KC_EXPECTED_AUDIENCE,
            issuer=settings.OIDC_ISSUER_URL,
            options={
                "verify_signature": True,
                "verify_exp": True,
                "verify_iat": True,
                "verify_aud": True,
                "verify_iss": True,
                "require": ["exp", "sub", "iss"],
            },
        )
        return payload
    except jwt.ExpiredSignatureError:
        logger.debug("Token JWT expirado")
        return None
    except jwt.InvalidAudienceError:
        logger.debug("JWT aud inválido")
        return None
    except jwt.InvalidIssuerError:
        logger.debug("JWT iss inválido")
        return None
    except jwt.InvalidTokenError as exc:
        logger.debug("JWT inválido: %s", exc)
        return None
    except Exception as exc:  # noqa: BLE001
        logger.warning("Erro inesperado na verificação JWT: %s", exc)
        return None


def claims_to_headers(payload: dict) -> dict[str, str]:
    """Converte claims Keycloak em headers X-Auth-*. Lida com introspecção e JWT."""
    username = (
        payload.get("preferred_username") or payload.get("username") or payload.get("sub", "")
    )
    roles = payload.get("realm_access", {}).get("roles", []) if "realm_access" in payload else []
    return {
        "X-Auth-User": str(username),
        "X-Auth-Roles": ",".join(roles),
        "X-Auth-Email": str(payload.get("email", "")),
        "X-Auth-Sub": str(payload.get("sub", "")),
        "X-Auth-Client": str(payload.get("client_id") or payload.get("azp", "")),
    }


def needs_refresh() -> bool:
    """Indica se JWKS precisa de refresh (uso pelo background task)."""
    return (time.time() - _last_refresh) > settings.JWKS_REFRESH_SECONDS


async def jwks_background_refresh() -> None:
    """Loop em background que renova JWKS periodicamente."""
    while True:
        try:
            await asyncio.sleep(settings.JWKS_REFRESH_SECONDS)
            if needs_refresh():
                await refresh_jwks()
        except asyncio.CancelledError:
            break
        except Exception as exc:  # noqa: BLE001
            logger.error("Erro no refresh periódico de JWKS: %s", exc)
