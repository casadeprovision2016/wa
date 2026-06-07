# Arquitetura — SaaS Campaigns Platform

## Visão geral

Plataforma multi-tenant de campanhas (WhatsApp, Telegram) com:
- **Frontend:** Next.js 16 + React 19 (Bun, standalone output)
- **Backend:** FastAPI + Celery (Python 3.12)
- **IAM:** Keycloak 26.6 (OIDC)
- **Bancos:** PostgreSQL 14 (app e Keycloak isolados em redes diferentes)
- **Cache/Filas:** Redis 8.6
- **Edge Proxy:** Traefik v3.7 (TLS, OIDC ForwardAuth, rate-limit, métricas Prometheus, tracing OTLP)

```
                     ┌──────────────┐
                     │   Internet   │
                     └──────┬───────┘
                            │
                     ┌──────▼───────┐
                     │   Traefik    │  v3.7
                     │  :80, :443   │  TLS · OIDC · rate-limit · metrics
                     │   :8080      │  (dashboard + metrics)
                     └──┬───┬───┬───┘
        ┌───────────────┘   │   └────────────────┐
        │                   │                    │
   ┌────▼─────┐       ┌─────▼─────┐        ┌─────▼─────┐
   │ Frontend │       │   API     │        │  Keycloak │
   │ Next.js  │       │  FastAPI  │        │   IAM     │
   │   :3000  │       │   :8000   │        │  :8080    │
   └──────────┘       └─────┬─────┘        └─────┬─────┘
                            │                    │
                            │  ┌──────┐   ┌──────▼────┐
                            │  │Redis │   │ Postgres  │
                            │  │      │   │ Keycloak  │
                            │  └──┬───┘   └───────────┘
                            │     │
                       ┌────▼─────▼────┐
                       │   Celery      │
                       │   Workers     │
                       │  (campaigns,  │
                       │ notifications)│
                       └──────┬────────┘
                              │
                       ┌──────▼───────┐
                       │  Postgres    │
                       │     App      │
                       └──────────────┘
```

---

## Fluxo de autenticação (3-tier cache)

Toda requisição autenticada passa por um pipeline de validação otimizado:

```
┌────────┐                ┌──────────┐              ┌────────────┐
│Browser │                │ Traefik  │              │  Keycloak  │
│        │                │          │              │            │
└───┬────┘                └────┬─────┘              └─────┬──────┘
    │                          │                          │
    │  1. GET /api/campaigns   │                          │
    │  (Authorization: Bearer) │                          │
    ├─────────────────────────►│                          │
    │                          │  2. POST /auth/validate  │
    │                          │     (ForwardAuth)        │
    │                          ├─────────┐                │
    │                          │         │                │
    │                          │  ┌──────▼─────┐          │
    │                          │  │   Backend  │          │
    │                          │  │   :8000    │          │
    │                          │  └──────┬─────┘          │
    │                          │         │                │
    │                          │  [1] Redis cache         │
    │                          │      miss                │
    │                          │  [2] JWT local verify    │
    │                          │      (JWKS cache)        │
    │                          │      miss                │
    │                          │  [3] /introspect ───────►│
    │                          │      (retry+backoff)     │
    │                          │◄─────────────────────────┤
    │                          │  3. 200 + X-Auth-*       │
    │                          │                          │
    │  4. Backend recebe req   │                          │
    │     com X-Auth-*         │                          │
    │◄─────────────────────────┤                          │
    │                          │                          │
```

**Implementação:** `apps/api/app/auth.py:70` orquestra cache → JWT → introspect. JWKS cacheado em memória com refresh a cada 6h (`apps/api/app/jwt_utils.py:149`).

**Performance esperada:**

| Caminho | Latência p50 | Latência p99 | Hit rate esperado |
|---------|--------------|--------------|---------------------|
| Cache Redis hit | < 1 ms | < 5 ms | ~85% em produção |
| JWT local verify | 2–5 ms | 15 ms | ~99% dos tokens emitidos |
| Keycloak introspect | 10–30 ms | 100 ms (após retry) | < 1% (opaque tokens) |

---

## Fluxo de webhook

```
┌────────┐                ┌──────────┐              ┌────────────┐
│ Meta / │                │ Traefik  │              │  Backend   │
│Telegrm │                │  (TLS)   │              │            │
└───┬────┘                └────┬─────┘              └─────┬──────┘
    │                          │                          │
    │  POST /webhooks/...      │                          │
    │  (com signature header)  │                          │
    ├─────────────────────────►│                          │
    │                          │  passthrough (webhook-   │
    │                          │  chain: rate-limit only) │
    │                          ├─────────────────────────►│
    │                          │                          │
    │                          │                1. Valida HMAC:
    │                          │                   - Meta: X-Hub-Signature-256
    │                          │                   - Telegram: X-Telegram-Bot-Api-Secret-Token
    │                          │                   - WA: Authorization Bearer
    │                          │                2. (futuro) enfileira no Celery
    │                          │                          │
    │                          │  200 OK                  │
    │◄─────────────────────────┤◄─────────────────────────┤
```

**Validação obrigatória** (HMAC compare_digest constant-time) em `apps/api/app/routers/webhooks.py`.

---

## Estrutura de redes Docker

| Rede | Tipo | Serviços | Acesso externo |
|------|------|----------|-----------------|
| `wa_traefik-public` | bridge | traefik, keycloak, backend, frontend | sim |
| `wa_backend-net` | internal | backend, redis, postgres-app, keycloak | não |
| `wa_keycloak-net` | internal | keycloak, postgres-keycloak | não |

A segregação `keycloak-net` impede que o Postgres da app converse com o Keycloak (defense in depth).

---

## Estrutura de secrets

```
infra/secrets/                     # gitignored
├── app_db_password.txt            # perms 600
├── kc_admin_password.txt
├── kc_client_secret.txt
├── kc_db_password.txt
├── backend_secret_key.txt
├── redis_password.txt
├── meta_app_secret.txt
├── meta_verify_token.txt
├── meta_whatsapp_token.txt
├── telegram_bot_token.txt
├── telegram_webhook_secret.txt
├── wa_unofficial_token.txt
└── oauth_state_secret.txt
```

**Fluxo:**

1. Gerados via `infra/scripts/init-secrets.sh` (openssl rand)
2. Montados em `/run/secrets/<name>` nos containers
3. Lidos via `SECRET_KEY_FILE=/run/secrets/backend_secret_key` (Docker)
4. Aplicação lê via helper `app/config.py:Settings._read_secret` que prioriza `*_FILE`

---

## Segurança

### Camadas em ordem de aplicação

1. **Edge (Traefik)**
   - TLS 1.3 (forçado em todas as rotas `:443`)
   - HSTS, CSP, X-Frame-Options, Referrer-Policy
   - Rate-limit por IP (varia por rota)
   - IP allowlist para dashboard Traefik
2. **OIDC (Keycloak)**
   - Frontend: public client + PKCE
   - Backend: confidential client (client_id + client_secret)
3. **ForwardAuth** (`POST /auth/validate`)
   - 3-tier cache → JWT local → introspecção
   - Retries tenacity na introspecção
4. **Webhooks**
   - HMAC-SHA256 (Meta) via `hmac.compare_digest`
   - Secret token header (Telegram)
   - Bearer token (WA Unofficial)
5. **Backend**
   - Autorização via headers `X-Auth-*` propagados pelo Traefik (confiáveis pois vêm da rede interna)
   - ⚠️ Nunca exponha o backend diretamente — sempre atrás do Traefik

### Headers X-Auth-* propagados

| Header | Origem | Uso |
|--------|--------|-----|
| `X-Auth-User` | `preferred_username` / `username` / `sub` | UI, logs |
| `X-Auth-Roles` | `realm_access.roles` (CSV) | autorização |
| `X-Auth-Email` | `email` | notificações |
| `X-Auth-Sub` | `sub` (UUID) | auditoria |
| `X-Auth-Client` | `client_id` / `azp` | multi-client detection |

---

## Observabilidade

| Componente | Métrica/Log | Endpoint |
|------------|------------|----------|
| Traefik | Prometheus | `:8080/metrics` |
| Backend | Prometheus (auto) | `:8000/metrics` |
| Backend | Logs JSON (structlog) | stdout |
| Backend | OTel traces (auto) | OTLP gRPC |
| Workers | Celery inspect | `celery inspect ping/active` |
| Redis | `redis-cli info` | docker exec |

**Habilitar tracing:** `TRACING_ENABLED=true` + `OTEL_EXPORTER_OTLP_ENDPOINT=http://collector:4317`. Instrumentação automática: FastAPI, httpx, Redis, Celery (`apps/api/app/telemetry.py`).

---

## Decisões arquiteturais

| Decisão | Justificativa | Trade-off |
|---------|---------------|-----------|
| Traefik v3 + ForwardAuth | Controle total da edge, sem gateway extra | Acopla com app Traefik-specific |
| Keycloak dedicado | SSO multi-app, RBAC nativo, MFA, federation | Mais infra para operar |
| Verificação JWT local | Reduz ~95% da carga no Keycloak | Complexidade de JWKS refresh |
| Cache Redis compartilhado | Replicas de backend compartilham estado | Redis é SPOF (mitigado com cluster futuro) |
| Celery clássico (não ARQ) | Mais maduro, melhor observabilidade | Precisa Redis broker |
| Docker standalone (não Swarm/K8s) | Suficiente pra MVP | Migração de orquestração viável |
| Multi-stage Dockerfile com `production` rodando Gunicorn | 4 workers + reload zero-downtime | Startup time maior |
| `*_FILE` env vars (Docker secrets) | Padrão oficial, lido pelo app | Não portável para Swarm sem ajustes |

---

## Componentes

### Backend (`apps/api/`)

```
app/
├── main.py            # FastAPI + lifespan (startup/shutdown)
├── config.py          # Settings (env + secrets _FILE)
├── http_client.py     # httpx.AsyncClient lifecycle
├── redis_cache.py     # Async Redis pool + cache de claims
├── jwt_utils.py       # JWKS + verify_jwt_locally + background refresh
├── auth.py            # validate_token (orquestra cache → JWT → introspect)
├── logging_config.py  # structlog JSON
├── telemetry.py       # OpenTelemetry init
├── routers/
│   ├── auth.py        # POST /auth/validate (ForwardAuth)
│   └── webhooks.py    # /webhooks/* (Meta, Telegram, WA)
└── worker/
    └── celery_app.py  # Celery app + task de exemplo
```

### Frontend (`apps/app/`)

Next.js 16 + React 19. Configurado com:
- `output: "standalone"` (Docker-friendly)
- `reactCompiler: true`
- Build args para URLs injetadas em build time
- `proxy.ts` (renomeado de `middleware.ts` no Next.js 16) para seed de CSRF e proteção de rotas

### Fluxos de credenciais (e-mail + senha)

Em complemento ao SSO via Keycloak (Authorization Code + PKCE), o app
oferece login direto por e-mail + senha e registro público. A camada de
segurança é dupla:

| Cliente | Concede | Uso |
|---------|---------|-----|
| `campaigns-frontend` (público) | `authorization_code` + PKCE | SSO via Keycloak (botão "Continuar com Keycloak") |
| `campaigns-backend` (confidencial) | `password` + `client_credentials` | Login e-mail+senha, registro, forgot-password (chamado pelo backend) |

A `service-account` de `campaigns-backend` tem os papéis
`realm-management:manage-users | view-users | query-users` concedidos via
JSON do realm (ver `infra/keycloak/config/campaigns-realm.json` →
`users[service-account-campaigns-backend]`). Isso permite à API criar
usuários, disparar e-mails de ação e consultar por e-mail sem precisar de
uma sessão de administrador humana.

#### Fluxo de login com e-mail + senha

```
Browser                    Next.js (route handler)             FastAPI                     Keycloak
  │                                │                              │                            │
  │  POST /api/auth/login          │                              │                            │
  │  { email, password, _csrf }    │                              │                            │
  ├───────────────────────────────▶│                              │                            │
  │                                │  assertCsrf()                │                            │
  │                                │  POST /auth/login            │                            │
  │                                ├─────────────────────────────▶│                            │
  │                                │                              │  grant_type=password        │
  │                                │                              ├───────────────────────────▶│
  │                                │                              │  200 {access_token,...}     │
  │                                │  200 bundle                  │◀───────────────────────────┤
  │                                │◀─────────────────────────────┤                            │
  │  302 → /dashboard              │                              │                            │
  │  Set-Cookie: campaigns_session │                              │                            │
  │  (jose HS256)                  │                              │                            │
  │◀───────────────────────────────┤                              │                            │
```

O navegador **nunca** recebe `access_token` cru — só o cookie de sessão
criptografado. Os tokens vivem dentro do cookie, que é HttpOnly +
SameSite=Lax + Secure (em prod).

#### Fluxo de registro

```
Browser           Next.js (route handler)        FastAPI               Keycloak
  │                       │                         │                      │
  │  POST /api/auth/register { name, email, _csrf } │                      │
  ├──────────────────────▶│                         │                      │
  │                       │  assertCsrf()           │                      │
  │                       │  POST /auth/register    │                      │
  │                       ├────────────────────────▶│                      │
  │                       │                         │  client_credentials  │
  │                       │                         │  POST /token         │
  │                       │                         ├─────────────────────▶│
  │                       │                         │◀─────────────────────┤ admin_at
  │                       │                         │  POST /admin/.../users
  │                       │                         ├─────────────────────▶│
  │                       │                         │  PUT  /users/{id}/execute-actions-email
  │                       │                         │   ["VERIFY_EMAIL","UPDATE_PASSWORD"]
  │                       │                         ├─────────────────────▶│
  │                       │                         │       SMTP ──▶ Mailpit (dev)
  │                       │  201                    │                      │
  │                       │◀────────────────────────┤                      │
  │  302 → /check-email?reason=register&email=…     │                      │
  │◀──────────────────────┤                         │                      │
```

O usuário recebe **um único e-mail** com link que verifica o e-mail E
permite definir a senha (`requiredActions: ["VERIFY_EMAIL","UPDATE_PASSWORD"]`).
A senha nunca trafega no fluxo de registro — é definida no passo de
verificação do e-mail.

#### Fluxo de forgot-password

Igual ao registro, mas:
- Resposta é sempre `204 No Content` (nunca revela se o e-mail existe).
- `requiredActions: ["UPDATE_PASSWORD"]` (apenas redefinição).
- `lifespan=1800` (link expira em 30 min).

#### Tech-debt: Direct Access Grant

**Risco:** `grant_type=password` foi depreciado em OAuth 2.1. Hoje
justifica-se porque queremos um form de login *dentro* do app (sem
redirecionar o usuário para a página do Keycloak). Também simplifica
mobile/web compartilhando um único `client_id` para ambos os fluxos.

**Plano de migração (Q3 2026):**
1. Adicionar tela `/sign-in/sso` que inicia o fluxo `authorization_code`
   com `response_mode=web_message` (a Keycloak retorna o código via
   `postMessage` para a janela pai).
2. Após o callback, o `id_token` é trocado por `access_token` via
   `token_endpoint` (igual ao PKCE público).
3. Quando o app detectar que essa tela está disponível em todos os
   clients, desabilitar `directAccessGrantsEnabled` no
   `campaigns-backend`.

### CSRF (defesa em profundidade)

Todas as mutações autenticadas passam por **double-submit cookie**:
- O `proxy.ts` semeia o cookie `csrf_token` (HttpOnly=false,
  SameSite=Lax) em `/sign-in`, `/sign-up`, `/forgot-password`.
- A página Server Component lê o cookie via `await cookies()` e
  embute o valor em `<input type="hidden" name="_csrf">`.
- A route handler compara o token do form/header com o do cookie
  (constant-time) — `lib/csrf.ts::assertCsrf()`.

Isso é redundante com `SameSite=Lax` (que já bloqueia CSRF em 99% dos
ataques) mas elimina vetores de subdomínio cruzado e origens embedding.

### Rate limiting (Traefik)

Três tiers separados no edge (sem sobreposição):

| Middleware | Limite | Aplicado em |
|------------|--------|-------------|
| `rate-limit-auth-login` | 5 req/min/IP, burst 2 | `POST /sign-in`, `POST /api/auth/login` |
| `rate-limit-auth-write` | 3 req/min/IP, burst 1 | `POST /sign-up`, `POST /forgot-password`, `POST /api/auth/*` (writes) |
| `rate-limit-api` (existente) | 100 req/s/IP | rotas `/api/*` do backend |

### Infra (`infra/`)

```
infra/
├── docker-compose.yml      # Stack completa (8 serviços)
├── Makefile                # up/down/logs/init/validate
├── traefik/
│   ├── traefik.yml         # Static config (entrypoints, providers, metrics)
│   └── config.d/
│       └── dynamic.yml     # Middlewares, chains
├── keycloak/
│   ├── Dockerfile          # KC otimizado (--optimized --cache=local)
│   └── config/
│       └── campaigns-realm.json
├── scripts/
│   ├── init-secrets.sh     # Gera secrets (openssl rand)
│   ├── validate-traefik.sh # 66 checks
│   └── postgres-app-init.sql
└── secrets/                # Docker secrets (gitignored)
```

---

## Dependências críticas

| Lib | Versão | Uso |
|-----|--------|-----|
| fastapi | ^0.115 | Framework HTTP |
| uvicorn | ^0.34 | ASGI server |
| gunicorn | ^23 | Prod process manager |
| celery | ^5.4 | Task queue |
| redis | ^5.2 | Cache + broker |
| pyjwt | ^2.10 | JWT verification |
| cryptography | ^44.0 | Required by PyJWK |
| httpx | ^0.28 | Async HTTP client |
| tenacity | ^9.0 | Retries |
| cachetools | ^5.5 | (transitivamente via pyjwt) |
| prometheus-fastapi-instrumentator | ^7.0 | Métricas |
| structlog | ^25.1 | JSON logs |
| opentelemetry-* | ^1.29 | Tracing |
| pytest + pytest-asyncio | ^8.3 / ^0.25 | Testes |
| ruff | ^0.8 | Lint |
| black | ^25.1 | Format |

---

## Veja também

- [api-reference.md](api-reference.md) — referência de cada endpoint
- [runbook.md](runbook.md) — procedimentos operacionais
- [onboarding.md](onboarding.md) — setup do ambiente de dev
- [`apps/api/README.md`](../apps/api/README.md) — quick start do backend

---

## Anexo: clientes Keycloak

| `clientId` | Tipo | Grants habilitados | Redirect URIs | Service Account |
|------------|------|--------------------|---------------|------------------|
| `campaigns-frontend` | Public | `authorization_code` (PKCE) | `/api/auth/callback` | n/a |
| `campaigns-backend` | Confidential | `client_credentials`, `password` (Direct Access Grant) | n/a (confidential) | `service-account-campaigns-backend` com `realm-management:manage-users` |
| `account`, `account-console`, `security-admin-console`, `admin-cli`, `broker` | Built-in | (default) | built-in | n/a |
