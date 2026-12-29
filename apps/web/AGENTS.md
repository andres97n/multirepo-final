# apps/web

Next.js 16 (App Router, RSC) web app and BFF. It has validated server-only env, a typed server API client built on `@repo/contracts`, uniform error
handling, a health route, security headers and a tested CSP strategy that keeps
static routes static.

Repo-wide rules (contract-first, gates, no `any`, never log secrets) live in the
root [`AGENTS.md`](../../AGENTS.md#rules-for-agents) and
[`docs/DEVELOPMENT-RULES.md`](../../docs/DEVELOPMENT-RULES.md); this file holds only
web conventions.

## Folder roles

- `src/lib/env.schema.ts` — Zod env schema + pure `parseEnv` (NO `server-only`:
  `next.config.ts` imports it to fail builds with variable names).
- `src/lib/env.ts` — `server-only` wrapper; exports the parsed `env`. Never
  importable from a client component.
- `src/lib/api-client.server.ts` — `apiGet`/`apiPost` on `fetch`, contract
  schema validation, `ApiError`/`ApiTimeoutError`, request-id forwarding.
- `src/lib/csp.ts` — pure CSP + security-header builders (shared by
  `next.config.ts` and `src/proxy.ts`).
- `src/lib/request-id.ts` — client-safe request-id helpers (validation uses the
  shared `@repo/contracts` rule) and the ` [requestId:<id>]` message-suffix
  regex used by `error.tsx`.
- `src/proxy.ts` — dynamic routes only: per-request CSP nonce, `x-request-id`,
  security headers. Static routes are excluded via the matcher;
  `e2e/shared/security.spec.ts` proves `/about` stays prerendered with the
  static (nonce-less) CSP while `/` gets a nonce.
- `src/app/` — routes; `src/app/api/health/route.ts` is the web health
  endpoint. `scripts/check-bundle.mjs` proves no server module leaks into
  `.next/static` (AC-M08.12).

## Header / CSP file map

| Concern                               | Where                                             |
| ------------------------------------- | ------------------------------------------------- |
| Static-route CSP (nonce-less)         | `next.config.ts` `headers()` via `src/lib/csp.ts` |
| Dynamic-route CSP (per-request nonce) | `src/proxy.ts` via `src/lib/csp.ts`               |
| HSTS / Referrer-Policy / nosniff / …  | `src/lib/csp.ts` `securityHeaders()` (both paths) |
| CSP rules + report-uri                | `src/lib/csp.ts` `buildCsp()`, `CSP_REPORT_URI`   |

Rules:

- Dynamic routes: `script-src 'self' 'nonce-…' 'strict-dynamic'` — the nonce is
  generated in `src/proxy.ts` and applied by Next to its scripts. No
  `unsafe-eval` in production (development only).
- Static routes stay static (○). They get the nonce-less policy with the
  documented `script-src 'self' 'unsafe-inline'` fallback (Next emits inline
  scripts on prerendered pages; see `src/lib/csp.ts`; ADR-0008).
- Unknown URLs render `app/global-not-found.tsx` per request (ƒ), so they get
  the nonce (ADR-0010). Do not replace it with a catch-all route (`typedRoutes` would
  accept any href) or make `not-found.tsx` dynamic (every page turns ƒ).
- A client component that imports `@repo/contracts` must import
  `lib/zod-jitless` first, or Zod probes `eval` and the CSP reports it.
- `connect-src 'self'`: the browser never calls the API directly — all API
  traffic is server-side through `api-client.server.ts`.
- A new STATIC page must be added to the exclusion list in `src/proxy.ts`
  `config.matcher` (like `about`); otherwise the proxy gives it a
  nonce and it silently becomes dynamic. Confirm with the `next build` route
  table (○). A dynamic page gets the nonce automatically.

<!-- @module:auth -->

## Auth (BFF)

Tokens exist only inside the encrypted session
cookie; they never reach a response body or the RSC payload (ADR-0009).

| Concern                             | Where                                         |
| ----------------------------------- | --------------------------------------------- |
| Cookie encrypt / decrypt / rotation | `src/lib/session.ts`                          |
| CSRF check (`withCsrf`)             | `src/lib/csrf.ts`                             |
| `next` parameter sanitizer          | `src/lib/safe-redirect.ts`                    |
| Route protection + token refresh    | `src/lib/auth-proxy.ts` (from `src/proxy.ts`) |
| Login / logout handlers             | `src/app/api/auth/{login,logout}/route.ts`    |
| Pages                               | `src/app/(auth)/login`, `(app)/dashboard`     |

Env: the `auth` rows of [Environment](#environment).

### Add a protected page

1. Create it under `src/app/(app)/<segment>/page.tsx`.
2. Add `/<segment>` to `PROTECTED_PREFIXES` in `src/lib/auth-proxy.ts`. Route
   groups do not appear in URLs, so the group alone protects nothing.
3. Check the session in the page too (`readSession()`, then `redirect`): the
   proxy skips prefetch requests.
4. Call the api with `apiGet(path, schema, { token: session.accessToken })` and
   render only non-secret fields.

### Add a mutating handler

1. Export it wrapped: `export const POST = withCsrf(handler);` (same for PUT,
   PATCH and DELETE).
2. Add the route file to the registry in `src/app/api/auth/handlers.test.ts`;
   the test fails for an unlisted file.
3. Validate the body with a `@repo/contracts` schema before calling the api.
4. Server Actions do not use `withCsrf`: Next checks their origin.

<!-- @end-module:auth -->

## Env rule

Env is validated with Zod at boot and at `next build` (invalid variables fail
with their names). Server-side only: **no `NEXT_PUBLIC_*` variables** — a
browser-exposed variable needs an explicit justification in an ADR first. Keep
`src/lib/env.schema.ts` free of `server-only` (the build config imports it) and
read values only through `src/lib/env.ts`.

## Environment

Schema: `src/lib/env.schema.ts`. Local values go in `.env.local`; compose uses
`docker/web.env`. Production rejects weak or example secrets with the api's rule:
under 32 bytes, `example`/`changeme`/`placeholder`, or fewer than 8 distinct chars.

| Var              | Default     | Module | Purpose                                 |
| ---------------- | ----------- | ------ | --------------------------------------- |
| `NODE_ENV`       | set by Next | core   | `development`, `test` or `production`   |
| `API_URL`        | required    | core   | api base URL, without `/api/v1`         |
| `API_TIMEOUT_MS` | `5000`      | core   | server-side api fetch timeout           |
| `CSP_REPORT_URI` | unset       | core   | CSP `report-uri` / `report-to` endpoint |

<!-- @module:auth -->

| Var                            | Default               | Module | Purpose                                                       |
| ------------------------------ | --------------------- | ------ | ------------------------------------------------------------- |
| `APP_ORIGIN`                   | required              | auth   | public origin; CSRF checks and `serverActions.allowedOrigins` |
| `SESSION_SECRET`               | required (also build) | auth   | session cookie key (>= 32 bytes; `openssl rand -base64 48`)   |
| `SESSION_SECRET_PREVIOUS`      | unset                 | auth   | old key, decrypt-only, while rotating                         |
| `SESSION_MAX_AGE_SECONDS`      | `604800`              | auth   | cookie lifetime (refresh idle TTL)                            |
| `SESSION_REFRESH_SKEW_SECONDS` | `60`                  | auth   | refresh the access token when it expires within this window   |

<!-- @end-module:auth -->

## Server-first fetching

Data fetching happens in Server Components / route handlers through
`apiGet`/`apiPost` (`cache: 'no-store'` by default). Never `fetch` the API from
a client component: CSP (`connect-src 'self'`) blocks it and it would leak
routing concerns to the browser. Pass a contract schema from `@repo/contracts`
— never redefine an HTTP shape here (contract-first rule).

## How to add a page

1. Create `src/app/<segment>/page.tsx` (add a `layout.tsx` only if the segment
   needs shared chrome).
2. Fetch data server-side with `apiGet` + a contract schema; render with
   `@repo/ui` primitives.
3. No data fetching and no dynamic APIs → the page stays static (○). Any
   request-time access (`headers()`, `cookies()`, `cache: 'no-store'` fetch)
   makes it dynamic (ƒ) and the nonce applies.
4. Add tests (jsdom project) with an axe check.

## Optional integrations (documented, not installed)

- **TanStack Query** — add when client components need cached/mutating server
  state (forms, live tables). Not needed while all fetching is server-side.
- **next-intl** — add when the app needs more than one locale. Introduce it
  before translated copy accumulates, not after.

## Commands

```bash
pnpm --filter web dev            # next dev (do not run from agents)
pnpm --filter web build          # next build (static routes must stay ○)
pnpm --filter web start          # next start
pnpm --filter web lint           # bun lint, 0 warnings
pnpm --filter web typecheck      # strict bun check
pnpm --filter web test           # vitest run (node + jsdom projects)
pnpm --filter web test:coverage  # + v8 coverage (>= 80% on src/lib)
pnpm --filter web check:bundle   # after build: no server modules in .next/static
pnpm test:e2e:web                # root: build api + deps, then Playwright on the production build (headless)
pnpm test:e2e:web:ui             # root: same, in Playwright UI mode for local debugging
```

## Docker image

`Dockerfile` (build from the repo root: `docker build -f apps/web/Dockerfile .`; ADR-0012):

1. `pruner` — `turbo prune web --docker`.
2. `deps` — `pnpm fetch` + `pnpm install --offline --frozen-lockfile` (store cache mount).
3. `build` — `turbo run build --filter=web` with build-only env (placeholders that never reach the runtime stage).
4. `runtime` — `gcr.io/distroless/nodejs24-debian13:nonroot` by digest (ADR-0014), with Debian's unused `libssl3t64` deleted (node bundles its own OpenSSL; ADR-0016), `.next/standalone` + `.next/static`, `HOSTNAME=0.0.0.0`, `USER 65532`, `HEALTHCHECK` via `/nodejs/bin/node` on `/api/health`, `CMD ["apps/web/server.js"]`.

<!-- @module:auth -->

With auth, the build also takes `APP_ORIGIN` (build arg, baked into `serverActions.allowedOrigins`) and a placeholder `SESSION_SECRET`.

<!-- @end-module:auth -->

There is no `public/` folder; add a `COPY` for it in the runtime stage when one appears.

## Writing E2E tests

- Specs live in `e2e/auth/` (with the auth module), `e2e/no-auth/` (without it) and `e2e/shared/` (always). `playwright.config.ts` picks exactly one project by whether `src/app/(auth)` exists, so a spec in the wrong folder never runs in the wrong project.
- Import `test` and `expect` from `../fixtures` (not from `@playwright/test`). The auto `violations` fixture fails any test that causes a CSP violation or an uncaught page error.
- Web-first assertions only (`expect(locator).toBeVisible()`, `toHaveURL`). No `waitForTimeout`, `test.only` or `test.skip` (`pnpm lint` blocks the last two).
- Env (ports, secrets) lives in `e2e/env.ts`. The api and web servers are started by Playwright's `webServer`; never start them by hand.
- Debug a failing test with `pnpm test:e2e:web:ui`. Failures keep a trace, screenshot and video in `apps/web/test-results/` (gitignored); open a trace with `pnpm exec playwright show-trace <trace.zip>`.
- Firefox and WebKit are optional and not configured; the matrix is Chromium only (M10 scope).
- The root scripts install Chromium if it is missing (a no-op once cached).
- The api side is `apps/api/scripts/e2e-server.mjs`. It starts the engine wired in `apps/api/src/app.module.ts`.
- The web side is `scripts/e2e-web-server.mjs`: after `pnpm build` it copies `.next/static` (and `public/`) into `.next/standalone` and runs the standalone `server.js`, the same server the image ships. `next start` does not support `output: 'standalone'`. The server binds to `HOSTNAME`, which CI runners set to the machine name, so `webEnv` pins it to `localhost`.

<!-- @module:db-mongo -->

MongoDB runs in memory for these tests.

<!-- @end-module:db-mongo -->

<!-- @module:db-postgres -->

Postgres runs in Docker for these tests (private compose project `e2e`, port 5434, migrated with `db:migrate`), so Docker must be running. `e2e/global-teardown.ts` removes the container.

<!-- @end-module:db-postgres -->

<!-- @module:auth -->

With auth:

- Each test creates its own user with `createUser()` from `e2e/auth/users.ts` (runs the built `seed:admin`). Never share users between tests; tests must not depend on order.
- Use `login(page, email, password)` and `GENERIC_ERROR` from `auth/users.ts` for the login form.
- Submit buttons that depend on client code should stay disabled until hydration (see `login-form.tsx`); tests then wait with `toBeEnabled()`, never `networkidle`.
- `shared/` and `fixtures.ts` must never import from `auth/`.

<!-- @end-module:auth -->

## Gates (web-specific)

- Coverage ≥ 80% (lines/statements/functions/branches) on `src/lib/**`.
- Build output: static pages stay ○, `/` is ƒ by design.

<!-- @module:base -->

## Decisions

- CSP strategy for static vs dynamic routes: `docs/adr/0008-csp-static-vs-dynamic-routes.md`
  (written after M08; `src/lib/csp.ts` and `src/proxy.ts` carry the short
  version).

<!-- @end-module:base -->
