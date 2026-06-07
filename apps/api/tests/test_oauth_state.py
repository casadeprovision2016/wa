"""
Testes para app/oauth_state.py — assinatura/verificação do parâmetro `state`.

Cobre:
  - Round-trip básico (issue → verify)
  - Rejeição de token adulterado (assinatura inválida)
  - Rejeição de token expirado
  - Rejeição de payload malformado
  - Rejeição de token vazio / oversized
  - subject opcional preservado nos claims
"""

from __future__ import annotations

import time

import pytest

from app.config import settings
from app.oauth_state import StateError, issue_state, verify_state


@pytest.fixture(autouse=True)
def _set_oauth_secret(monkeypatch: pytest.MonkeyPatch) -> None:
    """Garante OAUTH_STATE_SECRET presente para todos os testes do módulo."""
    monkeypatch.setattr(settings, "OAUTH_STATE_SECRET", "test-secret-32-bytes-long-______")


def test_roundtrip_returns_claims() -> None:
    token = issue_state(subject="user-42")
    claims = verify_state(token)

    assert claims["sub"] == "user-42"
    assert isinstance(claims["nonce"], str) and len(claims["nonce"]) >= 16
    assert isinstance(claims["iat"], int)
    assert isinstance(claims["exp"], int)
    assert claims["exp"] > claims["iat"]


def test_roundtrip_without_subject() -> None:
    token = issue_state()
    claims = verify_state(token)
    assert "sub" not in claims


def test_distinct_tokens_have_distinct_nonces() -> None:
    a = issue_state()
    b = issue_state()
    assert verify_state(a)["nonce"] != verify_state(b)["nonce"]


def test_tampered_signature_rejected() -> None:
    token = issue_state()
    payload_b64, _sig = token.rsplit(".", 1)
    # Adultera o payload sem re-assinar → assinatura inválida
    tampered = f"{payload_b64}.AAAA"
    with pytest.raises(StateError, match="assinatura"):
        verify_state(tampered)


def test_tampered_payload_rejected() -> None:
    token = issue_state()
    payload_b64, sig = token.rsplit(".", 1)
    # Troca o payload mantendo a assinatura original → falha
    other = issue_state()
    other_payload_b64, _ = other.rsplit(".", 1)
    tampered = f"{other_payload_b64}.{sig}"
    with pytest.raises(StateError, match="assinatura"):
        verify_state(tampered)


def test_expired_token_rejected(monkeypatch: pytest.MonkeyPatch) -> None:
    # Emite com TTL curto
    monkeypatch.setattr(settings, "OAUTH_STATE_TTL_SECONDS", 1)
    token = issue_state()
    # Avança o relógio além do TTL
    real_time = time.time
    monkeypatch.setattr("app.oauth_state.time.time", lambda: real_time() + 10)
    with pytest.raises(StateError, match="expirado"):
        verify_state(token)


def test_iat_in_future_rejected() -> None:
    # Forja um payload com iat no futuro
    future = int(time.time()) + 3600
    import base64
    import json

    payload = json.dumps(
        {"nonce": "a" * 32, "iat": future, "exp": future + 300},
        separators=(",", ":"),
        sort_keys=True,
    ).encode()
    payload_b64 = base64.urlsafe_b64encode(payload).rstrip(b"=").decode()
    from app.oauth_state import _sign

    sig = _sign(payload)
    token = f"{payload_b64}.{sig}"

    with pytest.raises(StateError, match="futuro"):
        verify_state(token)


def test_empty_token_rejected() -> None:
    with pytest.raises(StateError, match="vazio"):
        verify_state("")


def test_malformed_token_rejected() -> None:
    with pytest.raises(StateError, match="malformado"):
        verify_state("not-a-valid-state-token")


def test_oversized_token_rejected() -> None:
    huge = "A" * 5000
    with pytest.raises(StateError, match="tamanho"):
        verify_state(huge)


def test_missing_secret_blocks_issue(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "OAUTH_STATE_SECRET", "")
    with pytest.raises(StateError, match="não configurado"):
        issue_state()


def test_missing_secret_blocks_verify(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "OAUTH_STATE_SECRET", "")
    # Token bem-formado com assinatura vazia
    with pytest.raises(StateError, match="não configurado"):
        verify_state("aaa.bbb")
