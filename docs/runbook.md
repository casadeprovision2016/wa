# Runbook — SaaS Campaigns Platform

Procedimentos operacionais para incidentes e manutenção.

---

## Sumário

1. [Arquitetura](#arquitetura)
2. [Deploy](#deploy)
3. [Incident response](#incident-response)
4. [Endpoint troubleshooting](#endpoint-troubleshooting)
5. [Backup & Restore](#backup--restore)
6. [Rotação de secrets](#rotação-de-secrets)
7. [Scaling](#scaling)
8. [Troubleshooting comum](#troubleshooting-comum)

---

## Arquitetura

```
                     ┌──────────────┐
                     │   Internet   │
                     └──────┬───────┘
                            │
                     ┌──────▼───────┐
                     │   Traefik    │  v3.7 (TLS, OIDC, rate-limit, metrics)
                     │  :80, :443   │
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
                       │   Celery     │
                       │   Workers    │
                       └──────┬───────┘
                              │
                       ┌──────▼───────┐
                       │  Postgres   │
                       │     App     │
                       └─────────────┘
```

---

## Deploy

### Pré-requisitos

- Docker 24+ com Compose v2
- Bun 1.1+ (dev local de frontend)
- Poetry 2.1+ (dev local de backend)
- OpenSSL (geração de secrets)

### Primeiro deploy

```bash
# 1. Clonar
git clone <repo> && cd wa

# 2. Gerar secrets
cd infra
FORCE=1 bash scripts/init-secrets.sh

# 3. Configurar .env (copiar do example)
cp .env.example .env
# Editar .env — apenas variáveis públicas (domínios, e-mail ACME)

# 4. Subir
make up

# 5. Verificar
make logs
curl -k https://api.localhost/health
```

### Atualizações

```bash
# Pull novo código
git pull

# Rebuild imagens
make up --build

# Acompanhar logs
make logs backend
```

---

## Incident Response

### Keycloak indisponível

**Sintomas:** `502 Bad Gateway` em todas as rotas autenticadas.

**Diagnóstico:**
```bash
make logs keycloak
docker compose -f infra/docker-compose.yml exec keycloak /opt/keycloak/bin/kc.sh status
```

**Mitigação:**
1. Reiniciar: `docker compose -f infra/docker-compose.yml restart keycloak`
2. Se DB corrompido: ver [Restore](#backup--restore)
3. Cache local: 30s no Redis; após isso, requisições voltam ao normal

### Redis indisponível

**Sintomas:** Workers não processam, `/auth/validate` retorna 502.

**Diagnóstico:**
```bash
docker compose -f infra/docker-compose.yml exec redis redis-cli ping
```

**Mitigação:**
1. Verificar memória: `redis-cli info memory`
2. Reiniciar: `docker compose -f infra/docker-compose.yml restart redis`
3. AOF recovery automático no boot

### Backend lento / 504

**Sintomas:** Timeouts em chamadas API.

**Diagnóstico:**
```bash
# Verificar métricas
curl -k https://api.localhost:8080/metrics | grep http_request_duration

# Logs
make logs backend --tail=200
```

**Mitigação:**
1. Scale workers: ver [Scaling](#scaling)
2. Verificar circuit-breaker Traefik: `https://traefik.localhost/dashboard/`
3. Se Keycloak for o gargalo, considerar cache de introspecção mais agressivo (AUTH_CACHE_TTL_SECONDS)

---

## Endpoint troubleshooting

### `/auth/validate` retornando 401 (token válido)

**Sintomas:** usuários autenticados recebem 401 em rotas que deveriam funcionar.

**Diagnóstico:**
```bash
# 1. Validar token diretamente
TOKEN="<access_token>"
curl -k -X POST https://api.localhost/auth/validate \
  -H "Authorization: Bearer $TOKEN" -v

# 2. Decodificar JWT (sem verificar assinatura) — ver exp/aud/iss
echo "$TOKEN" | cut -d. -f2 | base64 -d 2>/dev/null | jq

# 3. Verificar se Keycloak está respondendo
curl -k https://auth.localhost/realms/campaigns/.well-known/openid-configuration
```

**Causas comuns:**

| Causa | Como identificar | Solução |
|-------|------------------|---------|
| Token expirado | `exp` no passado | Renovar token (refresh flow) |
| `aud` incorreto | claim `aud` não bate com `KC_EXPECTED_AUDIENCE` | Ajustar env ou claim do Keycloak |
| `iss` incorreto | claim `iss` não bate com `OIDC_ISSUER_URL` | Verificar env var |
| JWKS não tem a chave | Logs `Falha ao carregar JWKS` | Reiniciar backend; cache_keys=True |
| Cache Redis retornando stale | TTL longo | `redis-cli FLUSHDB` em `auth:token:*` |

**Mitigação imediata:**
```bash
# Limpar cache de tokens
docker compose -f infra/docker-compose.yml exec redis \
  redis-cli --scan --pattern 'auth:token:*' | xargs -r -n100 redis-cli DEL
```

---

### `/webhooks/meta/whatsapp` retornando 401

**Sintomas:** Meta reporta falha de webhook nos logs do app.

**Diagnóstico:**
```bash
# 1. Verificar logs do backend
make logs backend | grep -i "meta webhook"

# 2. Testar manualmente com assinatura válida
BODY='{"object":"whatsapp_business_account","entry":[]}'
SECRET=$(cat infra/secrets/meta_app_secret.txt)
SIG="sha256=$(echo -n "$BODY" | openssl dgst -sha256 -hmac "$SECRET" -hex | cut -d' ' -f2)"
curl -k -X POST https://api.localhost/webhooks/meta/whatsapp \
  -H "Content-Type: application/json" \
  -H "X-Hub-Signature-256: $SIG" \
  -d "$BODY" -v
```

**Causas comuns:**

| Causa | Solução |
|-------|---------|
| `META_APP_SECRET` errado | Verificar `infra/secrets/meta_app_secret.txt` vs Meta dashboard |
| Body lido antes da validação (em dev) | `app/routers/webhooks.py:106` lê `body` antes de verificar — ordem está correta |
| Carriage return / encoding | Meta envia `\r\n`; usar `body.decode()` exato |
| Retry exponencial do Meta | Já implementado no Meta; 401 persistente significa secret errado |

---

### `/webhooks/telegram` retornando 401

**Diagnóstico:**
```bash
# Verificar secret
SECRET=$(cat infra/secrets/telegram_webhook_secret.txt)
echo "Secret esperado: $SECRET"

# Re-registrar webhook com secret correto
BOT_TOKEN=$(cat infra/secrets/telegram_bot_token.txt)
curl -F "url=https://api.localhost/webhooks/telegram" \
     -F "secret_token=$SECRET" \
     "https://api.telegram.org/bot$BOT_TOKEN/setWebhook"

# Verificar info do webhook
curl "https://api.telegram.org/bot$BOT_TOKEN/getWebhookInfo" | jq
```

**Causas comuns:**
- `TELEGRAM_WEBHOOK_SECRET` não foi setado ao registrar webhook
- Secret rotacionado mas webhook não foi re-registrado

---

### `/webhooks/wa-unofficial` retornando 401

**Diagnóstico:**
```bash
# Verificar token
TOKEN=$(cat infra/secrets/wa_unofficial_token.txt)
echo "Token: $TOKEN"

# Testar
curl -k -X POST https://api.localhost/webhooks/wa-unofficial \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"event":"test"}' -v
```

---

### `/metrics` não retorna dados

**Sintomas:** Prometheus scrape falha ou retorna vazio.

**Diagnóstico:**
```bash
# Verificar se o endpoint responde
curl -k https://api.localhost/metrics | head

# Verificar se Instrumentator foi exposto
docker compose -f infra/docker-compose.yml exec backend \
  curl -s http://localhost:8000/metrics | head

# Logs
make logs backend | grep -i "metrics"
```

**Causas comuns:**
- `ENABLE_METRICS=false` no env (Instrumentator respeita essa var)
- Container exposto apenas em `8000` mas Traefik não tem router para `/metrics` (no app: rota é pública; no Traefik: precisa label de router)
- Prometheus scrape config errado (`metrics_path`, scheme, tls)

---

### Latência alta em `/auth/validate`

**Sintomas:** p99 > 100ms, timeouts em chamadas API.

**Diagnóstico:**
```bash
# 1. Verificar qual tier está sendo usado
make logs backend | grep -E "cache|jwt verified|falling back" | tail -20

# 2. Verificar latência do Redis
docker compose -f infra/docker-compose.yml exec redis \
  redis-cli --latency-history -i 5

# 3. Verificar latência do Keycloak
time curl -k -X POST https://auth.localhost/realms/campaigns/protocol/openid-connect/token/introspect \
  -d "token=test" --user campaigns-backend:test-secret
```

**Ações por tier:**

| Tier dominante | Latência | Ação |
|----------------|----------|------|
| Cache hit | < 5ms | Normal. Se degradou, ver Redis. |
| JWT local | 5-15ms | Normal. JWKS refresh ainda não disparou. |
| Introspect | 30-100ms | Aumentar `AUTH_CACHE_TTL_SECONDS` (atualmente 30) |

**Mitigação rápida:**
```bash
# Aumentar TTL do cache temporariamente
docker compose -f infra/docker-compose.yml stop backend
# Editar .env: AUTH_CACHE_TTL_SECONDS=300
docker compose -f infra/docker-compose.yml up -d backend
```

---

## Backup & Restore

### Postgres (app + keycloak)

```bash
# Backup
docker compose -f infra/docker-compose.yml exec -T postgres-app \
  pg_dump -U campaigns_user campaigns | gzip > backup_app_$(date +%Y%m%d).sql.gz

docker compose -f infra/docker-compose.yml exec -T postgres-keycloak \
  pg_dump -U keycloak_user keycloak | gzip > backup_kc_$(date +%Y%m%d).sql.gz

# Restore
gunzip -c backup_app_YYYYMMDD.sql.gz | \
  docker compose -f infra/docker-compose.yml exec -T postgres-app \
  psql -U campaigns_user -d campaigns
```

**Frequência recomendada:** diário, retenção 30 dias.

### Redis (opcional)

Redis é cache volátil — backup não é necessário. Em caso de perda, recria vazio.

---

## Rotação de secrets

```bash
# 1. Gerar novos secrets
cd infra
FORCE=1 bash scripts/init-secrets.sh

# 2. Reiniciar serviços (apenas os que usam o secret rotacionado)
docker compose -f infra/docker-compose.yml restart backend campaign-worker

# Para Keycloak, o realm precisa ser reimportado:
docker compose -f infra/docker-compose.yml restart keycloak
```

**Frequência:** 90 dias (compliance).

**Importante:** rotacionar `kc_client_secret` requer atualizar o `clientSecret` no realm JSON antes de reimportar.

---

## Scaling

### Workers (horizontal)

```bash
docker compose -f infra/docker-compose.yml up -d --scale campaign-worker=4
```

Recomendado: 1 worker por 2 vCPU.

### Backend (horizontal)

```bash
docker compose -f infra/docker-compose.yml up -d --scale backend=2
```

Traefik balanceia automaticamente.

### Redis (vertical)

Ajustar `REDIS_MAXMEMORY` no `.env` e reiniciar o serviço.

---

## Troubleshooting Comum

### `ForwardAuth: 401` em rotas autenticadas

1. Verificar se o token está sendo enviado: `Authorization: Bearer <token>`
2. Verificar expiração: decodificar JWT em https://jwt.io
3. Verificar se Keycloak está respondendo: `curl http://keycloak:8080/realms/campaigns`
4. Limpar cache Redis: `docker compose exec redis redis-cli FLUSHDB`

### Webhook Meta retornando 401

1. Verificar `META_APP_SECRET` no `.env`/secret
2. Testar com `curl -H "X-Hub-Signature-256: sha256=..."` — ver teste em `tests/test_webhooks.py`
3. Conferir se Meta está realmente assinando (logs do provider)

### Celery tasks não processam

```bash
# Inspecionar filas
docker compose -f infra/docker-compose.yml exec redis redis-cli LLEN celery

# Ping nos workers
docker compose -f infra/docker-compose.yml exec campaign-worker \
  celery -A app.worker.celery_app inspect ping

# Ver tasks ativas
docker compose -f infra/docker-compose.yml exec campaign-worker \
  celery -A app.worker.celery_app inspect active
```

### `make up` falha com "network not found"

```bash
make destroy
make up
```

---

## Contatos

- **SRE on-call:** sre@cotai-eus.example
- **Escalação Keycloak:** auth-team@cotai-eus.example
- **Slack:** #saas-campaigns-ops

---

## Referências

- [Traefik v3 docs](https://doc.traefik.io/traefik/v3.7/)
- [Keycloak 26 docs](https://www.keycloak.org/docs/26.6/)
- [FastAPI lifespan](https://fastapi.tiangolo.com/advanced/events/)
- [OpenTelemetry Python](https://opentelemetry.io/docs/languages/python/)
- [Meta webhook verification](https://developers.facebook.com/docs/graph-api/webhooks/getting-started)
- [Telegram Bot API: setWebhook](https://core.telegram.org/bots/api#setwebhook)

## Veja também

- [api-reference.md](api-reference.md) — referência completa de cada endpoint
- [architecture.md](architecture.md) — fluxos e decisões
- [onboarding.md](onboarding.md) — setup de dev para novos membros
