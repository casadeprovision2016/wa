# Docker Secrets — SaaS Campaigns Platform

Este diretório contém os 13 secrets consumidos pela stack via Docker secrets.
**Nunca commite arquivos `*.txt` aqui** — estão no `.gitignore`.

## Tabela de secrets

| Secret                  | Hex bytes | Montado em                                  | Env var consumida                    |
|-------------------------|-----------|---------------------------------------------|--------------------------------------|
| `app_db_password`       | 24        | `postgres-app`                              | `POSTGRES_PASSWORD_FILE`             |
| `kc_db_password`        | 24        | `postgres-keycloak`                         | `POSTGRES_PASSWORD_FILE`             |
| `kc_admin_password`     | 24        | `keycloak` (entrypoint)                     | `KC_BOOTSTRAP_ADMIN_PASSWORD`        |
| `kc_client_secret`      | 24        | `backend`                                   | `KEYCLOAK_CLIENT_SECRET_FILE`        |
| `backend_secret_key`    | 48        | `backend`, `campaign-worker`                | `SECRET_KEY_FILE`                    |
| `redis_password`        | 24        | `traefik`, `redis`, `backend`, `worker`     | `REDIS_PASSWORD_FILE`                |
| `meta_app_secret`       | 24        | `backend`                                   | `META_APP_SECRET_FILE`               |
| `meta_verify_token`     | 16        | `backend`                                   | `META_VERIFY_TOKEN_FILE`             |
| `meta_whatsapp_token`   | 32        | `backend`, `campaign-worker`                | `META_WHATSAPP_ACCESS_TOKEN_FILE`    |
| `telegram_bot_token`    | 32        | `backend`, `campaign-worker`                | `TELEGRAM_BOT_TOKEN_FILE`            |
| `telegram_webhook_secret` | 24      | `backend`                                   | `TELEGRAM_WEBHOOK_SECRET_FILE`       |
| `wa_unofficial_token`   | 24        | `backend`, `campaign-worker`                | `WA_UNOFFICIAL_API_TOKEN_FILE`       |
| `oauth_state_secret`    | 32        | `backend`                                   | `OAUTH_STATE_SECRET_FILE`            |

Os valores são `openssl rand -hex <bytes>` → string ASCII hex (sem caracteres
especiais). Cada arquivo fica com permissões `600`.

## Como gerar (dev)

```bash
make secrets-init           # idempotente — pula arquivos existentes
FORCE=1 make secrets-init   # regenera TUDO (invalida tokens persistidos)
```

Ou diretamente:

```bash
bash infra/scripts/init-secrets.sh           # idempotente
FORCE=1 bash infra/scripts/init-secrets.sh   # regenera
```

## Validação

`make env-check` falha se qualquer secret:

- estiver ausente
- tiver permissões ≠ `600`
- estiver vazio (`! -s`)

Saída esperada em ambiente saudável:

```
✓ 13/13 secrets OK (existe + perms 600 + nao-vazio)
```

## Rotação

Recomendado: **90 dias**. Use `make secrets-rotate` (interativo; pede `y/N`).

**Atenção:** rotação invalida imediatamente:

- Sessões Keycloak ativas (usuários terão que re-autenticar)
- Tokens de longa duração do Meta (WhatsApp Business API) — regenere em
  business.facebook.com
- Tokens Telegram (bot pode parar de responder até você atualizar no BotFather)
- Tokens WA Unofficial (sessões conectadas caem)

## Consumo pela aplicação

A app (`apps/api/app/config.py:Settings._read_secret`) prioriza `*_FILE` antes
de cair no env direto:

```python
def _read_secret(env_name: str, default: str = "") -> str:
    file_var = f"{env_name}_FILE"
    file_path = os.getenv(file_var)
    if file_path and Path(file_path).is_file():
        return Path(file_path).read_text().strip()
    return os.getenv(env_name, default)
```

Ou seja, **não** coloque o valor do secret em `infra/.env`. Coloque apenas
o placeholder `__READ_FROM_SECRET__` (ou remova a linha — o compose já passa
o `*_FILE`).

## Produção

`docker secrets` (arquivos montados em `/run/secrets/`) é adequado para
**single-host** dev/staging. Em produção multi-host ou com requisitos de
auditoria/HIPAA/SOC2, use um secret manager externo:

- HashiCorp Vault + Vault Agent (file mode)
- AWS Secrets Manager + CSI driver (`secrets-store.csi.k8s.io`)
- GCP Secret Manager + CSI driver
- Azure Key Vault + CSI driver

O init container / sidecar materializa os secrets em `/run/secrets/<name>`
e o contrato com a app permanece idêntico — nenhuma mudança de código
necessária.

## `.gitkeep`

Este arquivo garante que o diretório seja versionado mesmo quando vazio
(antes do primeiro `make secrets-init`). Ele **NÃO** armazena nenhum secret.
