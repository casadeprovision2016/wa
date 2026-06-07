"""
Configurações carregadas de env vars (com fallback para Docker secrets via _FILE).
"""

from __future__ import annotations

import os
from pathlib import Path


def _read_secret(env_name: str, default: str = "") -> str:
    """Lê uma secret: prioriza <NAME>_FILE (Docker secrets), depois <NAME>, depois default."""
    file_var = f"{env_name}_FILE"
    file_path = os.getenv(file_var)
    if file_path and Path(file_path).is_file():
        return Path(file_path).read_text().strip()
    return os.getenv(env_name, default)


class Settings:
    """Configurações centralizadas."""

    # ── App ────────────────────────────────────────────────────────────────
    ENV: str = os.getenv("ENV", "development")
    SECRET_KEY: str = _read_secret("SECRET_KEY", "change-me")
    ALLOWED_ORIGINS: list[str] = [
        o.strip() for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000").split(",")
    ]

    # ── Keycloak / OIDC ────────────────────────────────────────────────────
    KC_INTERNAL_URL: str = os.getenv("KC_INTERNAL_URL", "http://keycloak:8080")
    KC_REALM: str = os.getenv("KC_REALM", "campaigns")
    OIDC_ISSUER_URL: str = os.getenv("OIDC_ISSUER_URL", "https://auth.localhost/realms/campaigns")
    KC_CLIENT_ID: str = os.getenv("KEYCLOAK_CLIENT_ID", "campaigns-backend")
    KC_CLIENT_SECRET: str = _read_secret("KEYCLOAK_CLIENT_SECRET", "")
    KC_EXPECTED_AUDIENCE: str = os.getenv("KC_EXPECTED_AUDIENCE", KC_CLIENT_ID)
    # CA bundle para validar o TLS do issuer OIDC (Keycloak via Traefik).
    # Em dev com cert self-signed *.localhost, aponta para o cert montado
    # em /etc/ssl/certs/keycloak-ca.crt. Em prod usar /etc/ssl/certs/ca-certificates.crt.
    OIDC_SSL_CA_FILE: str = os.getenv("OIDC_SSL_CA_FILE", "")
    # Escape hatch: desabilita verificação TLS no OIDC discovery + JWKS fetch.
    # Usar APENAS em dev local. Nunca em produção.
    OIDC_INSECURE_SKIP_VERIFY: bool = os.getenv("OIDC_INSECURE_SKIP_VERIFY", "false").lower() in (
        "1",
        "true",
        "yes",
    )

    # ── Database ───────────────────────────────────────────────────────────
    DATABASE_URL: str = os.getenv("DATABASE_URL", "postgresql+asyncpg://localhost:5432/campaigns")

    # ── Redis ──────────────────────────────────────────────────────────────
    REDIS_URL: str = _read_secret("REDIS_URL", "redis://localhost:6379/0")

    # ── Meta / WhatsApp ────────────────────────────────────────────────────
    META_APP_ID: str = os.getenv("META_APP_ID", "")
    META_APP_SECRET: str = _read_secret("META_APP_SECRET", "")
    META_VERIFY_TOKEN: str = _read_secret("META_VERIFY_TOKEN", "")
    META_WHATSAPP_PHONE_NUMBER_ID: str = os.getenv("META_WHATSAPP_PHONE_NUMBER_ID", "")
    META_WHATSAPP_ACCESS_TOKEN: str = _read_secret("META_WHATSAPP_ACCESS_TOKEN", "")

    # ── Telegram ───────────────────────────────────────────────────────────
    TELEGRAM_BOT_TOKEN: str = _read_secret("TELEGRAM_BOT_TOKEN", "")
    TELEGRAM_WEBHOOK_SECRET: str = _read_secret("TELEGRAM_WEBHOOK_SECRET", "")

    # ── WA Unofficial ──────────────────────────────────────────────────────
    WA_UNOFFICIAL_MAX_INSTANCES: int = int(os.getenv("WA_UNOFFICIAL_MAX_INSTANCES", "10"))
    WA_UNOFFICIAL_API_TOKEN: str = _read_secret("WA_UNOFFICIAL_API_TOKEN", "")

    # ── Auth / JWT ─────────────────────────────────────────────────────────
    AUTH_CACHE_TTL_SECONDS: int = int(os.getenv("AUTH_CACHE_TTL_SECONDS", "30"))
    JWKS_REFRESH_SECONDS: int = int(os.getenv("JWKS_REFRESH_SECONDS", str(6 * 3600)))
    HTTP_TIMEOUT_SECONDS: float = float(os.getenv("HTTP_TIMEOUT_SECONDS", "5.0"))
    AUTH_MAX_RETRIES: int = int(os.getenv("AUTH_MAX_RETRIES", "3"))

    # ── OAuth state (assina/verifica o parâmetro `state` em flows OIDC) ──
    OAUTH_STATE_SECRET: str = _read_secret("OAUTH_STATE_SECRET", "")
    # TTL do state em segundos. Frontend deve redirecionar para o IdP e voltar
    # dentro desta janela. Após este tempo, `verify_state` recusa.
    OAUTH_STATE_TTL_SECONDS: int = int(os.getenv("OAUTH_STATE_TTL_SECONDS", "300"))

    # ── Observability ──────────────────────────────────────────────────────
    LOG_LEVEL: str = os.getenv("LOG_LEVEL", "info").upper()
    TRACING_ENABLED: bool = os.getenv("TRACING_ENABLED", "false").lower() in ("1", "true", "yes")
    OTEL_EXPORTER_OTLP_ENDPOINT: str = os.getenv(
        "OTEL_EXPORTER_OTLP_ENDPOINT", "http://localhost:4317"
    )
    OTEL_SERVICE_NAME: str = os.getenv("OTEL_SERVICE_NAME", "saas-campaigns-api")


settings = Settings()
