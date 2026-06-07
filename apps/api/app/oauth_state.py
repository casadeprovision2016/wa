"""
Assinatura e verificação do parâmetro `state` em fluxos OAuth 2.0 / OIDC.

O `state` é o mecanismo de defesa contra CSRF em fluxos de redirecionamento
(authorization code flow, login social, etc.). O backend emite um `state`
opaco + assinado quando o frontend inicia o fluxo e verifica a assinatura +
freshness quando o IdP redireciona de volta com o callback.

Formato do token (URL-safe, sem padding):

    <base64url(payload)>.<base64url(hmac_sha256(payload, secret))>

Onde `payload` é JSON com:

    {
      "nonce": "<random 16 bytes hex>",   # anti-replay (one-shot)
      "iat":   <unix_ts>,                  # issued at
      "exp":   <unix_ts>,                  # expires at (iat + TTL)
      "sub":   "<optional subject, ex: user_id or session_id>"
    }

Uso típico:

    from app.oauth_state import issue_state, verify_state, StateError

    # 1) Frontend pede state antes de redirecionar para o IdP
    token = issue_state(subject="user-42")

    # 2) Após o callback do IdP, frontend envia o token para verificação
    try:
        claims = verify_state(token)
    except StateError as exc:
        # token expirado, nonce reutilizado, assinatura inválida, ...
        raise HTTPException(400, str(exc))
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import time
from typing import Any

from app.config import settings

# Limite defensivo: evita aceitar tokens gigantes (ex.: DoS via payload gordo).
# 512 bytes é folgado para {nonce(32), iat, exp, sub(<=64)};拒aca >4 KB.
_MAX_TOKEN_BYTES = 4096

# Separa payload de assinatura. `.` não é base64url-safe sem padding.
_SEPARATOR = "."


class StateError(Exception):
    """Falha ao verificar o `state` (assinatura, expiração, replay, formato)."""


def _b64encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + padding)


def _sign(payload_bytes: bytes) -> str:
    secret = settings.OAUTH_STATE_SECRET.encode("utf-8")
    if not secret:
        # Em produção, abortar cedo: secret vazia tornaria o state forjável.
        raise StateError("OAUTH_STATE_SECRET não configurado")
    mac = hmac.new(secret, payload_bytes, hashlib.sha256).digest()
    return _b64encode(mac)


def issue_state(subject: str | None = None) -> str:
    """
    Gera um `state` opaco + assinado.

    Args:
        subject: identificador opcional (ex.: user_id, session_id) embutido no
                 payload. Útil para correlacionar o callback com a sessão que
                 iniciou o fluxo. Mantido curto — não armazene PII aqui.

    Returns:
        Token URL-safe pronto para incluir como query param `?state=...`.
    """
    if not settings.OAUTH_STATE_SECRET:
        raise StateError("OAUTH_STATE_SECRET não configurado")

    now = int(time.time())
    payload: dict[str, Any] = {
        "nonce": secrets.token_hex(16),
        "iat": now,
        "exp": now + settings.OAUTH_STATE_TTL_SECONDS,
    }
    if subject:
        payload["sub"] = subject

    payload_bytes = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    payload_b64 = _b64encode(payload_bytes)
    signature = _sign(payload_bytes)
    return f"{payload_b64}{_SEPARATOR}{signature}"


def verify_state(token: str) -> dict[str, Any]:
    """
    Verifica a assinatura e a freshness de um `state` emitido por `issue_state`.

    Args:
        token: o valor bruto do query param `state` recebido no callback.

    Returns:
        Dict com os claims do payload (`nonce`, `iat`, `exp`, opcional `sub`).

    Raises:
        StateError: token malformado, assinatura inválida, expirado, ou
                    `OAUTH_STATE_SECRET` ausente.
    """
    if not isinstance(token, str) or not token:
        raise StateError("state vazio")
    if len(token) > _MAX_TOKEN_BYTES:
        raise StateError("state excede o tamanho máximo")

    if _SEPARATOR not in token:
        raise StateError("state malformado (separador ausente)")
    payload_b64, signature_b64 = token.rsplit(_SEPARATOR, 1)
    try:
        payload_bytes = _b64decode(payload_b64)
    except (ValueError, TypeError) as exc:
        raise StateError("state malformado (payload base64)") from exc

    # ── 1. Assinatura ──────────────────────────────────────────────────────
    expected_sig = _sign(payload_bytes)
    if not hmac.compare_digest(expected_sig, signature_b64):
        raise StateError("state com assinatura inválida")

    # ── 2. Payload JSON ────────────────────────────────────────────────────
    try:
        payload = json.loads(payload_bytes)
    except (ValueError, TypeError) as exc:
        raise StateError("state com payload inválido") from exc

    if not isinstance(payload, dict):
        raise StateError("state com payload inválido (não é objeto)")

    # ── 3. Freshness (exp) ─────────────────────────────────────────────────
    exp = payload.get("exp")
    if not isinstance(exp, int):
        raise StateError("state sem exp válido")
    if int(time.time()) > exp:
        raise StateError("state expirado")

    # ── 4. iat não pode estar no futuro (clock skew tolerado: 5s) ──────────
    iat = payload.get("iat")
    if not isinstance(iat, int):
        raise StateError("state sem iat válido")
    if iat - 5 > int(time.time()):
        raise StateError("state com iat no futuro")

    # ── 5. nonce presente (anti-replay handled pelo consumidor via Redis) ──
    nonce = payload.get("nonce")
    if not isinstance(nonce, str) or len(nonce) < 16:
        raise StateError("state sem nonce válido")

    return payload
