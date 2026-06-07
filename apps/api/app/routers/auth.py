"""
Rota ForwardAuth consumida pelo Traefik.

Sucesso (200) → Traefik libera a requisição e propaga headers X-Auth-*.
Falha (401) → Traefik bloqueia.
Falha upstream (502) → Traefik trata conforme circuit-breaker e retry.
"""

from __future__ import annotations

import logging

from fastapi import APIRouter, Request
from fastapi.responses import Response

from app.auth import validate_token

router = APIRouter(tags=["auth"])
logger = logging.getLogger(__name__)


@router.post("/auth/validate")
async def auth_validate(request: Request):
    try:
        claims = await validate_token(request)
    except Exception as exc:  # noqa: BLE001
        status = getattr(exc, "status_code", 500)
        logger.info(
            "ForwardAuth rejected (status=%s, detail=%s)", status, getattr(exc, "detail", str(exc))
        )
        return Response(status_code=status)

    # ── Cache-Control informa o Traefik quanto tempo confiar no header ────
    # O Traefik v3 não tem cache nativo de ForwardAuth, então usamos Redis
    # no backend. Mantemos max-age curto como hint de browser se aplicável.
    return Response(
        status_code=200,
        headers={
            **claims,
            "Cache-Control": "no-store",
        },
    )
