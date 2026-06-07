# Frontend — SaaS Campaigns

Next.js 16.2.7 + React 19.2.4 + Tailwind CSS 4.3.

**Package manager: Bun** (não usar npm/yarn/pnpm).

## Stack

- **Framework**: Next.js 16.2.7 (App Router)
- **Runtime**: React 19.2.4
- **Estilização**: Tailwind CSS 4.3
- **Fontes**: Geist Sans + Geist Mono (next/font)
- **Build**: `output: "standalone"`, React Compiler habilitado
- **Lint**: ESLint flat config (`eslint.config.mjs`)

## Scripts

```bash
bun dev          # Dev server em :3000
bun run build    # Build para produção (standalone)
bun run start    # Iniciar servidor de produção
bun run lint     # ESLint
```

## Docker

Multi-stage: `base` (bun:alpine) → `deps` → `builder` → `runner`.

O build usa `output: "standalone"`, que produz uma imagem mínima com apenas os arquivos necessários em `.next/standalone/`.

```bash
# Build da imagem
docker build -t wa-frontend .

# Executar
docker run -p 3000:3000 wa-frontend
```

## Variáveis de Build

Passadas como `--build-arg` no Docker:

| Variável | Exemplo | Descrição |
|---|---|---|
| `VITE_API_URL` | `https://api.localhost` | URL da API backend |
| `VITE_AUTH_URL` | `https://auth.localhost` | URL do Keycloak |
| `VITE_APP_URL` | `https://app.localhost` | URL do próprio frontend |
| `VITE_KC_REALM` | `campaigns` | Realm OIDC |
| `VITE_KC_CLIENT_ID` | `campaigns-frontend` | Client ID público |

## Estrutura

```
src/app/
├── favicon.ico
├── globals.css          # Tailwind CSS 4 + tema
├── layout.tsx           # Root layout (Geist fonts)
└── page.tsx             # Landing page (starter)
```

## Notas

- ⚠️ Esta versão do Next.js (16.2.7) tem breaking changes em relação aos dados de treinamento. Ler `node_modules/next/dist/docs/` antes de codificar.
- React 19 features (Actions, `use`) são nativas.
- Tailwind CSS 4.3+ usa `@import "tailwindcss"` (Não `@tailwind` directives) e `@theme` para customização.
- ESLint usa flat config (`eslint.config.mjs`), não `.eslintrc.*`.
