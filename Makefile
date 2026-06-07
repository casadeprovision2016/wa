# =============================================================================
# Makefile raiz — SaaS Campaigns Platform
# Orquestra a stack completa a partir da raiz do projeto.
# =============================================================================

SHELL := /bin/bash

.PHONY: init secrets-init cert-gen traefik-password check up down ps logs restart traefik-restart

# ── Variáveis ────────────────────────────────────────────────────────────────
INFRA_DIR    = infra
SCRIPTS_DIR  = $(INFRA_DIR)/scripts
SECRETS_DIR  = $(INFRA_DIR)/secrets
CERTS_DIR    = $(INFRA_DIR)/traefik/certs
DYNAMIC_CONF = $(INFRA_DIR)/traefik/config.d/dynamic.yml
ENV_FILE     = $(INFRA_DIR)/.env
ENV_EXAMPLE  = $(INFRA_DIR)/.env.example

# Determina o comando docker compose (v2 ou v1 fallback)
COMPOSE_CMD := $(shell command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1 && echo "docker compose" || echo "docker-compose")
COMPOSE      = $(COMPOSE_CMD) -f $(INFRA_DIR)/docker-compose.yml --env-file $(ENV_FILE)

# ── Inicialização ───────────────────────────────────────────────────────────

init:
	@echo "==> Inicializando ambiente SaaS Campaigns..."
	@if [ ! -f $(ENV_FILE) ] || [ "$${FORCE:-0}" = "1" ]; then \
		echo "→ Configurando .env..."; \
		read -p "Domínio base (default: localhost): " domain; \
		domain=$${domain:-localhost}; \
		read -p "Nome do projeto Docker (default: wa): " project; \
		project=$${project:-wa}; \
		read -p "Digite o META_APP_ID (opcional): " meta_id; \
		read -p "Digite o META_WHATSAPP_PHONE_NUMBER_ID (opcional): " phone_id; \
		cp $(ENV_EXAMPLE) $(ENV_FILE); \
		sed -i "s/BASE_DOMAIN=localhost/BASE_DOMAIN=$$domain/g" $(ENV_FILE); \
		sed -i "s/COMPOSE_PROJECT_NAME=wa/COMPOSE_PROJECT_NAME=$$project/g" $(ENV_FILE); \
		sed -i "s/META_APP_ID=__FILL_MANUALLY__/META_APP_ID=$$meta_id/g" $(ENV_FILE); \
		sed -i "s/META_WHATSAPP_PHONE_NUMBER_ID=__FILL_MANUALLY__/META_WHATSAPP_PHONE_NUMBER_ID=$$phone_id/g" $(ENV_FILE); \
		echo "✓ $(ENV_FILE) criado."; \
	else \
		echo "✓ $(ENV_FILE) já existe."; \
	fi
	@$(MAKE) secrets-init
	@$(MAKE) cert-gen
	@$(MAKE) traefik-password
	@echo ""
	@echo "==> Configuração concluída com sucesso!"
	@echo "    Próximo passo: make up"

secrets-init:
	@echo "→ Gerando secrets em $(SECRETS_DIR)..."
	@bash $(SCRIPTS_DIR)/init-secrets.sh

cert-gen:
	@echo "→ Gerando certificados TLS para desenvolvimento..."
	@mkdir -p $(CERTS_DIR)
	@if [ -f $(CERTS_DIR)/localhost.crt ] && [ "$${FORCE:-0}" != "1" ]; then \
		echo "✓ Certificado já existe em $(CERTS_DIR)/localhost.crt (FORCE=1 para regerar)"; \
	else \
		if command -v mkcert >/dev/null 2>&1; then \
			mkcert -cert-file $(CERTS_DIR)/localhost.crt \
			       -key-file  $(CERTS_DIR)/localhost.key \
			       "*.localhost" "localhost" "127.0.0.1" "::1"; \
			echo "✓ Gerado com mkcert"; \
		else \
			openssl req -x509 -newkey rsa:2048 -nodes -days 365 \
				-keyout $(CERTS_DIR)/localhost.key \
				-out    $(CERTS_DIR)/localhost.crt \
				-subj "/CN=*.localhost" \
				-addext "subjectAltName=DNS:localhost,DNS:*.localhost,IP:127.0.0.1" 2>/dev/null \
			|| openssl req -x509 -newkey rsa:2048 -nodes -days 365 \
				-keyout $(CERTS_DIR)/localhost.key \
				-out    $(CERTS_DIR)/localhost.crt \
				-subj "/CN=*.localhost"; \
			echo "✓ Gerado com openssl"; \
		fi \
	fi

traefik-password:
	@echo "→ Configurando acesso ao dashboard do Traefik..."
	@if [ ! -f $(DYNAMIC_CONF) ]; then \
		echo "✗ Arquivo de configuração dinâmica não encontrado: $(DYNAMIC_CONF)"; exit 1; \
	fi
	@read -s -p "Defina uma senha para o usuário 'admin': " PASS; echo; \
	if command -v htpasswd >/dev/null 2>&1; then \
		HASH=$$(htpasswd -nbB admin "$$PASS" | cut -d: -f2 | tr -d '\n'); \
	elif command -v openssl >/dev/null 2>&1; then \
		HASH=$$(openssl passwd -apr1 "$$PASS"); \
		echo "  (aviso: usando openssl MD5; instale apache2-utils para bcrypt)"; \
	else \
		echo "✗ Nem 'htpasswd' nem 'openssl' encontrados. Instale um deles."; exit 1; \
	fi; \
	cp $(DYNAMIC_CONF) $(DYNAMIC_CONF).bak; \
	awk -v h="$$HASH" 'BEGIN{p=0} /dashboard-auth:/{p=1} p && /admin:/{sub(/admin:[^"]*/,"admin:"h); p=0} {print}' \
		$(DYNAMIC_CONF).bak > $(DYNAMIC_CONF); \
	rm $(DYNAMIC_CONF).bak; \
	echo "✓ Hash da senha atualizado em $(DYNAMIC_CONF)"

# ── Manutenção ──────────────────────────────────────────────────────────────

check:
	@echo "==> Validando integridade do ambiente..."
	@fail=0; \
	if [ ! -f $(ENV_FILE) ]; then \
		echo "✗ $(ENV_FILE) ausente — execute 'make init'"; fail=1; \
	else \
		echo "✓ $(ENV_FILE) presente"; \
	fi; \
	missing=0; \
	for s in app_db_password kc_db_password kc_admin_password kc_client_secret \
	         backend_secret_key redis_password meta_app_secret meta_verify_token \
	         meta_whatsapp_token telegram_bot_token telegram_webhook_secret \
	         wa_unofficial_token oauth_state_secret; do \
		f="$(SECRETS_DIR)/$$s.txt"; \
		if [ ! -f "$$f" ]; then \
			echo "✗ secrets/$$s.txt ausente"; missing=1; \
		elif [ "$$(stat -c %a "$$f" 2>/dev/null)" != "600" ]; then \
			echo "✗ secrets/$$s.txt com permissões incorretas (deve ser 600)"; missing=1; \
		elif [ ! -s "$$f" ]; then \
			echo "✗ secrets/$$s.txt está vazio"; missing=1; \
		fi; \
	done; \
	if [ $$missing -eq 0 ]; then echo "✓ Todos os 13 segredos estão OK"; else echo "✗ Falha nos segredos — execute 'make init'"; fail=1; fi; \
	if [ ! -f $(CERTS_DIR)/localhost.crt ] || [ ! -f $(CERTS_DIR)/localhost.key ]; then \
		echo "✗ Certificados TLS ausentes — execute 'make init'"; fail=1; \
	else \
		echo "✓ Certificados TLS presentes"; \
	fi; \
	exit $$fail

# ── Docker Compose ──────────────────────────────────────────────────────────

up:
	@$(MAKE) check || { echo "Ambiente inconsistente. Tente 'make init' ou verifique os erros acima."; exit 1; }
	$(COMPOSE) up -d --build

down:
	$(COMPOSE) down

ps:
	$(COMPOSE) ps

logs:
	$(COMPOSE) logs -f

restart:
	$(COMPOSE) restart

traefik-restart:
	$(COMPOSE) restart traefik
