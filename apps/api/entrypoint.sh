#!/bin/sh
set -e

# Carrega secrets de /run/secrets/<NAME> para variáveis de ambiente.
# Mapeia _FILE env vars e também monta URLs (DATABASE_URL, REDIS_URL) com senhas embutidas.

load_secret() {
  var="$1"
  file_var="${var}_FILE"
  eval "file_path=\${$file_var:-}"
  if [ -n "$file_path" ] && [ -f "$file_path" ]; then
    value=$(tr -d '\n' < "$file_path")
    eval "export $var=\$value"
  fi
}

# Carrega todas as variáveis *_FILE encontradas
for f in /run/secrets/*; do
  [ -f "$f" ] || continue
  name=$(basename "$f" | tr '[:lower:]-' '[:upper:]_')
  # Pula arquivos que já têm _FILE explicitamente mapeados
  case "$name" in
    APP_DB_PASSWORD|REDIS_PASSWORD) continue ;;
  esac
  value=$(tr -d '\n' < "$f")
  if [ -n "$value" ]; then
    export "SECRET_${name}=${value}"
  fi
done

# Carrega as secrets principais usadas na config
load_secret SECRET_KEY
load_secret KEYCLOAK_CLIENT_SECRET
load_secret META_APP_SECRET
load_secret META_VERIFY_TOKEN
load_secret META_WHATSAPP_ACCESS_TOKEN
load_secret TELEGRAM_BOT_TOKEN
load_secret TELEGRAM_WEBHOOK_SECRET
load_secret WA_UNOFFICIAL_API_TOKEN

# Constrói DATABASE_URL e REDIS_URL a partir de arquivos de secret
if [ -f /run/secrets/app_db_password ]; then
  db_pass=$(tr -d '\n' < /run/secrets/app_db_password)
  db_user=${APP_DB_USER:-campaigns_user}
  db_host=${APP_DB_HOST:-postgres-app}
  db_port=${APP_DB_PORT:-5432}
  db_name=${APP_DB_NAME:-campaigns}
  export DATABASE_URL="postgresql+asyncpg://${db_user}:${db_pass}@${db_host}:${db_port}/${db_name}"
fi

if [ -f /run/secrets/redis_password ]; then
  redis_pass=$(tr -d '\n' < /run/secrets/redis_password)
  export REDIS_URL="redis://:${redis_pass}@redis:6379/0"
fi

exec "$@"
