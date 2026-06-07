"""
Testes dos endpoints de credenciais (`/auth/login`, `/auth/register`,
`/auth/forgot-password`).

As chamadas para o Keycloak são mockadas via `pytest-httpx` (httpx_mock).
"""

from __future__ import annotations

import logging

import pytest

# URL base que o `app.keycloak_admin` usa internamente
KC_BASE = "http://keycloak:8080/realms/campaigns"
KC_ADMIN = "http://keycloak:8080/admin/realms/campaigns"


# ── POST /auth/login ─────────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_login_success(client, httpx_mock):
    """Password grant OK → 200."""
    httpx_mock.add_response(
        method="POST",
        url=f"{KC_BASE}/protocol/openid-connect/token",
        status_code=200,
        json={
            "access_token": "at",
            "refresh_token": "rt",
            "id_token": "it",
            "expires_in": 300,
            "token_type": "Bearer",
        },
    )

    resp = await client.post(
        "/auth/login",
        json={"email": "alice@example.com", "password": "super-secret-1234"},
    )

    assert resp.status_code == 200
    body = resp.json()
    assert body["ok"] is True
    assert body["expires_in"] == 300
    assert body["access_token"] == "at"
    assert body["refresh_token"] == "rt"
    assert body["id_token"] == "it"
    assert body["token_type"] == "Bearer"


@pytest.mark.asyncio
async def test_login_invalid_credentials(client, httpx_mock):
    """Password grant 401 invalid_grant → 401 com code=invalid_credentials."""
    httpx_mock.add_response(
        method="POST",
        url=f"{KC_BASE}/protocol/openid-connect/token",
        status_code=401,
        json={"error": "invalid_grant", "error_description": "Invalid user credentials"},
    )

    resp = await client.post(
        "/auth/login",
        json={"email": "alice@example.com", "password": "wrong"},
    )

    assert resp.status_code == 401
    assert resp.json()["detail"]["code"] == "invalid_credentials"


@pytest.mark.asyncio
async def test_login_keycloak_unavailable(client, httpx_mock):
    """Token endpoint inalcançável → 503."""
    import httpx

    httpx_mock.add_exception(
        httpx.ConnectError("connection refused"),
        method="POST",
        url=f"{KC_BASE}/protocol/openid-connect/token",
    )

    resp = await client.post(
        "/auth/login",
        json={"email": "alice@example.com", "password": "any"},
    )

    assert resp.status_code == 503
    assert resp.json()["detail"]["code"] == "auth_unavailable"


@pytest.mark.asyncio
async def test_login_keycloak_rate_limited(client, httpx_mock):
    """Keycloak retorna 429 → 429 (auth rate-limited)."""
    httpx_mock.add_response(
        method="POST",
        url=f"{KC_BASE}/protocol/openid-connect/token",
        status_code=429,
        json={"error": "too_many_requests"},
    )

    resp = await client.post(
        "/auth/login",
        json={"email": "alice@example.com", "password": "any"},
    )

    assert resp.status_code == 429


@pytest.mark.asyncio
async def test_login_validation_error_short_password(client):
    """Pydantic rejeita senha vazia."""
    resp = await client.post(
        "/auth/login",
        json={"email": "alice@example.com", "password": ""},
    )
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_login_does_not_log_password(client, httpx_mock, caplog):
    """A senha NUNCA deve aparecer nos logs."""
    httpx_mock.add_response(
        method="POST",
        url=f"{KC_BASE}/protocol/openid-connect/token",
        status_code=200,
        json={
            "access_token": "at",
            "refresh_token": "rt",
            "id_token": "it",
            "expires_in": 300,
            "token_type": "Bearer",
        },
    )

    secret = "P4ssw0rd-t0t4lly-s3cret-789"
    with caplog.at_level(logging.DEBUG):
        resp = await client.post(
            "/auth/login",
            json={"email": "alice@example.com", "password": secret},
        )

    assert resp.status_code == 200
    assert secret not in caplog.text
    for record in caplog.records:
        assert secret not in record.getMessage()


# ── POST /auth/register ─────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_register_success(client, httpx_mock):
    """Cria usuário e dispara e-mail de verify+update → 201."""
    # 1) client_credentials (admin token)
    httpx_mock.add_response(
        method="POST",
        url=f"{KC_BASE}/protocol/openid-connect/token",
        status_code=200,
        json={"access_token": "admin-at", "expires_in": 60, "token_type": "Bearer"},
    )
    # 2) create user → 201
    httpx_mock.add_response(
        method="POST",
        url=f"{KC_ADMIN}/users",
        status_code=201,
    )
    # 3) get_user_by_email (lookup) — uses query string
    httpx_mock.add_response(
        method="GET",
        url=f"{KC_ADMIN}/users?email=bob%40example.com&exact=true",
        status_code=200,
        json=[{"id": "user-uuid-1", "email": "bob@example.com", "enabled": True}],
    )
    # 4) execute-actions-email → 204 (com lifespan=3600)
    httpx_mock.add_response(
        method="PUT",
        url=f"{KC_ADMIN}/users/user-uuid-1/execute-actions-email?lifespan=3600",
        status_code=204,
    )

    resp = await client.post(
        "/auth/register",
        json={"email": "bob@example.com", "name": "Bob"},
    )

    assert resp.status_code == 201
    body = resp.json()
    assert body["ok"] is True
    assert body["user_id"] == "user-uuid-1"


@pytest.mark.asyncio
async def test_register_email_in_use(client, httpx_mock):
    """Keycloak 409 → 409 email_in_use."""
    httpx_mock.add_response(
        method="POST",
        url=f"{KC_BASE}/protocol/openid-connect/token",
        status_code=200,
        json={"access_token": "admin-at", "expires_in": 60, "token_type": "Bearer"},
    )
    httpx_mock.add_response(
        method="POST",
        url=f"{KC_ADMIN}/users",
        status_code=409,
        json={"error": "User exists with same email"},
    )

    resp = await client.post(
        "/auth/register",
        json={"email": "dup@example.com", "name": "Dup"},
    )

    assert resp.status_code == 409
    assert resp.json()["detail"]["code"] == "email_in_use"


@pytest.mark.asyncio
async def test_register_does_not_log_email_in_passwords(client, httpx_mock, caplog):
    """Register NÃO aceita password — apenas email+name. Senha não vaza nos logs."""
    httpx_mock.add_response(
        method="POST",
        url=f"{KC_BASE}/protocol/openid-connect/token",
        status_code=200,
        json={"access_token": "admin-at", "expires_in": 60, "token_type": "Bearer"},
    )
    httpx_mock.add_response(
        method="POST",
        url=f"{KC_ADMIN}/users",
        status_code=201,
    )
    httpx_mock.add_response(
        method="GET",
        url=f"{KC_ADMIN}/users?email=x%40y.com&exact=true",
        status_code=200,
        json=[{"id": "u-2", "email": "x@y.com", "enabled": True}],
    )
    httpx_mock.add_response(
        method="PUT",
        url=f"{KC_ADMIN}/users/u-2/execute-actions-email?lifespan=3600",
        status_code=204,
    )

    secret = "P4ssw0rd-leaked-via-extra-field-9999"
    with caplog.at_level(logging.DEBUG):
        resp = await client.post(
            "/auth/register",
            json={"email": "x@y.com", "name": "X", "password": secret},
        )

    # Pydantic ignora o campo extra silenciosamente (por padrão). O importante é
    # que mesmo assim o segredo não vaze nos logs.
    assert resp.status_code == 201
    assert secret not in caplog.text
    for record in caplog.records:
        assert secret not in record.getMessage()


# ── POST /auth/forgot-password ───────────────────────────────────────────────


@pytest.mark.asyncio
async def test_forgot_password_existing_user(client, httpx_mock):
    """Usuário existe → 204 + e-mail disparado."""
    httpx_mock.add_response(
        method="POST",
        url=f"{KC_BASE}/protocol/openid-connect/token",
        status_code=200,
        json={"access_token": "admin-at", "expires_in": 60, "token_type": "Bearer"},
    )
    httpx_mock.add_response(
        method="GET",
        url=f"{KC_ADMIN}/users?email=findme%40example.com&exact=true",
        status_code=200,
        json=[{"id": "u-3", "email": "findme@example.com", "enabled": True}],
    )
    httpx_mock.add_response(
        method="PUT",
        url=f"{KC_ADMIN}/users/u-3/execute-actions-email?lifespan=1800",
        status_code=204,
    )

    resp = await client.post(
        "/auth/forgot-password", json={"email": "findme@example.com"}
    )

    assert resp.status_code == 204


@pytest.mark.asyncio
async def test_forgot_password_unknown_user_still_204(client, httpx_mock):
    """Usuário não existe → 204 (NÃO revela enumeração)."""
    httpx_mock.add_response(
        method="POST",
        url=f"{KC_BASE}/protocol/openid-connect/token",
        status_code=200,
        json={"access_token": "admin-at", "expires_in": 60, "token_type": "Bearer"},
    )
    httpx_mock.add_response(
        method="GET",
        url=f"{KC_ADMIN}/users?email=ghost%40example.com&exact=true",
        status_code=200,
        json=[],  # nenhum usuário com esse email
    )

    resp = await client.post(
        "/auth/forgot-password", json={"email": "ghost@example.com"}
    )

    assert resp.status_code == 204


@pytest.mark.asyncio
async def test_forgot_password_keycloak_down_still_204(client, httpx_mock):
    """Keycloak fora do ar → ainda 204 (não vaza status)."""
    import httpx

    httpx_mock.add_exception(
        httpx.ConnectError("boom"),
        method="POST",
        url=f"{KC_BASE}/protocol/openid-connect/token",
    )

    resp = await client.post(
        "/auth/forgot-password", json={"email": "any@example.com"}
    )

    assert resp.status_code == 204
