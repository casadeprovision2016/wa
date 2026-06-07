#!/usr/bin/env bash
# =============================================================================
# validate-traefik.sh — Validação da configuração do Traefik v3
# Uso: bash scripts/validate-traefik.sh [base_domain]
# =============================================================================

set -uo pipefail

BASE_DOMAIN="${1:-localhost}"
COMPOSE_PROJECT="${COMPOSE_PROJECT_NAME:-wa}"
SCRIPT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
PASS=0
FAIL=0

green() { echo -e "\033[32m✓ $1\033[0m"; PASS=$((PASS + 1)); }
red()   { echo -e "\033[31m✗ $1\033[0m"; FAIL=$((FAIL + 1)); }

echo ""
echo "═══════════════════════════════════════════════════════════════"
echo "  Traefik v3 — Validação de Configuração"
echo "  Domínio base: $BASE_DOMAIN"
echo "═══════════════════════════════════════════════════════════════"
echo ""

cd "$SCRIPT_DIR"

# ── 1. Arquivos de configuração ──────────────────────────────────────────
echo "── 1. Arquivos de Configuração ──"

[ -f traefik/traefik.yml ] && green "traefik.yml existe" || red "traefik.yml ausente"
[ -f traefik/config.d/dynamic.yml ] && green "dynamic.yml existe" || red "dynamic.yml ausente"
[ -f traefik/certs/localhost.crt ] && green "Cert TLS existe" || red "Cert TLS ausente"
[ -f traefik/certs/localhost.key ] && green "Key TLS existe" || red "Key TLS ausente"
[ -f docker-compose.yml ] && green "docker-compose.yml existe" || red "docker-compose.yml ausente"

# ── 2. Validação YAML ──────────────────────────────────────────────────
echo ""
echo "── 2. Validação YAML ──"

if command -v yamllint &>/dev/null; then
  for f in traefik/traefik.yml traefik/config.d/dynamic.yml docker-compose.yml; do
    yamllint -d "{extends: relaxed, rules: {line-length: {max: 200}}}" "$f" \
      && green "$f — YAML válido" || red "$f — falha no yamllint"
  done
elif command -v python3 &>/dev/null; then
  python3 -c "
import sys
try:
    import yaml
except ImportError:
    sys.exit(2)
files = ['traefik/traefik.yml', 'traefik/config.d/dynamic.yml', 'docker-compose.yml']
for f in files:
    try:
        with open(f) as fh:
            yaml.safe_load(fh)
        print(f'✓ {f} — YAML válido')
    except Exception as e:
        print(f'✗ {f} — {e}')
        sys.exit(1)
" && green "Todos YAMLs válidos" || { rc=$?; [ $rc -eq 2 ] && echo "  (pular — PyYAML não instalado)"; [ $rc -eq 1 ] && red "Falha na validação YAML"; }
else
  echo "  (pular — yamllint e PyYAML não disponíveis)"
fi

# ── 3. Verificar entrypoints no traefik.yml ──────────────────────────────
echo ""
echo "── 3. Entrypoints ──"

grep -q "web:"    traefik/traefik.yml && green "Entrypoint web (80)" || red "Entrypoint web ausente"
grep -q "websecure:" traefik/traefik.yml && green "Entrypoint websecure (443)" || red "Entrypoint websecure ausente"
grep -q "metrics:" traefik/traefik.yml && green "Entrypoint metrics (8080)" || red "Entrypoint metrics ausente"

# ── 4. Middlewares essentials ────────────────────────────────────────────
echo ""
echo "── 4. Middlewares Críticos ──"

for mw in security-headers cors-headers \
          rate-limit-api rate-limit-auth rate-limit-webhooks \
          rate-limit-token rate-limit-userinfo rate-limit-logout rate-limit-forwardauth \
          circuit-breaker-api retry-on-error in-flight-limit \
          spa-compress api-compress \
          dashboard-auth internal-whitelist \
          oidc-auth; do
  grep -q "    $mw:" traefik/config.d/dynamic.yml && green "Middleware: $mw" || red "Middleware ausente: $mw"
done

# ── 5. TLS Options ───────────────────────────────────────────────────────
echo ""
echo "── 5. TLS Options ──"

grep -q "modern:" traefik/config.d/dynamic.yml && green "TLS modern (TLS 1.3)" || red "TLS modern ausente"
grep -q "intermediate:" traefik/config.d/dynamic.yml && green "TLS intermediate (TLS 1.2)" || red "TLS intermediate ausente"

# ── 6. Providers ─────────────────────────────────────────────────────────
echo ""
echo "── 6. Providers ──"

grep -q "docker:" traefik/traefik.yml && green "Provider Docker ativo" || red "Provider Docker ausente"
grep -q "file:" traefik/traefik.yml && green "Provider File ativo" || red "Provider File ausente"

# ── 7. Observabilidade ───────────────────────────────────────────────────
echo ""
echo "── 7. Observabilidade ──"

grep -q "prometheus:" traefik/traefik.yml && green "Prometheus metrics configurado" || red "Prometheus metrics ausente"
grep -q "accessLog:" traefik/traefik.yml && green "Access logs configurados" || red "Access logs ausente"
grep -q "ping:" traefik/traefik.yml && green "Healthcheck ping configurado" || red "Healthcheck ping ausente"

# ── 8. Docker Compose Labels ─────────────────────────────────────────────
echo ""
echo "── 8. Docker Compose — Labels Traefik ──"

DC="docker-compose.yml"
get_service_block() {
  awk -v svc="$1" '
    /^  [a-z]/ { if (found) exit; if ($1 == svc ":") found=1 }
    found { print }
  ' "$DC"
}
for svc in traefik keycloak backend frontend; do
  block=$(get_service_block "$svc")
  echo "$block" | grep -q . && green "Serviço '$svc' definido" || red "Serviço '$svc' ausente"
  echo "$block" | grep -q "traefik.enable=true" && green "  → $svc: traefik.enable=true" || red "  → $svc: traefik.enable=true ausente"
done

# ── 9. Health Checks ────────────────────────────────────────────────────
echo ""
echo "── 9. Health Checks ──"

for svc in traefik keycloak postgres-app postgres-keycloak redis backend frontend; do
  block=$(get_service_block "$svc")
  echo "$block" | grep -q "healthcheck:" && green "Healthcheck: $svc" || red "Healthcheck ausente: $svc"
done

# ── 10. Chains ───────────────────────────────────────────────────────────
echo ""
echo "── 10. Chains (Composição de Middlewares) ──"

for chain in oidc-protected-chain api-public-chain webhook-chain keycloak-auth-chain; do
  grep -q "    $chain:" traefik/config.d/dynamic.yml && green "Chain: $chain" || red "Chain ausente: $chain"
done

# ── 11. ForwardAuth OIDC ────────────────────────────────────────────────
echo ""
echo "── 11. ForwardAuth OIDC ──"

grep -q "oidc-auth:" traefik/config.d/dynamic.yml && green "ForwardAuth OIDC definido" || red "ForwardAuth OIDC ausente"
grep -q "forwardAuth:" traefik/config.d/dynamic.yml && green "ForwardAuth configurado" || red "ForwardAuth ausente"
grep -q "authResponseHeaders:" traefik/config.d/dynamic.yml && green "Response headers configurados" || red "Response headers ausentes"

# ── 12. Backend Auth Endpoint ──────────────────────────────────────────
echo ""
echo "── 12. Backend — /auth/validate ──"

BE="../apps/api"
[ -f "$BE/app/routers/auth.py" ] && green "auth.py existe" || red "auth.py ausente"
grep -q "/auth/validate" "$BE/app/routers/auth.py" && green "Rota /auth/validate definida" || red "Rota /auth/validate ausente"
grep -q "httpx" "$BE/requirements.txt" && green "httpx em requirements" || red "httpx ausente em requirements"
[ -f "$BE/app/auth.py" ] && green "auth.py (core) existe" || red "auth.py (core) ausente"
grep -q "introspect" "$BE/app/auth.py" && green "Introspection endpoint configurado" || red "Introspection endpoint ausente"

# ── 13. KC_INTERNAL_URL ─────────────────────────────────────────────────
echo ""
echo "── 13. KC_INTERNAL_URL ──"

grep -q "KC_INTERNAL_URL" .env && green "KC_INTERNAL_URL no .env" || red "KC_INTERNAL_URL ausente no .env"
grep -q "KC_INTERNAL_URL" docker-compose.yml && green "KC_INTERNAL_URL no docker-compose (keycloak)" || red "KC_INTERNAL_URL ausente no keycloak"
get_service_block backend | grep -q "KC_INTERNAL_URL" && green "KC_INTERNAL_URL no backend" || red "KC_INTERNAL_URL ausente no backend"

# ── 14. Middleware da Rota API ──────────────────────────────────────────
echo ""
echo "── 14. Middleware da Rota API ──"

get_service_block backend | grep -q "oidc-protected-chain@file" && green "API usa oidc-protected-chain" || red "API não usa oidc-protected-chain"
get_service_block keycloak | grep -q "keycloak-auth-chain@file" && green "Keycloak usa keycloak-auth-chain" || red "Keycloak não usa keycloak-auth-chain"
get_service_block backend | grep -q "webhook-chain@file" && green "Webhooks usam webhook-chain" || red "Webhooks não usam webhook-chain"

# ── Resultado Final ──────────────────────────────────────────────────────
echo ""
echo "═══════════════════════════════════════════════════════════════"
echo "  Resultado: $PASS passaram, $FAIL falharam"
echo "═══════════════════════════════════════════════════════════════"
echo ""

[ "$FAIL" -eq 0 ] && exit 0 || exit 1
