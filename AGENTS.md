# SaaS Campaigns Platform

## Structure

```
apps/api/          Python 3 (Alpine) FastAPI + Celery (Gunicorn+Uvicorn in prod)
apps/app/          Next.js 16.2.7 + React 19.2.4 (Bun-based, standalone output)
infra/             Docker Compose, Traefik v3.7, Keycloak v26.6.3, PostgreSQL 14, Redis 8.6
docs/              Traefik v3 implementation plan and other design docs
```

## Commands

### Frontend (`apps/app/`)
- `bun dev` — dev server on :3000
- `bun run build` — standalone output (`next.config.ts`: `output: "standalone"`, `reactCompiler: true`)
- `bun run lint` — ESLint (flat config, `eslint.config.mjs`)
- **Package manager is Bun**, not npm/yarn/pnpm

### Backend (`apps/api/`)
- Dev: Uvicorn `--reload` (Dockerfile dev stage)
- Prod: Gunicorn + `uvicorn.workers.UvicornWorker`, 4 workers
- Worker: `python -m celery -A app.worker.celery_app worker --queues=campaigns,notifications`
- Dependency management: Poetry via `pyproject.toml` (no `requirements*.txt`)

### Infrastructure (`infra/`)
- `make up` / `make down` / `make logs` — Docker Compose shortcuts
- `make init` — interactive .env + auth setup (generates secrets via openssl)
- `make validate` — validates Traefik configuration files
- `make cert-gen` — generates self-signed wildcard TLS cert for *.localhost
- `make kc-build` — builds optimized Keycloak image
- `make reimport-realm` — re-imports the `campaigns` realm from JSON
- `make destroy` — deep clean (down -v, prune volumes+images)

## Infrastructure Gotchas

- **Project Name**: `COMPOSE_PROJECT_NAME` defaults to `saas-campaigns` in Makefile but is set to `wa` in `.env`. Networks are prefixed accordingly (e.g., `wa_traefik-public`).
- **Networking**:
  - `traefik-public`: Edge network for external access.
  - `backend-net`: Internal network for API, Redis, DBs, and Keycloak (internal: true).
  - `keycloak-net`: Isolated network for Keycloak DB (internal: true).
- **Keycloak internal URL**: Use `http://keycloak:8080` for backend introspection (ForwardAuth).
- **Traefik v3**:
  - Uses `oidc-protected-chain` for API routes and `webhook-chain` for webhooks.
  - Static config in `traefik.yml`, dynamic config in `config.d/*.yml`.
- **Keycloak client secret**: The `campaigns-backend` client secret in `infra/keycloak/config/campaigns-realm.json` must match `KC_CLIENT_SECRET` in `.env`.

## Next.js ⚠️

Read `apps/app/node_modules/next/dist/docs/` before writing code — this version (16.2.7) has breaking changes from training data. Heed deprecation notices. React 19 features (Actions, `use`) are native. Tailwind CSS 4.3+ is used.

## Key Files

| File | Purpose |
|---|---|
| `infra/.env` | All secrets and config (app DB, Keycloak, Redis, Meta, Telegram) |
| `infra/docker-compose.yml` | Full service orchestration (Traefik v3.7, Keycloak 26.6, Redis 8.6) |
| `infra/traefik/traefik.yml` | Traefik static config |
| `infra/traefik/config.d/dynamic.yml` | Middlewares (OIDC, rate limits, security headers) |
| `infra/keycloak/config/campaigns-realm.json` | Realm definition for import |
| `apps/api/app/main.py` | FastAPI app (skeleton: `/health`, `/`) |
| `docs/traefik-v3-implementation-plan.md` | Detailed Traefik v3 architecture and roadmap |

## Architecture Notes

- **OIDC**: Issuer is `https://auth.localhost/realms/campaigns`.
- **Frontend**: Public client `campaigns-frontend` with PKCE.
- **Backend**: Confidential client `campaigns-backend`.
- **Validation**: `make validate` runs `infra/scripts/validate-traefik.sh`.
- **Persistence**: Volumes for Postgres (app/KC), Redis, Traefik ACME, and Keycloak themes.
