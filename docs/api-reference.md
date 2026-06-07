# API Reference — SaaS Campaigns Backend

Documentação completa de cada endpoint exposto pelo backend FastAPI.

**Base URL local:** `https://api.localhost` (produção) ou `http://localhost:8000` (dev)
**Versão:** `1.0.0`
**OpenAPI/Swagger:** [`/docs`](https://api.localhost/docs) (gerado automaticamente)
**OpenAPI JSON:** [`/openapi.json`](https://api.localhost/openapi.json)

---

## Sumário

- [Visão geral](#visão-geral)
- [Autenticação](#autenticação)
- [Códigos de erro](#códigos-de-erro)
- [Rate limiting](#rate-limiting)
- [Endpoints](#endpoints)
  - [`GET /`](#get-)
  - [`GET /health`](#get-health)
  - [`GET /metrics`](#get-metrics)
  - [`POST /auth/validate`](#post-authvalidate)
  - [`POST /auth/login`](#post-authlogin)
  - [`POST /auth/register`](#post-authregister)
  - [`POST /auth/forgot-password`](#post-authforgot-password)
  - [`GET /webhooks/meta/verify`](#get-webhooksmetaverify)
  - [`POST /webhooks/meta/whatsapp`](#post-webhooksmetawhatsapp)
  - [`POST /webhooks/telegram`](#post-webhookstelegram)
  - [`POST /webhooks/wa-unofficial`](#post-webhookswa-unofficial)
- [Headers propagados (X-Auth-*)](#headers-propagados-x-auth-)
- [Exemplos SDK](#exemplos-sdk)

---

## Visão geral

A API é composta por três grupos de endpoints:

| Grupo | Auth | Path | Para quem |
|-------|------|------|-----------|
| **Públicos** | nenhuma | `/`, `/health`, `/metrics`, `/docs` | Load balancers, monitoring, devs |
| **ForwardAuth** | Bearer token | `/auth/validate` | Traefik (não consumido por clients) |
| **Webhooks** | assinatura do provider | `/webhooks/*` | Meta, Telegram, WA Unofficial |

Endpoints de negócio (`/api/*`) **não existem ainda** — toda chamada autenticada hoje cai no ForwardAuth, que valida o token e propaga os headers. Quando os recursos forem adicionados, eles herdarão os headers `X-Auth-*` injetados pelo Traefik.

---

## Autenticação

Endpoints protegidos pelo Traefik exigem `Authorization: Bearer <access_token>` (JWT emitido pelo Keycloak no realm `campaigns`).

```http
GET /api/campaigns HTTP/1.1
Host: api.localhost
Authorization: Bearer eyJhbGciOiJSUzI1NiIs...
```

Fluxo completo no [`architecture.md`](architecture.md#fluxo-de-autenticação).

---

## Códigos de erro

| Código | Significado | Onde |
|--------|-------------|------|
| `200` | Sucesso | todos |
| `400` | Parâmetros inválidos | `/webhooks/meta/verify` (hub.mode inválido) |
| `401` | Não autorizado | `/auth/validate`, webhooks (assinatura inválida) |
| `403` | Proibido | `/webhooks/meta/verify` (verify_token errado) |
| `502` | Upstream indisponível | `/auth/validate` (Keycloak offline após retries) |
| `5xx` | Erro interno | nunca deve acontecer; ver logs JSON |

---

## Rate limiting

Rate limits são aplicados pelo **Traefik** (não pela aplicação), via middlewares em `infra/traefik/config.d/dynamic.yml`:

| Rota | Middleware | Limite |
|------|-----------|--------|
| `/api/*` | `rate-limit-api` | 100 req/s (burst 50) por IP |
| `/webhooks/*` | `rate-limit-webhooks` | 500 req/s (burst 200) por IP |
| `/auth/validate` (via Traefik) | `rate-limit-forwardauth` | 200 req/s (burst 100) por IP |
| Endpoints Keycloak | `rate-limit-auth` + `rate-limit-token` | 20 req/s + 5 req/s |

Limites mais altos para webhooks acomodam picos de eventos de providers.

---

## Endpoints

### `GET /`

Rota raiz — sanity check.

**Request:**
```bash
curl -k https://api.localhost/
```

**Response `200`:**
```json
{ "message": "SaaS Campaigns API" }
```

---

### `GET /health`

Health check público (sem auth). Usado por load balancers e Docker healthcheck.

**Request:**
```bash
curl -k https://api.localhost/health
```

**Response `200`:**
```json
{ "status": "ok" }
```

**Notas:**
- Sempre retorna 200 se o processo Python está vivo.
- **Não** valida dependências (Redis, Postgres, Keycloak) — use `/metrics` ou health checks externos para isso.
- Docker healthcheck: `curl -sf http://localhost:8000/health || exit 1` (interval 15s, 5 retries).

---

### `GET /metrics`

Métricas Prometheus expostas por `prometheus-fastapi-instrumentator`.

**Request:**
```bash
curl -k https://api.localhost/metrics
```

**Response `200`:** (text/plain, formato Prometheus)
```
# HELP http_requests_total Total number of HTTP requests
# TYPE http_requests_total counter
http_requests_total{method="POST",handler="/auth/validate",status="2xx"} 1234.0
http_requests_total{method="POST",handler="/auth/validate",status="4xx"} 56.0
http_requests_total{method="POST",handler="/auth/validate",status="5xx"} 2.0
...
# HELP http_request_duration_seconds HTTP request latency
# TYPE http_request_duration_seconds histogram
http_request_duration_seconds_bucket{le="0.05",method="POST",handler="/auth/validate"} 800.0
...
```

**Métricas disponíveis:**

| Métrica | Tipo | Labels | Descrição |
|---------|------|--------|-----------|
| `http_requests_total` | counter | method, handler, status | Total de requests |
| `http_request_duration_seconds` | histogram | method, handler | Latência |
| `http_requests_inprogress` | gauge | method, handler | Requests em andamento |
| `http_request_exceptions_total` | counter | method, handler, exception | Exceções não tratadas |

**Configuração** (`app/main.py:101`): `should_group_status_codes=True`, `should_respect_env_var=True` (toggle via `ENABLE_METRICS`).

**Exemplo de scrape (Prometheus):**
```yaml
scrape_configs:
  - job_name: 'saas-campaigns-api'
    scheme: https
    static_configs:
      - targets: ['api.localhost:443']
    metrics_path: /metrics
    tls_config:
      insecure_skip_verify: true  # dev only
```

---

### `POST /auth/validate`

**Endpoint interno consumido pelo Traefik** (ForwardAuth). Não chame diretamente do frontend.

#### Fluxo

```
Traefik recebe request em /api/*
    │
    ▼
Traefik POST /auth/validate (com Authorization original)
    │
    ▼
[1] Cache Redis (sha256(token) → claims, TTL=exp-now)
    │ miss
    ▼
[2] verify_jwt_locally() — JWKS cacheado
    │ falha
    ▼
[3] Keycloak /token/introspect (com retries tenacity)
    │
    ▼
200 OK + headers X-Auth-*  →  Traefik libera
401                →  Traefik bloqueia
502                →  Traefik circuit-breaker
```

**Request:**
```http
POST /auth/validate HTTP/1.1
Host: api.localhost
Authorization: Bearer <token>
```

**Response `200` (sucesso):**
```http
HTTP/1.1 200 OK
X-Auth-User: alice
X-Auth-Roles: admin,user
X-Auth-Email: alice@example.com
X-Auth-Sub: 9f8e7d6c-5b4a-3210-...
X-Auth-Client: campaigns-frontend
Cache-Control: no-store
```

**Response `401` (token inválido/expirado):**
```http
HTTP/1.1 401 Unauthorized
Content-Length: 0
```

**Response `502` (Keycloak offline):**
```http
HTTP/1.1 502 Bad Gateway
Content-Length: 0
```

**Detalhes de implementação:** `app/auth.py:70-120`.

**Performance esperada:**

| Cenário | Latência p50 | Latência p99 |
|---------|--------------|--------------|
| Cache hit | < 1 ms | < 5 ms |
| JWT local verify | 2–5 ms | 15 ms |
| Keycloak introspect | 10–30 ms | 100 ms (após retry) |

---

### `POST /auth/login`

Login via e-mail + senha (Direct Access Grant em `campaigns-backend`).
Chamado pelo Next.js route handler `/api/auth/login` — **não** invocar
diretamente do browser (expõe tokens crus).

**Request:**
```http
POST /auth/login HTTP/1.1
Host: api.localhost
Content-Type: application/json

{ "email": "alice@example.com", "password": "minhasenhasegura123" }
```

**Response `200`:**
```json
{
  "ok": true,
  "expires_in": 300,
  "access_token": "eyJhbGciOiJSUzI1NiIs...",
  "refresh_token": "eyJhbGciOiJSUzI1NiIs...",
  "id_token": "eyJhbGciOiJSUzI1NiIs...",
  "token_type": "Bearer"
}
```

**Response `401`:**
```json
{ "detail": { "code": "invalid_credentials", "message": "invalid_credentials" } }
```

**Response `429`:** rate-limited pelo Keycloak.
**Response `503`:** Keycloak indisponível.

**Notas de segurança:**
- O backend **NUNCA** loga a senha (assertido em `tests/test_credentials.py`).
- A senha é validada no servidor contra o Keycloak via `grant_type=password`.
- Tokens são entregues ao Next.js (server-to-server) que os criptografa
  em cookie `campaigns_session` (jose HS256, HttpOnly, SameSite=Lax).
- O browser **nunca** vê o `access_token` cru.
- Rate-limit adicional no edge: `rate-limit-auth-login` (5 req/min/IP, burst 2).

---

### `POST /auth/register`

Cria um novo usuário no Keycloak e dispara e-mail de
`VERIFY_EMAIL + UPDATE_PASSWORD`. Sem senha no body — ela é definida
quando o usuário clica no link do e-mail.

**Request:**
```http
POST /auth/register HTTP/1.1
Content-Type: application/json

{ "email": "novo@example.com", "name": "Novo Usuário" }
```

**Response `201`:**
```json
{ "ok": true, "user_id": "9f8e7d6c-5b4a-3210-fedcba987654" }
```

**Response `409`:**
```json
{ "detail": { "code": "email_in_use", "message": "email_in_use" } }
```

**Response `422`:** Pydantic rejeita (email inválido, name fora de 1..80 chars).
**Response `502`:** Keycloak Admin API offline.

**Fluxo subsequente:**
1. Backend usa o `service-account-campaigns-backend` (papel
   `realm-management:manage-users`) para `POST /admin/realms/campaigns/users`.
2. Em seguida chama `PUT /admin/.../users/{id}/execute-actions-email`
   com `["VERIFY_EMAIL","UPDATE_PASSWORD"]` e `lifespan=3600`.
3. O Keycloak envia o e-mail via SMTP (Mailpit em dev).
4. O usuário clica no link, confirma o e-mail, define a senha, e é
   redirecionado para a tela de login.

---

### `POST /auth/forgot-password`

Dispara e-mail de `UPDATE_PASSWORD` se o usuário existir. **Sempre**
retorna `204 No Content` — a existência (ou não) do e-mail nunca é
revelada.

**Request:**
```http
POST /auth/forgot-password HTTP/1.1
Content-Type: application/json

{ "email": "alice@example.com" }
```

**Response `204`:** (sucesso ou usuário inexistente — indistinguível)
**Response `422`:** Pydantic rejeita (email inválido).

**Notas:**
- O endpoint **não** propaga status do Keycloak ao cliente (503 → 204).
- Erros são logados server-side em `app/routers/credentials.py:forgot_password`.
- `lifespan=1800` (link expira em 30 min).
- Rate-limit no edge: `rate-limit-auth-write` (3 req/min/IP, burst 1).

---

### `GET /webhooks/meta/verify`

Handshake inicial que o Meta executa ao configurar um webhook. Retorna o `hub.challenge`.

**Request:**
```http
GET /webhooks/meta/verify?hub.mode=subscribe&hub.verify_token=<your_token>&hub.challenge=1234567
```

**Response `200`:** (body = challenge como inteiro)
```json
1234567
```

**Response `400`:** `hub.mode` diferente de `subscribe`
**Response `403`:** `hub.verify_token` não confere com `META_VERIFY_TOKEN`

**Validação:** `hmac.compare_digest()` (constant-time) contra `META_VERIFY_TOKEN`.

---

### `POST /webhooks/meta/whatsapp`

Recebe eventos do WhatsApp Cloud API (mensagens, status, etc.).

**Request:**
```http
POST /webhooks/meta/whatsapp HTTP/1.1
Content-Type: application/json
X-Hub-Signature-256: sha256=<hmac_sha256(META_APP_SECRET, body)>

{
  "object": "whatsapp_business_account",
  "entry": [
    {
      "id": "...",
      "changes": [
        {
          "field": "messages",
          "value": {
            "messaging_product": "whatsapp",
            "metadata": {...},
            "messages": [...],
            "statuses": [...]
          }
        }
      ]
    }
  ]
}
```

**Validação:**
- Header `X-Hub-Signature-256: sha256=<hex_digest>`
- Calcula `HMAC-SHA256(META_APP_SECRET, body)` e compara com `hmac.compare_digest`
- Comparação constant-time

**Response `200`:**
```json
{ "status": "ok" }
```

**Response `401`:** assinatura ausente ou inválida.

**TODO atual:** validação OK, mas o body não é enfileirado para processamento. Próximo passo: `process_meta_message.delay(body.decode())`.

---

### `POST /webhooks/telegram`

Recebe updates do Telegram Bot API.

**Request:**
```http
POST /webhooks/telegram HTTP/1.1
Content-Type: application/json
X-Telegram-Bot-Api-Secret-Token: <TELEGRAM_WEBHOOK_SECRET>

{
  "update_id": 123456789,
  "message": {
    "message_id": 1,
    "from": {...},
    "chat": {...},
    "text": "Hello"
  }
}
```

**Validação:**
- Header `X-Telegram-Bot-Api-Secret-Token` deve casar com `TELEGRAM_WEBHOOK_SECRET` via `hmac.compare_digest`.

**Response `200`:** `{"status": "ok"}`
**Response `401`:** secret token inválido.

**Configuração no Telegram:** defina o secret token ao registrar o webhook via `setWebhook`:
```bash
curl -F "url=https://api.localhost/webhooks/telegram" \
     -F "secret_token=<TELEGRAM_WEBHOOK_SECRET>" \
     "https://api.telegram.org/bot<TOKEN>/setWebhook"
```

---

### `POST /webhooks/wa-unofficial`

Recebe eventos da API WA Unofficial.

**Request:**
```http
POST /webhooks/wa-unofficial HTTP/1.1
Content-Type: application/json
Authorization: Bearer <WA_UNOFFICIAL_API_TOKEN>

{ "event": "message", "data": {...} }
```

**Validação:**
- Header `Authorization: Bearer <token>` comparado com `WA_UNOFFICIAL_API_TOKEN` via `hmac.compare_digest`.

**Response `200`:** `{"status": "ok"}`
**Response `401`:** token inválido ou ausente.

---

## Headers propagados (X-Auth-*)

Quando `/auth/validate` retorna 200, o Traefik propaga estes headers para o backend real:

| Header | Origem | Exemplo |
|--------|--------|---------|
| `X-Auth-User` | `preferred_username` (JWT) ou `username` (introspect) ou `sub` | `alice` |
| `X-Auth-Roles` | `realm_access.roles` (CSV) | `admin,user,campaign-manager` |
| `X-Auth-Email` | `email` claim | `alice@example.com` |
| `X-Auth-Sub` | `sub` (UUID do usuário) | `9f8e7d6c-5b4a-...` |
| `X-Auth-Client` | `client_id` (introspect) ou `azp` (JWT) | `campaigns-frontend` |

**Uso no backend:**

```python
from fastapi import Request, Depends

async def get_current_user(request: Request) -> dict:
    return {
        "username": request.headers.get("X-Auth-User"),
        "email": request.headers.get("X-Auth-Email"),
        "sub": request.headers.get("X-Auth-Sub"),
        "client": request.headers.get("X-Auth-Client"),
        "roles": (request.headers.get("X-Auth-Roles") or "").split(","),
    }


@router.get("/api/me")
async def me(user: dict = Depends(get_current_user)):
    return user
```

**⚠️ Segurança:** esses headers só são confiáveis porque vêm do Traefik (rede interna). Não exponha o backend diretamente à internet.

---

## Exemplos SDK

### cURL

```bash
# ForwardAuth (não chamar diretamente — só para teste)
curl -k -X POST https://api.localhost/auth/validate \
     -H "Authorization: Bearer $TOKEN"

# Webhook Meta (testando assinatura)
BODY='{"entry":[]}'
SIG="sha256=$(echo -n "$BODY" | openssl dgst -sha256 -hmac "$META_APP_SECRET" -hex | cut -d' ' -f2)"
curl -k -X POST https://api.localhost/webhooks/meta/whatsapp \
     -H "Content-Type: application/json" \
     -H "X-Hub-Signature-256: $SIG" \
     -d "$BODY"

# Métricas
curl -k https://api.localhost/metrics | head -20
```

### Python (httpx)

```python
import httpx

API = "https://api.localhost"

# Validar token (uso interno / debug)
async with httpx.AsyncClient(verify=False) as client:
    resp = await client.post(
        f"{API}/auth/validate",
        headers={"Authorization": f"Bearer {token}"},
    )
    if resp.status_code == 200:
        user = resp.headers["X-Auth-User"]
        roles = resp.headers["X-Auth-Roles"].split(",")
        print(f"User: {user}, Roles: {roles}")

# Health
async with httpx.AsyncClient() as client:
    health = await client.get(f"{API}/health")
    print(health.json())
```

### TypeScript (fetch)

```typescript
const API = "https://api.localhost";

// Chamar endpoint protegido (após Traefik validar o token)
const resp = await fetch(`${API}/api/campaigns`, {
  headers: {
    Authorization: `Bearer ${accessToken}`,
  },
});
if (!resp.ok) {
  if (resp.status === 401) throw new Error("Não autorizado");
  throw new Error(`API error: ${resp.status}`);
}
const campaigns = await resp.json();
```

---

## Veja também

- [architecture.md](architecture.md) — fluxos, decisões, diagramas
- [runbook.md](runbook.md) — troubleshooting e procedimentos
- [onboarding.md](onboarding.md) — setup do ambiente dev
