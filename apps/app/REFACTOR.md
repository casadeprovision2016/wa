# Refactor: `apps/app/` Frontend

A 5-PR refactor applying Next.js 16 best practices to the Next.js frontend. Validated with `bun run lint` (0 errors) and `bun run build` (15/15 static pages).

## Scope

```
apps/app/src/
├── app/                        # Routes
│   ├── (app)/                  # Protected: dashboard, campaigns, settings
│   ├── (auth)/                 # Public: sign-in, sign-up, forgot-password, check-email
│   ├── _components/home/       # NEW: split home page
│   ├── api/auth/               # Route Handlers (login PKCE, callback, refresh)
│   ├── loading.tsx             # NEW
│   ├── error.tsx               # NEW (root error boundary)
│   ├── global-error.tsx        # NEW
│   └── not-found.tsx           # NEW
├── lib/
│   ├── api/                    # Pure HTTP clients (cacheable)
│   ├── auth/                   # Server-only auth (server.ts, session.ts, oidc.ts, actions.ts)
│   ├── dal/                    # NEW: Data Access Layer (server-only, per-user)
│   ├── env.ts                  # Public env only (NEXT_PUBLIC_*)
│   ├── env.server.ts           # NEW: server-only env (SESSION_SECRET, NODE_ENV)
│   ├── nav.ts                  # NEW: shared PRIMARY_NAV
│   └── utils.ts                # cn() now uses tailwind-merge
└── proxy.ts                    # Session-only check (no CSRF)
```

## What changed

### 1. `lib/api/campaigns.ts` — pure HTTP client
Removed `'use cache'` and MOCK fallback. Now a thin `fetchCampaigns` / `fetchKpi` + types. MOCK data lives in the DAL and is only used in non-prod.

### 2. `lib/dal/campaigns.ts` — new DAL
`listCampaigns()` / `getKpi()` are `React.cache`-memoized, read the session internally, and fall back to MOCK data only when the backend is unreachable in dev. Pages and Server Components import the DAL — never `lib/api` directly.

### 3. Auth via Server Actions
`lib/auth/actions.ts` exports `loginAction`, `registerAction`, `forgotPasswordAction`, `signOutAction`. Forms use `useActionState` (no client `fetch`, no `useTransition`). CSRF double-submit removed; we rely on `SameSite=Lax` + per-action IDs. Deleted: `lib/csrf.ts`, `lib/csrf-client.ts`, and `/api/auth/{register,forgot-password,logout}` routes.

### 4. Boundary files
Added root `loading.tsx`, `error.tsx`, `global-error.tsx`, `not-found.tsx` and `(app)/{loading,error}.tsx`. Every async user/data read in a page is wrapped in its own `<Suspense>` so a slow or failed segment doesn't block the rest of the shell.

### 5. Home page split
`app/page.tsx` went from 312 lines to ~65. New files under `app/_components/home/`: `Hero`, `HeroDiagram`, `FeatureGrid`, `Stack`, `CTA`. Also adds `metadata` (title + description).

### 6. Other cleanups
- `lib/env.ts` split into `lib/env.ts` (public) + `lib/env.server.ts` (server-only).
- `lib/nav.ts` exposes `PRIMARY_NAV` consumed by `Sidebar` (and ready for `Topbar`).
- `cn()` uses `tailwind-merge` (added as dep).
- `Promise<any>` replaced with `Promise<{...}>` in auth pages and `Promise<AuthUser | null>` for user promises.
- `next.config.ts`: removed redundant `env` block (`NEXT_PUBLIC_*` are inlined automatically).
- `proxy.ts`: removed CSRF seeding, now just session check + redirect; matcher excludes `api/auth`, `_next`, static assets.

## Decisions worth knowing

| Decision | Why |
|---|---|
| DAL uses `React.cache`, not `'use cache'` | Per-user data cannot live in the shared server cache. `getCurrentUser` is already cached, so multiple awaits in one request cost one cookie read. |
| `signOutAction` calls `redirect()` *outside* `try/catch` | `redirect()` throws `NEXT_REDIRECT`; a `try/catch` would swallow it. |
| `registerAction` / `forgotPasswordAction` redirect to `/check-email?reason=...&email=...` | Email preserved in the URL, not the action `state` (state is a single round-trip). |
| `unstable_instant` not exported on any page | Validator in this Next version doesn't accept auth-conditional `samples` for `prefetch: 'static'`. Suspense boundaries still give instant shells at runtime. |
| `proxy.ts` matcher excludes `api/auth/*` | Auth route handlers do their own redirect logic internally. |
| `LucideIcon` imported as type | Native pattern for `lucide-react@1.17.0`. |

## Validation

```bash
cd apps/app
bun run lint    # 0 errors, 0 warnings
bun run build   # ✓ Compiled, 15/15 static pages
```

## Files removed

- `apps/app/src/lib/csrf.ts`
- `apps/app/src/lib/csrf-client.ts`
- `apps/app/src/app/api/auth/register/route.ts`
- `apps/app/src/app/api/auth/forgot-password/route.ts`
- `apps/app/src/app/api/auth/logout/route.ts`
- `apps/app/src/components/icons/` (empty)
- `apps/app/src/components/auth/` (empty)

## See also

- `apps/app/AGENTS.md` — repo rules, Bun-only, `proxy.ts` convention
- `docs/architecture.md` — overall system design
- `apps/app/node_modules/next/dist/docs/01-app/02-guides/instant-navigation.md` — reference for `unstable_instant`
