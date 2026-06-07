"""
Credential flows: email+password login, registration, forgot-password.

These endpoints proxy Keycloak from the browser. The browser never sees
Keycloak's access/refresh/id tokens — it only receives the encrypted
session cookie set by the Next.js route handler that called us.

Endpoints:
  POST /auth/login             → 200 {ok:true} | 401 | 429 | 503
  POST /auth/register          → 201 {ok:true} | 409 | 502
  POST /auth/forgot-password   → 204 (always)

Security:
  - Passwords are NEVER logged (see tests/test_credentials.py).
  - Forgot-password never reveals whether the email exists.
  - All Keycloak calls go through the service-account token cached in
    `app.keycloak_admin` (single-flight, 30s skew refresh).
"""

from __future__ import annotations

import logging

from fastapi import APIRouter, HTTPException, Response, status
from pydantic import BaseModel, EmailStr, Field

from app.keycloak_admin import (
    EmailInUse,
    InvalidCredentials,
    KeycloakError,
    create_user,
    execute_actions_email,
    exchange_password,
    get_user_by_email,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["auth"])


# ── Schemas ───────────────────────────────────────────────────────────────────


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=256)


class LoginResponse(BaseModel):
    ok: bool = True
    expires_in: int
    # Tokens are returned to the Next.js caller (server-to-server) so it
    # can build the jose-encrypted session cookie. The browser never sees
    # these raw tokens — only the encrypted cookie.
    access_token: str
    refresh_token: str | None = None
    id_token: str | None = None
    token_type: str = "Bearer"


class RegisterRequest(BaseModel):
    email: EmailStr
    name: str = Field(..., min_length=1, max_length=80)


class RegisterResponse(BaseModel):
    ok: bool = True
    user_id: str


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


# ── Helpers ───────────────────────────────────────────────────────────────────


def _kc_error_response(exc: KeycloakError) -> HTTPException:
    return HTTPException(status_code=exc.status, detail={"code": exc.code, "message": str(exc)})


# ── POST /auth/login ──────────────────────────────────────────────────────────


@router.post("/login", response_model=LoginResponse)
async def login(payload: LoginRequest) -> LoginResponse:
    """Email+password login via Direct Access Grant on campaigns-backend.

    Returns 200 with `expires_in`; the session cookie is set by the caller.
    """
    try:
        token = await exchange_password(
            username=payload.email, password=payload.password
        )
    except InvalidCredentials as exc:
        # Generic message; never leak whether the email exists.
        raise HTTPException(
            status_code=401, detail={"code": "invalid_credentials", "message": "invalid_credentials"}
        ) from exc
    except KeycloakError as exc:
        if exc.code == "rate_limited":
            raise HTTPException(
                status_code=429, detail={"code": "rate_limited", "message": "rate_limited"}
            ) from exc
        if exc.code == "keycloak_unavailable":
            raise HTTPException(
                status_code=503,
                detail={"code": "auth_unavailable", "message": "auth_unavailable"},
            ) from exc
        raise _kc_error_response(exc) from exc

    return LoginResponse(
        ok=True,
        expires_in=int(token.get("expires_in", 300)),
        access_token=token["access_token"],
        refresh_token=token.get("refresh_token"),
        id_token=token.get("id_token"),
        token_type=token.get("token_type", "Bearer"),
    )


# ── POST /auth/register ───────────────────────────────────────────────────────


@router.post(
    "/register", response_model=RegisterResponse, status_code=status.HTTP_201_CREATED
)
async def register(payload: RegisterRequest) -> RegisterResponse:
    """Create user in Keycloak and send a `VERIFY_EMAIL`+`UPDATE_PASSWORD` email.

    Returns 201 on success; 409 if the email is already taken.
    """
    try:
        user_id = await create_user(email=payload.email, name=payload.name)
        await execute_actions_email(
            user_id,
            ["VERIFY_EMAIL", "UPDATE_PASSWORD"],
            lifespan=3600,
        )
    except EmailInUse as exc:
        raise HTTPException(
            status_code=409, detail={"code": "email_in_use", "message": "email_in_use"}
        ) from exc
    except KeycloakError as exc:
        if exc.code == "keycloak_unavailable":
            raise HTTPException(
                status_code=503,
                detail={"code": "auth_unavailable", "message": "auth_unavailable"},
            ) from exc
        raise _kc_error_response(exc) from exc

    return RegisterResponse(ok=True, user_id=user_id)


# ── POST /auth/forgot-password ────────────────────────────────────────────────


@router.post("/forgot-password", status_code=status.HTTP_204_NO_CONTENT, response_class=Response)
async def forgot_password(payload: ForgotPasswordRequest) -> Response:
    """Trigger Keycloak's `UPDATE_PASSWORD` email.

    Always returns 204 — the existence (or not) of the email is never
    revealed to the caller. Failures are logged server-side.
    """
    try:
        user = await get_user_by_email(payload.email)
        if user and user.get("id"):
            await execute_actions_email(
                user["id"], ["UPDATE_PASSWORD"], lifespan=1800
            )
    except KeycloakError as exc:
        # Log but do not surface — caller must not learn anything.
        logger.warning("forgot_password: Keycloak error suppressed: %s", exc.code)
    except Exception as exc:  # noqa: BLE001
        logger.warning("forgot_password: unexpected error suppressed: %s", exc)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
