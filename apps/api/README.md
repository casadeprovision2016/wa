# Backend API — SaaS Campaigns

API FastAPI + worker Celery para a plataforma SaaS Campaigns. Python 3.12, gerenciado com Poetry.

---

## Índice

- [Stack](#stack)
- [Quick start](#quick-start)
- [Estrutura de pastas](#estrutura-de-pastas)
- [API Reference (resumo)](#api-reference-resumo)
- [Fluxo de autenticação](#fluxo-de-autenticação)
- [Variáveis de ambiente](#variáveis-de-ambiente)
- [Desenvolvimento local](#desenvolvimento-local)
- [Testes](#testes)
- [Lint e formatação](#lint-e-formatação)
- [Docker](#docker)
- [Referência detalhada](#referência-detalhada)

---

## Stack

| Camada | Tecnologia | Versão |
|--------|-----------|--------|
| Runtime | Python | 3.12 |
| Framework HTTP | FastAPI | ^0.115 |
| ASGI server (dev) | Uvicorn | ^0.34 |
| Process manager (prod) | Gunicorn + UvicornWorker | ^23 / 4 workers |
| Auth (JWT) | PyJWT + JWKS | ^2.10 |
| HTTP client | httpx (async) | ^0.28 |
| Resiliência | tenacity (retries) | ^9.0 |
| Cache | Redis (aioredis) | ^5.2 |
| Filas | Celery | ^5.4 |
| Banco (driver) | asyncpg + SQLAlchemy | ^0.30 / ^2.0 |
| Logs | structlog (JSON) | ^25.1 |
| Métricas | prometheus-fastapi-instrumentator | ^7.0 |
| Tracing | OpenTelemetry (FastAPI/HTTPX/Redis/Celery) | ^1.29 |

---

## Quick start

```bash
# 1. Instalar Poetry 2.1+
curl -sSL https://install.python-poetry.org | python3 -

# 2. Instalar deps (usa Python 3.12 do sistema)
cd apps/api
poetry env use python3.12
poetry install

# 3. Configurar .env (ou usar Docker secrets em produção)
export OIDC_ISSUER_URL=https://auth.localhost/realms/campaigns
export KC_INTERNAL_URL=http://localhost:8080
export KEYCLOAK_CLIENT_ID=campaigns-backend
export KEYCLOAK_CLIENT_SECRET=...
export REDIS_URL=redis://localhost:6379/0

# 4. Subir
poetry run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

# 5. Testar
curl http://localhost:8000/health
# {"status":"ok"}
```

---

## Estrutura de pastas

```
apps/api/
├── app/
│   ├── main.py            # FastAPI + lifespan (startup/shutdown)
│   ├── config.py          # Settings: env vars + Docker secrets (_FILE)
│   ├── http_client.py     # httpx.AsyncClient gerenciado no lifespan
│   ├── redis_cache.py     # Pool Redis async + cache de claims
│   ├── jwt_utils.py       # JWKS + verify_jwt_locally + background refresh
│   ├── auth.py            # validate_token: cache → JWT local → introspect
│   ├── logging_config.py  # structlog JSON
│   ├── telemetry.py       # OpenTelemetry init (FastAPI/HTTPX/Redis/Celery)
│   ├── routers/
│   │   ├── auth.py        # POST /auth/validate  (consumido pelo Traefik)
│   │   └── webhooks.py    # /webhooks/* (Meta, Telegram, WA Unofficial)
│   └── worker/
│       └── celery_app.py  # Celery app + task de exemplo (ping)
├── tests/
│   ├── conftest.py
│   ├── test_health.py
│   ├── test_auth.py       # ForwardAuth, JWT local, introspecção
│   └── test_webhooks.py   # Assinatura Meta, secret Telegram, Bearer WA
├── pyproject.toml
├── poetry.lock
├── pytest.ini
├── requirements.txt       # exportado via `poetry export`
├── Dockerfile             # multi-stage: base → deps → dev | production
└── README.md
```

---

## API Reference (resumo)

| Método | Endpoint | Auth | Descrição |
|--------|----------|------|-----------|
| `GET`  | `/health` | — | Health check (sem auth) |
| `GET`  | `/` | — | Raiz |
| `GET`  | `/metrics` | — | Prometheus metrics |
| `GET`  | `/docs` | — | OpenAPI UI (Swagger) |
| `POST` | `/auth/validate` | — | **Traefik ForwardAuth** — valida Bearer token |
| `GET`  | `/webhooks/meta/verify` | `hub.verify_token` | Meta webhook challenge |
| `POST` | `/webhooks/meta/whatsapp` | `X-Hub-Signature-256` | Meta WhatsApp events |
| `POST` | `/webhooks/telegram` | `X-Telegram-Bot-Api-Secret-Token` | Telegram updates |
| `POST` | `/webhooks/wa-unofficial` | `Authorization: Bearer` | WA Unofficial events |

> **Documentação detalhada**: [`docs/api-reference.md`](../../docs/api-reference.md)

---

## Fluxo de autenticação

Toda requisição a `/api/*` passa pelo Traefik, que faz **ForwardAuth** para `POST /auth/validate`. O endpoint executa um pipeline de 3 níveis:

```
Request
  │
  ▼
[1] Cache Redis (TTL = exp - now, max AUTH_CACHE_TTL_SECONDS)
  │ miss
  ▼
[2] Verificação JWT local (JWKS do Keycloak, sem rede)
  │ falha (opaco / assinatura inválida / expirado)
  ▼
[3] Introspecção no Keycloak (com retry/backoff via tenacity)
  │
  ▼
200 OK + headers X-Auth-User, X-Auth-Roles, X-Auth-Email, X-Auth-Sub, X-Auth-Client
```

**Códigos de erro:**

| Código | Causa |
|--------|-------|
| `401` | Header `Authorization` ausente/inválido, token expirado, `active=false` |
| `502` | Keycloak indisponível após retries, resposta não-JSON |

Veja `app/auth.py:70` e `app/jwt_utils.py:81`.

---

## Variáveis de ambiente

Variáveis marcadas com `*_FILE` lêem de um arquivo (Docker secret). A precedência é: `<NAME>_FILE` → `<NAME>` → default.

### Core

| Variável | Default | Obrigatória | Notas |
|----------|---------|-------------|-------|
| `ENV` | `development` | não | `production` desativa `verify=False` em TLS |
| `SECRET_KEY` (`*_FILE`) | `change-me` | sim (prod) | Chave para assinatura interna |
| `ALLOWED_ORIGINS` | `http://localhost:3000` | sim (CORS) | CSV |

### Banco / Redis

| Variável | Default |
|----------|---------|
| `DATABASE_URL` | `postgresql+asyncpg://localhost:5432/campaigns` |
| `REDIS_URL` (`*_FILE`) | `redis://localhost:6379/0` |

### Keycloak / OIDC

| Variável | Default | Notas |
|----------|---------|-------|
| `OIDC_ISSUER_URL` | `https://auth.localhost/realms/campaigns` | Usado para verificação JWT local |
| `KC_INTERNAL_URL` | `http://keycloak:8080` | URL para introspecção (sem TLS) |
| `KC_REALM` | `campaigns` | |
| `KEYCLOAK_CLIENT_ID` | `campaigns-backend` | |
| `KEYCLOAK_CLIENT_SECRET` (`*_FILE`) | (vazio) | |
| `KC_EXPECTED_AUDIENCE` | `KEYCLOAK_CLIENT_ID` | Validado em `verify_jwt_locally` |

### Auth / Performance

| Variável | Default | Notas |
|----------|---------|-------|
| `AUTH_CACHE_TTL_SECONDS` | `30` | Cap do TTL do cache Redis |
| `JWKS_REFRESH_SECONDS` | `21600` (6h) | Refresh background do JWKS |
| `HTTP_TIMEOUT_SECONDS` | `5.0` | Timeout do httpx |
| `AUTH_MAX_RETRIES` | `3` | Retries do tenacity na introspecção |

### Provedores de mensageria

| Provedor | Variáveis |
|----------|-----------|
| Meta WhatsApp | `META_APP_ID`, `META_APP_SECRET` (`*_FILE`), `META_VERIFY_TOKEN` (`*_FILE`), `META_WHATSAPP_PHONE_NUMBER_ID`, `META_WHATSAPP_ACCESS_TOKEN` (`*_FILE`) |
| Telegram | `TELEGRAM_BOT_TOKEN` (`*_FILE`), `TELEGRAM_WEBHOOK_SECRET` (`*_FILE`) |
| WA Unofficial | `WA_UNOFFICIAL_API_TOKEN` (`*_FILE`), `WA_UNOFFICIAL_MAX_INSTANCES` (default 10) |

### Observability

| Variável | Default | Notas |
|----------|---------|-------|
| `LOG_LEVEL` | `info` | `DEBUG/INFO/WARNING/ERROR` |
| `TRACING_ENABLED` | `false` | Liga OpenTelemetry |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | `http://localhost:4317` | |
| `OTEL_SERVICE_NAME` | `saas-campaigns-api` | |

---

## Desenvolvimento local

```bash
cd apps/api

# Subir Redis e Keycloak (via docker compose da raiz)
cd ../../infra && make up && cd -

# Rodar com hot-reload
poetry run uvicorn app.main:app --reload --port 8000

# Worker Celery (em outro terminal)
poetry run celery -A app.worker.celery_app worker \
  --loglevel=info --queues=campaigns,notifications --concurrency=4
```

---

## Testes

```bash
cd apps/api
poetry run pytest              # roda todos
poetry run pytest -v            # verbose
poetry run pytest --cov=app     # com coverage
poetry run pytest -k jwt        # só testes de JWT
poetry run pytest -k webhook    # só webhooks
```

**Estrutura de testes:**

```
tests/
├── conftest.py            # fixtures (client httpx async, lifecycle)
├── test_health.py         # /health, /
├── test_auth.py           # 9 testes: header, introspect, JWT local, erros
└── test_webhooks.py       # 8 testes: assinatura, secret, token
```

**Coverage atual:** 22 testes, ~95% dos routers.

---

## Lint e formatação

```bash
cd apps/api

poetry run ruff check .      # lint
poetry run ruff check --fix .  # auto-fix
poetry run black .           # formatar
poetry run black --check .   # verificar
poetry run isort .           # ordenar imports
poetry run mypy app tests    # type check (strict)
```

Configurações em `pyproject.toml` (`[tool.ruff]`, `[tool.black]`, `[tool.mypy]`).

---

## Docker

Multi-stage em `Dockerfile`:

| Stage | Base | Comando | Uso |
|-------|------|---------|-----|
| `base` | `python:3-alpine` | deps do sistema (gcc, libpq) | comum |
| `deps` | `base` | `poetry install --only main` | wheels Python |
| `development` | `deps` | `uvicorn --reload` | dev local com hot-reload |
| `production` | `base` | `gunicorn + UvicornWorker --workers 4` | produção |

**Build local:**

```bash
cd apps/api
docker build -t saas-campaigns-api:dev --target development .
docker run -p 8000:8000 saas-campaigns-api:dev
```

**Build prod (via compose na raiz):**

```bash
cd infra
docker compose build backend
```

---

## Referência detalhada

- **API completa** com request/response e exemplos: [`docs/api-reference.md`](../../docs/api-reference.md)
- **Arquitetura e decisões**: [`docs/architecture.md`](../../docs/architecture.md)
- **Procedimentos operacionais**: [`docs/runbook.md`](../../docs/runbook.md)
- **Onboarding de novos devs**: [`docs/onboarding.md`](../../docs/onboarding.md)
