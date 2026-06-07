"""
Webhook handlers com verificação de assinatura obrigatória.

Endpoints:
  POST /webhooks/meta/whatsapp      — Meta WhatsApp Cloud API
  POST /webhooks/meta/verify        — Meta verification challenge (GET também)
  POST /webhooks/telegram           — Telegram Bot API
  POST /webhooks/wa-unofficial       — WA Unofficial API

Cada endpoint valida a assinatura ANTES de processar.
"""

from __future__ import annotations

import hashlib
import hmac
import logging
from typing import Optional

from fastapi import APIRouter, Header, HTTPException, Request

from app.config import settings

router = APIRouter(prefix="/webhooks", tags=["webhooks"])
logger = logging.getLogger(__name__)


# =============================================================================
# Helpers
# =============================================================================


def _read_secret(name: str) -> str:
    """Lê secret de META_*, TELEGRAM_*, etc."""
    from app.config import _read_secret as _helper

    return _helper(name, "")


def _verify_meta_signature(body: bytes, signature_header: Optional[str]) -> bool:
    """
    Verifica X-Hub-Signature-256 (Meta/WhatsApp).
    Formato: sha256=<hex_digest>
    """
    if not signature_header or not signature_header.startswith("sha256="):
        return False
    expected = (
        "sha256="
        + hmac.new(
            settings.META_APP_SECRET.encode(),
            body,
            hashlib.sha256,
        ).hexdigest()
    )
    return hmac.compare_digest(expected, signature_header)


def _verify_telegram_secret(secret_token: Optional[str]) -> bool:
    """Verifica X-Telegram-Bot-Api-Secret-Token."""
    if not secret_token or not settings.TELEGRAM_WEBHOOK_SECRET:
        return False
    return hmac.compare_digest(secret_token, settings.TELEGRAM_WEBHOOK_SECRET)


def _verify_wa_unofficial_token(auth_header: Optional[str]) -> bool:
    """Verifica Authorization: Bearer <token>."""
    if not auth_header or not auth_header.startswith("Bearer "):
        return False
    token = auth_header.removeprefix("Bearer ").strip()
    if not settings.WA_UNOFFICIAL_API_TOKEN:
        return False
    return hmac.compare_digest(token, settings.WA_UNOFFICIAL_API_TOKEN)


async def _read_body(request: Request) -> bytes:
    return await request.body()


# =============================================================================
# Meta / WhatsApp
# =============================================================================


@router.get("/meta/verify")
async def meta_verify(request: Request):
    """Meta webhook verification challenge."""
    params = request.query_params
    hub_mode = params.get("hub.mode", "")
    hub_verify_token = params.get("hub.verify_token", "")
    hub_challenge = params.get("hub.challenge", "")
    if hub_mode != "subscribe":
        raise HTTPException(status_code=400, detail="Invalid hub.mode")
    if not settings.META_VERIFY_TOKEN or not hmac.compare_digest(
        hub_verify_token, settings.META_VERIFY_TOKEN
    ):
        logger.warning("Meta verify: token inválido")
        raise HTTPException(status_code=403, detail="Invalid verify token")
    return int(hub_challenge) if hub_challenge.isdigit() else hub_challenge


@router.post("/meta/whatsapp")
async def meta_whatsapp(
    request: Request,
    x_hub_signature_256: Optional[str] = Header(default=None),
):
    body = await _read_body(request)
    if not _verify_meta_signature(body, x_hub_signature_256):
        logger.warning(
            "Meta webhook: assinatura inválida (signature=%s, body_len=%d)",
            x_hub_signature_256,
            len(body),
        )
        raise HTTPException(status_code=401, detail="Invalid signature")

    # ── TODO: enfileirar processamento via Celery ─────────────────────────
    # Ex: process_meta_message.delay(body.decode())
    logger.info("Meta webhook recebido e validado")
    return {"status": "ok"}


# =============================================================================
# Telegram
# =============================================================================


@router.post("/telegram")
async def telegram_webhook(
    request: Request,
    x_telegram_bot_api_secret_token: Optional[str] = Header(default=None),
):
    if not _verify_telegram_secret(x_telegram_bot_api_secret_token):
        logger.warning("Telegram webhook: secret token inválido")
        raise HTTPException(status_code=401, detail="Invalid secret token")

    body = await _read_body(request)
    # ── TODO: enfileirar ──────────────────────────────────────────────────
    logger.info("Telegram webhook recebido e validado (body_len=%d)", len(body))
    return {"status": "ok"}


# =============================================================================
# WA Unofficial
# =============================================================================


@router.post("/wa-unofficial")
async def wa_unofficial_webhook(
    request: Request,
    authorization: Optional[str] = Header(default=None),
):
    if not _verify_wa_unofficial_token(authorization):
        logger.warning("WA Unofficial webhook: token inválido")
        raise HTTPException(status_code=401, detail="Invalid token")

    body = await _read_body(request)
    # ── TODO: enfileirar ──────────────────────────────────────────────────
    logger.info("WA Unofficial webhook recebido e validado (body_len=%d)", len(body))
    return {"status": "ok"}
