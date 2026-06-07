#!/usr/bin/env bash
# =============================================================================
# init-secrets.sh — Gera arquivos de secrets aleatórios para Docker secrets
# =============================================================================
# Uso: ./init-secrets.sh
# Resultado: cria/atualiza arquivos em ./secrets/*.txt
# IMPORTANTE: nunca commitar esses arquivos. Estão no .gitignore.
# =============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SECRETS_DIR="${SCRIPT_DIR}/../secrets"

mkdir -p "${SECRETS_DIR}"

generate() {
  local name="$1"
  local file="${SECRETS_DIR}/${name}.txt"
  local length="${2:-32}"

  if [ -f "${file}" ] && [ "${FORCE:-0}" != "1" ]; then
    echo "[skip] ${name} (já existe; use FORCE=1 para regenerar)"
    return
  fi

  openssl rand -hex "${length}" > "${file}"
  chmod 600 "${file}"
  echo "[gen]  ${name} (${length} bytes hex)"
}

echo "==> Gerando secrets em ${SECRETS_DIR}"
generate app_db_password        24
generate kc_db_password         24
generate kc_admin_password      24
generate kc_client_secret       24
generate backend_secret_key     48
generate redis_password         24
generate meta_app_secret        24
generate meta_verify_token      16
generate meta_whatsapp_token    32
generate telegram_bot_token     32
generate telegram_webhook_secret 24
generate wa_unofficial_token    24
generate oauth_state_secret     32

echo ""
echo "==> Concluído."
echo "    Lembre de rotacionar periodicamente (recomendado: 90 dias)."
echo "    Para regenerar tudo: FORCE=1 $0"
