"""
Keycloak Admin + password-grant client.

Two responsibilities:

  1. **Service-account token cache** — obtains and caches an admin token
     (client_credentials grant) for the `campaigns-backend` confidential
     client. The service account is pre-granted `realm-management:manage-users`
     in the realm JSON so it can create users and trigger execute-actions
     emails.

  2. **User CRUD + password grant** — thin wrappers around the Keycloak
     Admin REST API and the OIDC token endpoint. All HTTP I/O goes through
     the shared `httpx.AsyncClient` (lifespan-managed in `app.http_client`).

Endpoints touched (relative to `${KC_INTERNAL_URL}/realms/${KC_REALM}`):

  POST   /protocol/openid-connect/token                (client_credentials, password)
  POST   /admin/realms/{realm}/users                   (create)
  GET    /admin/realms/{realm}/users?email=...         (lookup by email)
  GET    /admin/realms/{realm}/users?username=...      (lookup by username)
  PUT    /admin/realms/{realm}/users/{id}              (update — set enabled=true after verify)
  PUT    /admin/realms/{realm}/users/{id}/execute-actions-email
"""

from __future__ import annotations

import asyncio
import logging
import time
from typing import Any, Literal

import httpx

from app.config import settings
from app.http_client import get_http_client

logger = logging.getLogger(__name__)

# ── Public exception hierarchy (caught by router) ─────────────────────────────

class KeycloakError(Exception):
    """Base error from the Keycloak client."""

    status: int = 502
    code: str = "keycloak_error"

    def __init__(self, message: str, *, status: int | None = None, code: str | None = None) -> None:
        super().__init__(message)
        if status is not None:
            self.status = status
        if code is not None:
            self.code = code


class EmailInUse(KeycloakError):
    status = 409
    code = "email_in_use"


class InvalidCredentials(KeycloakError):
    status = 401
    code = "invalid_credentials"


class UserNotFound(KeycloakError):
    status = 404
    code = "user_not_found"


# ── Service-account token cache (single-flight) ───────────────────────────────

_TOKEN_REFRESH_SKEW_SECONDS = 30  # refresh 30s before exp
_token_cache: dict[str, Any] = {
    "token": None,
    "expires_at": 0.0,
    "lock": asyncio.Lock(),
}


async def _get_admin_token(force_refresh: bool = False) -> str:
    """Returns a valid service-account access token for the Admin API."""
    now = time.monotonic()
    cached_token = _token_cache["token"]
    cached_exp = _token_cache["expires_at"]
    if not force_refresh and cached_token and now < cached_exp - _TOKEN_REFRESH_SKEW_SECONDS:
        return cached_token

    lock: asyncio.Lock = _token_cache["lock"]
    async with lock:
        now = time.monotonic()
        cached_token = _token_cache["token"]
        cached_exp = _token_cache["expires_at"]
        if not force_refresh and cached_token and now < cached_exp - _TOKEN_REFRESH_SKEW_SECONDS:
            return cached_token

        url = (
            f"{settings.KC_INTERNAL_URL}/realms/{settings.KC_REALM}"
            "/protocol/openid-connect/token"
        )
        client = get_http_client()
        try:
            resp = await client.post(
                url,
                data={
                    "grant_type": "client_credentials",
                    "client_id": settings.KC_CLIENT_ID,
                    "client_secret": settings.KC_CLIENT_SECRET,
                },
                headers={"Content-Type": "application/x-www-form-urlencoded"},
            )
        except (httpx.RequestError, httpx.TimeoutException) as exc:
            logger.warning("Keycloak token endpoint unreachable: %s", exc)
            raise KeycloakError("kc_unavailable", code="keycloak_unavailable") from exc

        if resp.status_code != 200:
            logger.error(
                "client_credentials grant failed: %s %s", resp.status_code, resp.text[:200]
            )
            raise KeycloakError("admin_token_failed", status=502, code="admin_token_failed")

        body = resp.json()
        token = body["access_token"]
        expires_in = int(body.get("expires_in", 60))
        _token_cache["token"] = token
        _token_cache["expires_at"] = now + expires_in
        return token


def _admin_base() -> str:
    return f"{settings.KC_INTERNAL_URL}/admin/realms/{settings.KC_REALM}"


async def _admin_request(
    method: Literal["GET", "POST", "PUT", "DELETE"],
    path: str,
    *,
    json: dict | None = None,
    params: dict | None = None,
) -> httpx.Response:
    token = await _get_admin_token()
    client = get_http_client()
    url = f"{_admin_base()}{path}"
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/json",
    }
    try:
        resp = await client.request(
            method, url, json=json, params=params, headers=headers
        )
    except (httpx.RequestError, httpx.TimeoutException) as exc:
        logger.warning("Keycloak Admin API unreachable: %s", exc)
        raise KeycloakError("kc_unavailable", code="keycloak_unavailable") from exc

    if resp.status_code == 401:
        # Token probably expired between cache and call — refresh once.
        token = await _get_admin_token(force_refresh=True)
        headers["Authorization"] = f"Bearer {token}"
        resp = await client.request(method, url, json=json, params=params, headers=headers)
    return resp


# ── Public API ────────────────────────────────────────────────────────────────


async def create_user(*, email: str, name: str, username: str | None = None) -> str:
    """Create a new user. Returns the user_id (Keycloak `sub`).

    Raises:
        EmailInUse: 409 if the email already exists.
    """
    payload = {
        "username": username or email,
        "email": email,
        "firstName": name,
        "lastName": "",
        "enabled": True,
        "emailVerified": False,
        "requiredActions": ["VERIFY_EMAIL", "UPDATE_PASSWORD"],
    }
    resp = await _admin_request("POST", "/users", json=payload)
    if resp.status_code == 201:
        # 201 returns no body; fetch the id by email.
        user = await get_user_by_email(email)
        if not user:
            raise KeycloakError("user_created_but_lookup_failed", code="user_lookup_failed")
        return user["id"]

    if resp.status_code == 409:
        raise EmailInUse("email_in_use", status=409, code="email_in_use")

    logger.error("create_user failed: %s %s", resp.status_code, resp.text[:300])
    raise KeycloakError("user_create_failed", status=resp.status_code, code="user_create_failed")


async def get_user_by_email(email: str) -> dict | None:
    resp = await _admin_request("GET", "/users", params={"email": email, "exact": "true"})
    if resp.status_code != 200:
        return None
    users = resp.json()
    return users[0] if users else None


async def get_user_by_username(username: str) -> dict | None:
    resp = await _admin_request("GET", "/users", params={"username": username, "exact": "true"})
    if resp.status_code != 200:
        return None
    users = resp.json()
    return users[0] if users else None


async def execute_actions_email(
    user_id: str,
    actions: list[str],
    *,
    lifespan: int = 3600,
) -> None:
    """Trigger Keycloak to send an email with magic links that perform the
    given required actions (e.g. `VERIFY_EMAIL`, `UPDATE_PASSWORD`).

    `lifespan` is the link validity in seconds (default 1h).
    """
    params = {"lifespan": str(lifespan)}
    resp = await _admin_request(
        "PUT",
        f"/users/{user_id}/execute-actions-email",
        json=actions,
        params=params,
    )
    if resp.status_code not in (204, 200):
        logger.error(
            "execute_actions_email failed: %s %s", resp.status_code, resp.text[:200]
        )
        raise KeycloakError(
            "execute_actions_failed", status=resp.status_code, code="execute_actions_failed"
        )


# ── Password grant (Direct Access Grant) ─────────────────────────────────────
# NOTE: This is considered legacy by OAuth 2.1. We use it only because the
# product currently wants an in-app email+password form. Migration plan to
# Authorization Code + PKCE is tracked separately.


class TokenResponse(dict):
    """Thin wrapper so callers can do `tok["access_token"]` or `tok.access_token`."""

    def __getattr__(self, key: str) -> Any:
        try:
            return self[key]
        except KeyError as exc:
            raise AttributeError(key) from exc


async def exchange_password(*, username: str, password: str) -> TokenResponse:
    """Trade username+password for an access/refresh/id token bundle.

    Raises:
        InvalidCredentials: 401 if Keycloak rejects the credentials.
        KeycloakError: 502/503 on upstream issues.
    """
    url = (
        f"{settings.KC_INTERNAL_URL}/realms/{settings.KC_REALM}"
        "/protocol/openid-connect/token"
    )
    client = get_http_client()
    try:
        resp = await client.post(
            url,
            data={
                "grant_type": "password",
                "client_id": settings.KC_CLIENT_ID,
                "client_secret": settings.KC_CLIENT_SECRET,
                "username": username,
                "password": password,
                "scope": "openid profile email",
            },
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )
    except (httpx.RequestError, httpx.TimeoutException) as exc:
        logger.warning("Keycloak token endpoint unreachable: %s", exc)
        raise KeycloakError("kc_unavailable", code="keycloak_unavailable") from exc

    if resp.status_code == 200:
        return TokenResponse(resp.json())

    if resp.status_code == 401:
        body = resp.json() if resp.headers.get("content-type", "").startswith("application/json") else {}
        if body.get("error") in ("invalid_grant", "invalid_user_credentials"):
            raise InvalidCredentials("invalid_credentials", status=401, code="invalid_credentials")
        # Some Keycloak configurations return 400 with invalid_grant.
        if body.get("error") == "invalid_grant":
            raise InvalidCredentials("invalid_credentials", status=401, code="invalid_credentials")
        raise KeycloakError("auth_failed", status=401, code="auth_failed")

    if resp.status_code == 429:
        raise KeycloakError("rate_limited", status=429, code="rate_limited")

    logger.error(
        "exchange_password failed: %s %s", resp.status_code, resp.text[:200]
    )
    raise KeycloakError("token_exchange_failed", status=resp.status_code, code="token_exchange_failed")
