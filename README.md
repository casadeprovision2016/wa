# SaaS Campaigns Platform

Multi-tenant SaaS para campanhas de mensageria (WhatsApp, Telegram) com SSO via Keycloak.

## Stack

- **Frontend:** Next.js 16 + React 19 (Bun, standalone)
- **Backend:** FastAPI + Celery (Python 3.12)
- **Auth:** Keycloak 26.6 (OIDC)
- **Edge:** Traefik v3.7
- **Storage:** PostgreSQL 14, Redis 8.6

## Quick start

```bash
# 1. Gerar secrets
cd infra && FORCE=1 bash scripts/init-secrets.sh && cd ..

# 2. Configurar .env
cp infra/.env.example infra/.env
# Editar hosts, email ACME, etc.

# 3. Subir
cd infra && make up

# 4. Acessar
# Frontend: https://app.localhost
# API:      https://api.localhost
# Keycloak: https://auth.localhost
# Traefik:  https://traefik.localhost
```

## Documentação

| Doc | Para quem | Conteúdo |
|-----|-----------|----------|
| [Arquitetura](docs/architecture.md) | arquitetos, novos devs | diagramas, fluxos, decisões, trade-offs |
| [API Reference](docs/api-reference.md) | quem consome a API | endpoints, request/response, exemplos SDK |
| [Onboarding](docs/onboarding.md) | novos devs | setup local, tarefas comuns, armadilhas |
| [Runbook](docs/runbook.md) | SRE, on-call | troubleshooting, incident response, backup |
| [`apps/api/README.md`](apps/api/README.md) | devs backend | quick start, env vars, estrutura, testes |

## Desenvolvimento

```bash
# Backend
cd apps/api
poetry install
poetry run uvicorn app.main:app --reload

# Frontend
cd apps/app
bun install
bun dev

# Testes
cd apps/api
poetry run pytest
```

## Estrutura

```
apps/api/        # FastAPI + Celery
apps/app/        # Next.js
infra/           # Docker Compose, Traefik, Keycloak
docs/            # Documentação
```

## Segurança

- Docker secrets para todas as credenciais
- OIDC com JWT verification local (sem bater no Keycloak por request)
- Webhooks validam assinatura (HMAC-SHA256)
- Rate-limiting por IP e por rota
- TLS 1.3 obrigatório em produção

## CI/CD

GitHub Actions em `.github/workflows/ci.yml`:
- Lint (ruff, black, isort)
- Type check (mypy)
- Testes (pytest + coverage)
- Build de imagens
- Security scan (Trivy)
