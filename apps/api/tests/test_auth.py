"""
Testes do endpoint /auth/validate (ForwardAuth do Traefik).
"""

from __future__ import annotations

import time
from unittest.mock import AsyncMock, patch

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa

from app.config import settings

# ── Fixtures ────────────────────────────────────────────────────────────────


@pytest.fixture(scope="module")
def rsa_keys():
    """Gera par RSA para assinar/verificar JWTs em testes."""
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    return {
        "private": private_key,
        "public": private_key.public_key(),
        "kid": "test-kid-1",
    }


def _make_jwt(claims: dict, private_key, kid: str = "test-kid-1", alg: str = "RS256") -> str:
    return jwt.encode(
        claims,
        private_key,
        algorithm=alg,
        headers={"kid": kid, "typ": "JWT"},
    )


# ── Tests: header parsing ───────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_validate_missing_header(client):
    """Sem Authorization → 401."""
    resp = await client.post("/auth/validate", headers={})
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_validate_malformed_header(client):
    """Header sem 'Bearer' → 401."""
    resp = await client.post("/auth/validate", headers={"Authorization": "Basic abc"})
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_validate_empty_bearer(client):
    """Bearer sem token → 401."""
    resp = await client.post("/auth/validate", headers={"Authorization": "Bearer "})
    assert resp.status_code == 401


# ── Tests: introspecção (mock) ──────────────────────────────────────────────


@pytest.mark.asyncio
async def test_validate_introspection_success(client):
    """Introspecção retorna active=true → 200 com headers X-Auth-*."""
    from httpx import Response

    from app import auth as auth_module

    async def fake_introspect(client, token):
        return Response(
            status_code=200,
            json={
                "active": True,
                "sub": "user-123",
                "username": "alice",
                "email": "alice@example.com",
                "client_id": "campaigns-backend",
                "realm_access": {"roles": ["admin", "user"]},
            },
        )

    with patch.object(auth_module, "_introspect_with_retry", side_effect=fake_introspect):
        resp = await client.post(
            "/auth/validate",
            headers={"Authorization": "Bearer fake-opaque-token"},
        )
        assert resp.status_code == 200
        assert resp.headers["X-Auth-User"] == "alice"
        assert "admin" in resp.headers["X-Auth-Roles"]
        assert resp.headers["X-Auth-Sub"] == "user-123"


@pytest.mark.asyncio
async def test_validate_introspection_inactive(client):
    """Introspecção retorna active=false → 401."""
    from httpx import Response

    from app import auth as auth_module

    async def fake_introspect(client, token):
        return Response(status_code=200, json={"active": False})

    with patch.object(auth_module, "_introspect_with_retry", side_effect=fake_introspect):
        resp = await client.post(
            "/auth/validate",
            headers={"Authorization": "Bearer expired-token"},
        )
        assert resp.status_code == 401


@pytest.mark.asyncio
async def test_validate_keycloak_unreachable(client):
    """Keycloak indisponível → 502 (após retries)."""
    import httpx

    with patch("app.auth._introspect_with_retry", new=AsyncMock()) as mock_introspect:
        # tenacity 9.x: side_effect sobe a exceção original
        mock_introspect.side_effect = httpx.ConnectError("Connection refused")

        resp = await client.post(
            "/auth/validate",
            headers={"Authorization": "Bearer some-token"},
        )
        assert resp.status_code == 502


@pytest.mark.asyncio
async def test_validate_keycloak_malformed_response(client):
    """Keycloak retorna HTML/texto → 502."""
    from httpx import Response

    from app import auth as auth_module

    async def fake_introspect(client, token):
        resp = Response(status_code=200, content=b"<html>not json</html>")
        # Substituir .json() para levantar ValueError
        resp.json = lambda: (_ for _ in ()).throw(ValueError("not json"))
        return resp

    with patch.object(auth_module, "_introspect_with_retry", side_effect=fake_introspect):
        resp = await client.post(
            "/auth/validate",
            headers={"Authorization": "Bearer some-token"},
        )
        assert resp.status_code == 502


# ── Tests: JWT local verification ──────────────────────────────────────────


@pytest.mark.asyncio
async def test_jwt_local_verify_success(client, rsa_keys):
    """JWT assinado com chave esperada → verify_jwt_locally retorna payload."""
    from unittest.mock import MagicMock, patch

    from app import jwt_utils
    from app.jwt_utils import verify_jwt_locally

    now = int(time.time())
    claims = {
        "sub": "user-jwt-1",
        "preferred_username": "bob",
        "email": "bob@example.com",
        "iss": settings.OIDC_ISSUER_URL,
        "aud": settings.KC_EXPECTED_AUDIENCE,
        "iat": now,
        "exp": now + 60,
        "realm_access": {"roles": ["user"]},
    }
    token = _make_jwt(claims, rsa_keys["private"])

    # Mock do PyJWKClient e setar _jwks_client diretamente (pula discovery)
    mock_instance = MagicMock()
    mock_key = MagicMock()
    mock_key.key = rsa_keys["public"]
    mock_instance.get_signing_key_from_jwt.return_value = mock_key

    with patch("app.jwt_utils.PyJWKClient", return_value=mock_instance):
        jwt_utils._jwks_client = mock_instance
        jwt_utils._last_refresh = time.time()
        payload = await verify_jwt_locally(token)

    assert payload is not None
    assert payload["sub"] == "user-jwt-1"
    assert payload["preferred_username"] == "bob"


@pytest.mark.asyncio
async def test_jwt_local_verify_expired(client, rsa_keys):
    """JWT expirado → retorna None."""
    from unittest.mock import MagicMock, patch

    from app import jwt_utils
    from app.jwt_utils import verify_jwt_locally

    now = int(time.time())
    claims = {
        "sub": "user-1",
        "iss": settings.OIDC_ISSUER_URL,
        "aud": settings.KC_EXPECTED_AUDIENCE,
        "iat": now - 3600,
        "exp": now - 60,
    }
    token = _make_jwt(claims, rsa_keys["private"])

    mock_instance = MagicMock()
    mock_key = MagicMock()
    mock_key.key = rsa_keys["public"]
    mock_instance.get_signing_key_from_jwt.return_value = mock_key

    with patch("app.jwt_utils.PyJWKClient", return_value=mock_instance):
        jwt_utils._jwks_client = mock_instance
        jwt_utils._last_refresh = time.time()
        payload = await verify_jwt_locally(token)

    assert payload is None


@pytest.mark.asyncio
async def test_jwt_local_verify_wrong_audience(client, rsa_keys):
    """JWT com aud incorreto → retorna None."""
    from unittest.mock import MagicMock, patch

    from app import jwt_utils
    from app.jwt_utils import verify_jwt_locally

    now = int(time.time())
    claims = {
        "sub": "user-1",
        "iss": settings.OIDC_ISSUER_URL,
        "aud": "wrong-audience",
        "iat": now,
        "exp": now + 60,
    }
    token = _make_jwt(claims, rsa_keys["private"])

    mock_instance = MagicMock()
    mock_key = MagicMock()
    mock_key.key = rsa_keys["public"]
    mock_instance.get_signing_key_from_jwt.return_value = mock_key

    with patch("app.jwt_utils.PyJWKClient", return_value=mock_instance):
        jwt_utils._jwks_client = mock_instance
        jwt_utils._last_refresh = time.time()
        payload = await verify_jwt_locally(token)

    assert payload is None


def test_is_jwt_detection():
    from app.jwt_utils import is_jwt

    assert is_jwt("a.b.c") is True
    assert is_jwt("a.b") is False
    assert is_jwt("opaque-token") is False
    assert is_jwt("") is False
