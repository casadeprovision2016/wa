"""
Testes dos webhooks (Meta, Telegram, WA Unofficial).
"""

from __future__ import annotations

import hashlib
import hmac
import json

import pytest

from app.config import settings

# ── Meta / WhatsApp ────────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_meta_verify_get_success(client):
    """GET /webhooks/meta/verify com token correto → retorna challenge."""
    resp = await client.get(
        "/webhooks/meta/verify",
        params={
            "hub.mode": "subscribe",
            "hub.verify_token": settings.META_VERIFY_TOKEN,
            "hub.challenge": "1234567",
        },
    )
    assert resp.status_code == 200
    assert resp.json() == 1234567


@pytest.mark.asyncio
async def test_meta_verify_get_invalid_token(client):
    """GET /webhooks/meta/verify com token errado → 403."""
    resp = await client.get(
        "/webhooks/meta/verify",
        params={
            "hub.mode": "subscribe",
            "hub.verify_token": "wrong",
            "hub.challenge": "1234567",
        },
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_meta_whatsapp_valid_signature(client):
    """POST com assinatura válida → 200."""
    body = json.dumps({"entry": []}).encode()
    signature = (
        "sha256="
        + hmac.new(
            settings.META_APP_SECRET.encode(),
            body,
            hashlib.sha256,
        ).hexdigest()
    )

    resp = await client.post(
        "/webhooks/meta/whatsapp",
        content=body,
        headers={
            "Content-Type": "application/json",
            "X-Hub-Signature-256": signature,
        },
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_meta_whatsapp_invalid_signature(client):
    """POST com assinatura inválida → 401."""
    body = b'{"entry": []}'

    resp = await client.post(
        "/webhooks/meta/whatsapp",
        content=body,
        headers={
            "Content-Type": "application/json",
            "X-Hub-Signature-256": "sha256=deadbeef",
        },
    )
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_meta_whatsapp_missing_signature(client):
    """POST sem header de assinatura → 401."""
    body = b'{"entry": []}'

    resp = await client.post(
        "/webhooks/meta/whatsapp",
        content=body,
        headers={"Content-Type": "application/json"},
    )
    assert resp.status_code == 401


# ── Telegram ───────────────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_telegram_valid_secret(client):
    """POST com secret token válido → 200."""
    body = b'{"update_id": 1}'

    resp = await client.post(
        "/webhooks/telegram",
        content=body,
        headers={
            "Content-Type": "application/json",
            "X-Telegram-Bot-Api-Secret-Token": settings.TELEGRAM_WEBHOOK_SECRET,
        },
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_telegram_invalid_secret(client):
    """POST com secret token errado → 401."""
    body = b'{"update_id": 1}'

    resp = await client.post(
        "/webhooks/telegram",
        content=body,
        headers={
            "Content-Type": "application/json",
            "X-Telegram-Bot-Api-Secret-Token": "wrong",
        },
    )
    assert resp.status_code == 401


# ── WA Unofficial ──────────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_wa_unofficial_valid_token(client):
    """POST com Bearer válido → 200."""
    body = b'{"event": "message"}'

    resp = await client.post(
        "/webhooks/wa-unofficial",
        content=body,
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {settings.WA_UNOFFICIAL_API_TOKEN}",
        },
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_wa_unofficial_invalid_token(client):
    """POST com token errado → 401."""
    body = b'{"event": "message"}'

    resp = await client.post(
        "/webhooks/wa-unofficial",
        content=body,
        headers={
            "Content-Type": "application/json",
            "Authorization": "Bearer wrong-token",
        },
    )
    assert resp.status_code == 401
