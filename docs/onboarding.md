# Onboarding — Novos Desenvolvedores

Bem-vindo à equipe SaaS Campaigns. Este guia leva você do zero ao primeiro PR em ~1 hora.

---

## Índice

- [Visão geral em 5 minutos](#visão-geral-em-5-minutos)
- [Quem perguntar sobre o quê](#quem-perguntar-sobre-o-quê)
- [Setup do ambiente local](#setup-do-ambiente-local)
- [Conhecendo o código](#conhecendo-o-código)
- [Tarefas comuns](#tarefas-comuns)
- [Workflow de contribuição](#workflow-de-contribuição)
- [Conceitos importantes](#conceitos-importantes)
- [Armadilhas comuns](#armadilhas-comuns)

---

## Visão geral em 5 minutos

A plataforma tem 3 domínios:

| Domínio | Stack | Para que serve |
|---------|-------|----------------|
| **Frontend** | Next.js 16 + React 19 (Bun) | UI web para operadores |
| **Backend** | FastAPI + Celery (Python 3.12) | API REST + workers async |
| **Infra** | Docker Compose, Traefik, Keycloak, Postgres, Redis | orquestração, IAM, persistência |

**O backend é o coração da plataforma.** Tudo que envolve validação, autorização, integrações com Meta/Telegram/WA passa por ele.

**Comece pelo [`architecture.md`](architecture.md)** — 10 minutos de leitura, diagramas incluídos.

---

## Quem perguntar sobre o quê

| Área | Pessoa/Canal | Para quê |
|------|--------------|----------|
| Backend FastAPI, auth, webhooks | time-backend | dúvidas de código, design |
| Frontend Next.js, UI/UX | time-frontend | componentes, fluxos |
| Infra, deploy, Keycloak, Traefik | time-devops | docker, secrets, TLS |
| Segurança, IAM, OIDC | auth-team | RBAC, federation, MFA |
| Operação, incidentes, runbook | sre@cotai-eus.example / Slack #saas-campaigns-ops | quando algo quebra |

> **Não sabe a quem perguntar?** Pergunte no canal geral primeiro. Alguém vai redirecionar.

---

## Setup do ambiente local

### Pré-requisitos

| Tool | Versão | Para quê |
|------|--------|----------|
| Python | 3.12 | Backend |
| Poetry | 2.1+ | Deps Python |
| Bun | 1.1+ | Frontend |
| Docker | 24+ | Stack completa (Keycloak, Postgres, Redis) |
| Make | — | Atalhos |
| openssl | — | Gerar secrets |
| mkcert | opcional | Cert TLS local sem warnings |

### 1. Clonar e configurar

```bash
git clone git@github.com:cotai-eus/wa.git
cd wa

# Subir stack completa (Postgres, Redis, Keycloak, Traefik, backend, frontend)
cd infra
make init           # gera secrets + .env
make up             # docker compose up
```

**Verificação:**

```bash
# Keycloak
curl -k https://auth.localhost/realms/campaigns/.well-known/openid-configuration

# Backend health
curl -k https://api.localhost/health

# Frontend
curl -k -I https://app.localhost
```

### 2. Configurar Keycloak

```bash
# Acessar admin (senha em infra/secrets/kc_admin_password.txt)
open https://auth.localhost

# Realm "campaigns" já vem importado. Verificar:
# - Client "campaigns-frontend" (public, PKCE, redirect: https://app.localhost/*)
# - Client "campaigns-backend" (confidential, Service Accounts ON)
# - User "admin" (senha em kc_admin_password.txt) tem role "admin"
```

### 3. Backend em modo dev (hot-reload)

```bash
# Parar o backend do compose (vamos rodar local)
cd ../infra
docker compose stop backend campaign-worker

# Rodar backend com reload
cd ../apps/api
poetry install
poetry run uvicorn app.main:app --reload --port 8000

# Rodar worker Celery (em outro terminal)
poetry run celery -A app.worker.celery_app worker \
  --loglevel=info --queues=campaigns,notifications --concurrency=4
```

**Verificação:**

```bash
# Health
curl http://localhost:8000/health
# {"status":"ok"}

# Métricas
curl http://localhost:8000/metrics | head

# OpenAPI UI
open http://localhost:8000/docs
```

### 4. Frontend em modo dev

```bash
cd apps/app
bun install
bun dev
# Acessa em http://localhost:3000
```

### 5. IDE

**VSCode** (recomendado):
- Extensões: Python, Pylance, Ruff, Docker, Even Better TOML, YAML
- Workspace settings em `.vscode/settings.json` (criar se necessário):
  ```json
  {
    "python.analysis.autoImportCompletions": true,
    "ruff.enable": true,
    "[python]": { "editor.defaultFormatter": "ms-python.black-formatter" }
  }
  ```

**PyCharm**:
- Marcar `apps/api` como Sources Root
- Configurar Python interpreter = Poetry env
- Habilitar Ruff plugin

---

## Conhecendo o código

### Top 5 arquivos que todo dev precisa ler

1. **`apps/api/app/main.py`** — entrypoint, lifespan, métricas
2. **`apps/api/app/auth.py`** — coração da autenticação (3-tier cache)
3. **`apps/api/app/routers/webhooks.py`** — handlers de webhook
4. **`infra/traefik/config.d/dynamic.yml`** — middlewares, rate limits
5. **`infra/docker-compose.yml`** — topologia de serviços

### Onde encontrar X

| Se você quer... | Olhe em... |
|-----------------|-----------|
| Adicionar endpoint | `apps/api/app/routers/` (criar novo router) |
| Adicionar tarefa async | `apps/api/app/worker/` + `celery_app.py` |
| Adicionar variável de env | `apps/api/app/config.py:Settings` |
| Mudar autenticação | `apps/api/app/auth.py` + `jwt_utils.py` |
| Adicionar middleware Traefik | `infra/traefik/config.d/dynamic.yml` |
| Adicionar serviço | `infra/docker-compose.yml` |
| Adicionar secret | `infra/scripts/init-secrets.sh` + `infra/secrets/` |
| Ver métricas | `https://traefik.localhost:8080/metrics` (autenticar) |

---

## Tarefas comuns

### Adicionar uma nova rota

```bash
# 1. Criar router
touch apps/api/app/routers/campaigns.py
```

```python
# apps/api/app/routers/campaigns.py
from fastapi import APIRouter, Request

router = APIRouter(prefix="/api/campaigns", tags=["campaigns"])


@router.get("")
async def list_campaigns(request: Request):
    return {
        "user": request.headers.get("X-Auth-User"),
        "campaigns": [],  # TODO
    }
```

```python
# 2. Registrar em main.py
from app.routers import auth, webhooks, campaigns  # adicionar
app.include_router(campaigns.router)
```

```bash
# 3. Testar
poetry run pytest tests/test_campaigns.py -v
```

### Adicionar uma tarefa Celery

```python
# apps/api/app/worker/tasks.py
from app.worker.celery_app import celery_app

@celery_app.task(name="send_campaign_message")
def send_campaign_message(campaign_id: str, message: str):
    # ... lógica
    return {"campaign_id": campaign_id, "status": "sent"}
```

```bash
# Testar localmente
poetry run celery -A app.worker.celery_app worker -l info
poetry run python -c "
from app.worker.tasks import send_campaign_message
result = send_campaign_message.delay('camp-1', 'hello')
print(result.get(timeout=10))
"
```

### Adicionar um novo secret

```bash
# 1. Adicionar ao script de geração
# infra/scripts/init-secrets.sh
generate meu_novo_secret 32

# 2. Adicionar ao docker-compose.yml
secrets:
  meu_novo_secret:
    file: ./secrets/meu_novo_secret.txt

services:
  backend:
    secrets:
      - meu_novo_secret

# 3. Adicionar leitura no app
# apps/api/app/config.py
MEU_NOVO_SECRET: str = _read_secret("MEU_NOVO_SECRET", "")

# 4. Gerar o secret
cd infra && FORCE=1 bash scripts/init-secrets.sh
```

### Ver logs estruturados

```bash
# Logs do backend em JSON
make logs backend | jq

# Filtrar por level
make logs backend | jq 'select(.level == "error")'

# Filtrar por evento
make logs backend | jq 'select(.event | contains("webhook"))'
```

---

## Workflow de contribuição

### Git flow

```
main            ← produção (protegida)
  └─ develop    ← integração (protegida)
      └─ feat/minha-feature
      └─ fix/bug-xyz
```

### Antes de abrir PR

```bash
# Rodar localmente
cd apps/api
poetry run pytest              # 22 testes devem passar
poetry run ruff check .        # sem warnings
poetry run black --check .     # format OK
poetry run isort --check .     # imports OK

# Validar compose
cd ../../infra
make validate                  # 66 checks OK
```

### Template de PR

```markdown
## O que
Descrição de 1-2 frases do que muda.

## Por que
Contexto/motivação. Link para issue se houver.

## Como testar
- [ ] Passo 1
- [ ] Passo 2

## Checklist
- [ ] Testes adicionados
- [ ] Lint + format passando
- [ ] `make validate` OK
- [ ] Docs atualizadas (se aplicável)
```

---

## Conceitos importantes

### ForwardAuth (não confundir com Authorization header)

O Traefik faz `POST /auth/validate` (ForwardAuth) **antes** de repassar a requisição ao backend. O backend valida o token e retorna 200 + headers `X-Auth-*` ou 401.

**Implicação:** se você está adicionando um endpoint e ele precisa de auth, basta colocá-lo atrás da chain `oidc-protected-chain` no Traefik. Você não precisa validar JWT no seu código.

### Headers X-Auth-* são confiáveis

Quando o backend recebe uma requisição, os headers `X-Auth-User`, `X-Auth-Roles` etc. vêm do Traefik (rede interna). Você pode confiar neles.

```python
@router.get("/api/me")
async def me(request: Request):
    # Não precisa validar JWT aqui — Traefik já fez
    return {
        "user": request.headers.get("X-Auth-User"),
        "roles": request.headers.get("X-Auth-Roles", "").split(","),
    }
```

### Verificação JWT local (não bate no Keycloak)

`app/auth.py:verify_jwt_locally()` valida a assinatura do JWT usando o JWKS público do Keycloak. **Não** chama `/introspect` a cada request (esse era o problema antigo). Veja `jwt_utils.py` para detalhes.

### Docker secrets vs env vars

- **Em dev:** pode usar env vars simples.
- **Em prod:** sempre use `*_FILE` (Docker secrets montados em `/run/secrets/`).

A função `Settings._read_secret()` em `app/config.py` prioriza `*_FILE`.

---

## Armadilhas comuns

### 1. `pool` warnings do httpx

O client httpx tem limite de conexões (100). Se você ver `httpx.PoolTimeout`, é porque está vazando clients. Sempre use o client global via `get_http_client()`.

### 2. Redis offline = 502

Se o Redis está offline, `/auth/validate` ainda funciona (cai pra introspecção). Mas **latência sobe**. Configure alertas em `redis_ping_latency`.

### 3. JWKS não renova em runtime

`jwks_background_refresh()` roda a cada 6h. Se você rotacionar chaves do Keycloak, **espere 6h** ou reinicie o backend.

### 4. `*_FILE` vs `*` — ordem importa

```python
# ERRADO — usa sempre o env var direto
SECRET_KEY: str = os.getenv("SECRET_KEY", "")

# CERTO — prioriza _FILE
SECRET_KEY: str = _read_secret("SECRET_KEY", "")
```

### 5. Webhooks precisam de assinatura válida

Testar webhook sem assinatura → sempre 401. Para testes locais, gere a assinatura:

```python
import hmac, hashlib
body = b'{"entry":[]}'
sig = "sha256=" + hmac.new(META_APP_SECRET.encode(), body, hashlib.sha256).hexdigest()
```

### 6. `poetry install` no Python errado

Sempre use `poetry env use python3.12` antes de `poetry install`. O pyproject exige 3.12.

### 7. Mailpit captura todos os e-mails em dev

Quando você registra um novo usuário ou dispara `forgot-password`, o
Keycloak envia o e-mail via SMTP para o container **Mailpit** (porta
1025 SMTP, 8025 web UI). **Nenhum e-mail real sai** — abra
`https://mail.localhost` no browser para inspecionar.

O container é configurado em `infra/docker-compose.yml` e exposto pelo
Traefik no host `mail.${BASE_DOMAIN}`. Use `make mail` para abrir
diretamente.

```bash
make mail    # abre https://mail.localhost
```

Em prod, troque o bloco `smtpServer` no realm JSON pelo seu provedor
real (SES, Postmark, Mailgun) — o resto da configuração é
transparente.

### 8. Senha tem mínimo de 12 caracteres (e só)

Não aceitamos `P@ssw0rd1!`. Política única: **comprimento ≥ 12**. NIST
800-63B diz que composição (maiúscula + minúscula + dígito + símbolo) é
**menos** seguro que comprimento, porque força o usuário a padrões
previsíveis. O medidor de força no front é puramente visual.

### 9. `make validate` mostra 1 falha

Se rodar `make validate` e ver falha em "httpx ausente em requirements", rode:
```bash
cd apps/api && poetry export -f requirements.txt --output requirements.txt --without-hashes
```

---

## Próximos passos

1. **Ler [`architecture.md`](architecture.md)** — 10 min
2. **Roda a stack local** com `make up` — 15 min
3. **Fazer uma mudança trivial** (ex: adicionar uma rota `/api/ping`) — 30 min
4. **Rodar os testes** — 5 min
5. **Abrir um PR de teste** — 15 min

Bem-vindo ao time! 🚀
