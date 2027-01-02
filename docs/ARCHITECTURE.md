# Architecture

How the parts fit together. Rules for changing it are in [DEVELOPMENT-RULES.md](./DEVELOPMENT-RULES.md); the reasons behind each choice are in the [ADRs](./adr/README.md).

<!-- @module:base -->

The [traceability table](#traceability-prd--adr--doc) at the end maps every PRD decision to where it is recorded.

<!-- @end-module:base -->

## Overview

```
            Browser
               │  (never talks to the api directly)
               ▼
   apps/web  (Next.js 16 — RSC + BFF route handlers + proxy.ts)
               │  x-request-id (+ Bearer access token when logged in)
               ▼
   apps/api  (NestJS 11 — controllers → services (where needed) → ports)
               │
     infra/database/core (ports, DbError, pagination, filters)
               │
     one engine adapter   ← exactly one per app

   packages/contracts (Zod) ── used by api (validation + OpenAPI) and web (forms + types)
   packages/ui        (Tailwind v4 tokens + shadcn primitives) ── used by web
```

Principles:

- **Contract-first.** Any change to an HTTP shape starts in `packages/contracts`. The type errors it causes guide the rest of the change.
- **Ports and adapters only where they pay off.** That means the database layer. Elsewhere, Nest modules talk to each other directly.
- **Secure by default, tunable per project.** Validated env sets the parameters of each control, but defaults can never be switched off.

<!-- @module:base -->

Principles of the base:

- **Modules are removable.** An optional module touches shared files only inside `@module:<name>` … `@end-module:<name>` marker regions.
- **It stays generic.** A change that only fits one kind of project belongs in that project, not here.

<!-- @end-module:base -->

## Stack

| Area      | Choice                                                                                                                        |
| --------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Monorepo  | pnpm 11 workspace, Turborepo, Node ≥ 24, one TypeScript version, strict everywhere                                            |
| API       | NestJS 11, Express 5, nestjs-zod, nestjs-pino, helmet, @nestjs/throttler, @nestjs/swagger                                     |
| Web       | Next.js 16 (App Router, RSC), React 19                                                                                        |
| Contracts | Zod 4, built with tsdown (ESM + CJS)                                                                                          |
| UI        | Tailwind v4, Radix/shadcn, class-variance-authority, tailwind-merge, lucide-react                                             |
| Quality   | Vitest + v8 coverage, Playwright, Bun 1.5 (`bun lint` on the ESLint flat config, `bun fmt`, `bun check`), husky + lint-staged |
| Ops       | Docker multi-stage `turbo prune` images (distroless, non-root, HEALTHCHECK), GitHub Actions, Renovate, LHCI                   |

<!-- @module:db-mongo -->

| Area | Choice                                   |
| ---- | ---------------------------------------- |
| Data | Mongoose; mongodb-memory-server in tests |

<!-- @end-module:db-mongo -->

<!-- @module:db-postgres -->

| Area | Choice                                         |
| ---- | ---------------------------------------------- |
| Data | Drizzle + pg on PostgreSQL 18; PGlite in tests |

<!-- @end-module:db-postgres -->

<!-- @module:auth -->

| Area | Choice                                                                  |
| ---- | ----------------------------------------------------------------------- |
| Auth | @nestjs/jwt, argon2 (api); jose, for the encrypted session cookie (web) |

<!-- @end-module:auth -->

Deliberately excluded: class-validator and class-transformer (Zod replaces them), passport (plain guards are enough), bcrypt (Argon2id), eslint-plugin-prettier (`bun fmt` runs on its own).

### Optional integrations (documented, not installed)

| Integration                  | Add it when                                                                |
| ---------------------------- | -------------------------------------------------------------------------- |
| TanStack Query               | client components need cached or mutating server state                     |
| next-intl                    | the app needs a second locale; add it before translated copy piles up      |
| Redis (throttling, cache)    | more than one api instance must share rate limits or the revocation cache  |
| OpenTelemetry                | logs with `requestId` are no longer enough to follow a request across hops |
| API latency smoke tests (CI) | `pnpm perf:api` numbers matter enough to gate on (it runs locally today)   |

Each one gets an ADR when it is added.

## Where things live

```
./
├─ apps/
│  ├─ api/src/
│  │  ├─ main.ts               loads .env, validates config, boots, fatal handlers
│  │  ├─ app.module.ts         global pipe/serializer/filter/throttler + module wiring
│  │  ├─ configure-app.ts      prefix /api, URI versioning, request id, helmet, CORS, OpenAPI
│  │  ├─ config/               env.schema.ts (core + module fragments), validate-env, APP_CONFIG
│  │  ├─ common/               error-envelope filter, request-id middleware + AsyncLocalStorage
│  │  ├─ infra/logger/         nestjs-pino with redaction
│  │  ├─ infra/health/         GET /api/v1/health/live and /ready
│  │  ├─ infra/database/core/  ports (Repository, QueryTranslator, DatabaseHealth), DbErrors, contract suite
│  │  ├─ infra/database/<engine>/  the engine adapter
│  │  └─ modules/              feature modules, one folder each
│  │  (also: test/ e2e, Dockerfile)
│  └─ web/src/
│     ├─ app/                  route groups, api/ route handlers (health)
│     ├─ proxy.ts              CSP nonce, request id
│     └─ lib/                  env · api-client.server · csp · request-id
│     (also: e2e/ Playwright, Dockerfile)
├─ packages/
│  ├─ contracts/               Zod 4 schemas + types (single source of truth for HTTP shapes)
│  ├─ ui/                      Tailwind v4 tokens, dark mode, accessible shadcn primitives
│  ├─ config-typescript/       base · nest · next · library tsconfig presets
│  └─ config-eslint/           base · nest · next flat-config presets
├─ modules.json (+ schema)     module manifest
├─ perf-budgets.json (+ schema), lighthouserc{,.mobile}.json (generated)
├─ compose.dev.yaml · compose.yaml · docker/   dev DBs · prod-like stack · env templates, DB init
├─ scripts/                    modules, docs-check, ci-*, audit-gate, docker-smoke, perf/
├─ .github/workflows/ci.yml    calls the reusable workflows in platform-config (pinned by SHA)
├─ .security/exceptions.json · .gitleaks.toml · renovate.json
├─ .claude/skills/adr      (OpenCode reads it natively; `opencode.json` is per machine)
└─ docs/                       adr/ · perf/ · ARCHITECTURE · DEVELOPMENT-RULES
```

<!-- @module:db-mongo -->

`<engine>` is `mongo/`: `MongoRepository`, the query translator and `sync-indexes.ts`.

<!-- @end-module:db-mongo -->

<!-- @module:db-postgres -->

`<engine>` is `postgres/`: `PostgresRepository`, the query translator, `schema/`, a PGlite helper and `migrate.ts`. Migrations are in `apps/api/migrations/`, configured by `drizzle.config.ts`.

<!-- @end-module:db-postgres -->

<!-- @module:auth -->

The auth module adds:

- **api:** `modules/auth/` — users, sessions, guards, and one repository folder per engine.
- **web:** `(auth)/login`, `(app)/dashboard`, `api/auth/*`, `lib/{session,csrf,auth-proxy,safe-redirect}.ts`. `proxy.ts` also protects routes and refreshes the token.

<!-- @end-module:auth -->

<!-- @module:base -->

Only in the base: `docs/` prd · plan · milestones/ · releases/ · FORKING, `scripts/live-check/`, `scripts/modules-matrix.mjs` and the `/scaffold` skill.

<!-- @end-module:base -->

Per-workspace detail: [apps/api](../apps/api/AGENTS.md), [apps/web](../apps/web/AGENTS.md), [packages/contracts](../packages/contracts/AGENTS.md), [packages/ui](../packages/ui/AGENTS.md).

## Request flow

A server-rendered page that reads data:

1. **Browser → web.** `src/proxy.ts` runs for dynamic routes. It validates or generates `x-request-id`, builds the per-request CSP nonce and security headers, and (with `auth`) checks the session cookie and refreshes the access token if needed.
2. **web → api.** A Server Component or route handler calls `apiGet` / `apiPost` from `src/lib/api-client.server.ts`. It sends `x-request-id` and, with `auth`, `Authorization: Bearer <access token>` (plus the client IP as `x-forwarded-for` and its `user-agent` on login, refresh and logout, [ADR-0017](adr/0017-refresh-grace-winner-pair-and-client-ip.md)), applies `API_TIMEOUT_MS`, and parses the response with the `@repo/contracts` schema. The browser never calls the api (`connect-src 'self'`).
3. **api middleware.** Request-id middleware stores the id in AsyncLocalStorage (every log line carries it), then helmet, CORS allowlist and the throttler run.
4. **Guards** (with `auth`). The global `JwtAuthGuard` verifies the JWT and checks the session is not revoked; `RolesGuard` checks `@Roles(...)`. `@Public()` opts a route out.
5. **Validation.** The global `ZodValidationPipe` validates body, query and params against DTOs built from contract schemas (`createZodDto`).
6. **Controller → service (only when there is logic beyond the port) → port.** Services and controllers depend on the `Repository` port from `infra/database/core`; filters and sort fields are whitelisted per repository.
7. **Adapter → DB.** The active adapter translates the query, runs it and maps driver errors to `DbError`s.
   Records are never removed by `Repository.delete()`: it sets `recordStatus` to `deleted`, and the port ignores those records ([ADR-0019](adr/0019-record-status-logical-delete.md)).
8. **Response.** Success bodies are the plain payload of the route's contract schema, with no wrapper: `@ZodResponse` serializes what the handler returns. A paginated list is `{ items, page, limit, total }` (the `paginated()` helper in `@repo/contracts`). The `successEnvelope()` helper (`{ data, meta? }`) exists in contracts, but no route uses it. Any error becomes `{ error: { code, message, details?, requestId } }` in `AllExceptionsFilter`: `DbNotFound` → 404, `DbConflict` → 409 with `details.field`, invalid input → 400, an oversized body → 413 `PAYLOAD_TOO_LARGE`, an unsupported body encoding → 415 `UNSUPPORTED_MEDIA_TYPE`, DB down → 503. Any other non-HTTP error is a logged 500 `INTERNAL`. A driver error never leaks.

## Contract-first flow

1. Add or change the schema in `packages/contracts/src/<name>/index.ts`; add the `tsdown.config.ts` entry and the `package.json` `exports` subpath for a new folder.
2. `pnpm --filter @repo/contracts build` — consumers read the built output, so type errors now show up in api and web.
3. **api:** `class XDto extends createZodDto(Schema) {}` for input, `@ZodResponse(...)` for output. OpenAPI comes from the same schemas.
4. **web:** pass the schema to `apiGet` / `apiPost`, and validate forms with it.
5. Fix every type error the change caused. Never redefine the shape in api or web.

<!-- @module:auth -->

## Auth flow (`auth` module)

<!-- @module:base -->

Design: [ADR-0006](./adr/0006-auth-jwt-rotating-refresh.md) (api) and [ADR-0009](./adr/0009-bff-session-cookie-csrf-key-rotation.md) (BFF).

<!-- @end-module:base -->

```
Browser            web (BFF)                         api
  │ POST /api/auth/login (form)
  ├──────────────▶ withCsrf: Origin / Sec-Fetch-Site
  │                POST /api/v1/auth/login ─────────▶ throttle per IP, lockout per account,
  │                                                   Argon2id verify, new session family
  │                ◀──────────────── access JWT (15 min) + opaque refresh token
  │ ◀── Set-Cookie: jose-encrypted {access, refresh}, httpOnly, Secure, SameSite=Lax
  │
  │ GET /dashboard
  ├──────────────▶ proxy.ts: decrypt cookie; access expires within skew?
  │                POST /api/v1/auth/refresh ───────▶ hash lookup, rotate (old revoked,
  │                                                   new token same family)
  │                ◀──────────────── new access + refresh
  │ ◀── re-encrypted cookie; page renders with apiGet(..., { token })
  │
  │ replay of a revoked refresh token (after the grace window)
  │                POST /api/v1/auth/refresh ───────▶ revoke the whole family → 401
  │ ◀── cookie cleared, redirect to /login
  │
  │ POST /api/auth/logout
  ├──────────────▶ withCsrf → POST /api/v1/auth/logout ─▶ revoke current session
  │ ◀── cookie cleared
```

- Access token: HS256 JWT, claims `sub`, `roles`, `sid`, 15 minutes.
- Refresh token: 256-bit opaque value, stored only as a SHA-256 hash; idle expiry 7 days, absolute 30 days per family.
- Lockout: 5 failures, then 60 s doubling to a 15 min cap; never permanent. Login errors are generic.
- RBAC: `user`, `admin`. The first admin comes from `pnpm --filter api seed:admin`.
- Key rotation for the cookie: `SESSION_SECRET_PREVIOUS` decrypts only.

<!-- @end-module:auth -->

## Module system

`modules.json` (schema `modules.schema.json`) lists each module in this tree with its `paths`, `deps`, `env`, `packageScripts` and the modules it requires or conflicts with. `pnpm modules:check` validates it; lint-staged runs the check.

<!-- @module:base -->

Design: [ADR-0011](./adr/0011-module-manifest-marker-pruning.md).

| Module        | Kind                                  | Default |
| ------------- | ------------------------------------- | ------- |
| `db-mongo`    | DB engine (exactly one)               | Yes     |
| `db-postgres` | DB engine (exactly one)               | No      |
| `auth`        | Optional; the reference for modules   | Yes     |
| `base`        | Optional; only serves the boilerplate | Yes     |

- **Manifest.** `modules.json` (schema `modules.schema.json`) lists each module's `paths`, `markers`, `deps`, `env`, `compose`, `docs`, `perfRoutes`, `packageScripts`, `packageExports`, `requires` and `conflicts` (`group:db` means "one module of that group").
- **Markers.** Whole-line regions: `// @module:<name>` … `// @end-module:<name>` in TS/JS/JSONC, `# @module:<name>` … `# @end-module:<name>` in YAML/env, `<!-- @module:<name> -->` … `<!-- @end-module:<name> -->` in Markdown. Regions may nest. In Markdown, a marker inside a table or a code block breaks it: split the table or block by module. Plain JSON has no comments, so the manifest covers `package.json`.
- **Inactive engine.** `db-postgres` ships commented out inside its regions (commented TS, commented `KEY=value` lines). Choosing it uncomments them. Its regions hold nothing else.
- **Check.** `pnpm modules:check`: schema, paths, balanced regions, known names, orphan markers, `requires` cycles, valid default selection; errors as `file:line`. lint-staged runs it for marked files.
- **Apply.** `pnpm modules:apply --db=<mongo|postgres> [--without=base,auth] [--dry-run]` deletes removed modules' paths, strips their regions, drops kept modules' marker lines, prunes `package.json` deps/scripts/exports and rewrites `modules.json`. `--without` accepts only optional modules still in the manifest: an unknown name or a DB engine exits 1 before any file changes. A second run with `--db` alone changes nothing. Then `pnpm install`; on Postgres also `pnpm --filter api db:generate`.
- **Clean start.** `--without=base` turns the tree into a child project: it deletes the base's own docs, ADRs and scripts, strips the `base` regions (this one included) and removes citations of base ADRs from docs and comments. A citation must be a parenthetical (`(ADR-0012)`, `…; ADR-0012)`) or a `See ADR-0012.` sentence, and a new ADR must be listed in the `paths` of `base`. `scripts/scaffold-docs.test.mjs` checks the result for the four combos. See [ADR-0021](./adr/0021-clean-start-for-child-projects.md).
- **Matrix.** `pnpm modules:matrix [combo]` proves the four combos in git worktrees of HEAD (lint, typecheck, test, api e2e tests, build, Playwright; Docker for Postgres). CI runs the same four combos as pruned trees when a change touches the module system, nightly and on manual dispatch.
- **Scaffold.** The `/scaffold` skill interviews, runs `apply` (dry-run first), writes `.env` secrets, runs the gates and writes an ADR. See [FORKING.md](./FORKING.md).

### Adding an optional module

`auth` is the reference.

1. Put the module's own code in its own folders (`apps/api/src/modules/<name>`, web route groups, `packages/contracts/src/<name>`) and list them in `paths`. Per-engine code goes in `<name>/mongo` and `<name>/postgres`, also listed under the matching `db-*` module's `paths`.
2. Wrap every touchpoint in a shared file in `@module:<name>` regions: the `app.module.ts` import and wiring, the env fragment in `env.schema.ts`, `.env.example`, compose services, vitest coverage globs, `turbo.json` env, web `proxy.ts` and env schema, contracts `tsdown.config.ts`. List each file in `markers`.
3. Add the entry to `modules.json`: `kind: "optional"`, `deps` per workspace (`"<ws>:dev"` for devDependencies), `env`, `compose`, `docs`, `requires` (`["group:db"]` if it persists data) and `conflicts`.
4. Run `pnpm modules:check`, then `pnpm modules:apply --db=mongo --without=<name> --dry-run` and read the summary.
5. Commit, then run `pnpm modules:matrix` (every combo must pass, with and without the module).
6. Document it in the nested `AGENTS.md` files, inside its regions (env rows in their own table), and record the decision in an ADR.

<!-- @end-module:base -->

### Adding a feature

Checklist for a feature that is part of the app itself:

1. Contract first: schemas in `packages/contracts/src/<name>/`, then `pnpm --filter @repo/contracts build`.
2. Repository port in `apps/api/src/modules/<name>/<name>.repository.ts` (abstract class; adapters map driver errors to `DbError`s).
3. The adapter in `modules/<name>/<engine>/`. The lint config allows driver imports only in those folders.
4. Vitest: add the new `src/modules/<name>/**` glob to the coverage `include` in `apps/api/vitest.config.mts`.
5. Tests: a repository spec (see [apps/api](../apps/api/AGENTS.md#database-rules)) and an e2e spec in `apps/api/test/`.
6. Docs: nested `AGENTS.md` and env rows; an ADR only if it adds a dependency or a trade-off.

<!-- @module:db-postgres -->

On Postgres, also add the tables to `src/infra/database/postgres/schema/` and run the api `db:generate` script.

<!-- @end-module:db-postgres -->

<!-- @module:base -->

In the base, also:

- Write one adapter per engine (`mongo/` and `postgres/`), with a spec for each, and bind them inside `@module:db-*` regions.
- If a module owns the feature, list the adapter folders in the `paths` of the matching `db-*` module and the shared files in `markers`.
- List each new `migrations/` file under the module that owns the table. Unlisted files are orphaned when pruning. Scaffold regenerates the journal for the selection.

<!-- @end-module:base -->

## Key behaviours

- **Config.** Env is validated with Zod at boot (api) and at boot and `next build` (web). Production rejects weak or example secrets, missing required vars and `CORS_ORIGIN=*`. Variables: [api](../apps/api/AGENTS.md#environment), [web](../apps/web/AGENTS.md#environment).
- **Errors.** One error envelope everywhere (see [Request flow](#request-flow)).
- **Observability.** `x-request-id` is validated or generated, propagated web → api and echoed back. Web and api share one rule from `@repo/contracts` (`REQUEST_ID_PATTERN`: 1-64 chars of `[A-Za-z0-9._-]`), so an external trace id survives the round trip. Logs are JSON lines with `requestId`; with auth, the guard binds `userId` to every later line of the request. Authorization headers, cookies, `x-api-key`, passwords, password and token hashes, tokens, secrets and DB URIs are redacted, at the top level and up to two levels deep. `/api/v1/health/live` checks only the process; `/api/v1/health/ready` checks the active DB. The web health route is `/api/health`.
- **Data access.** Features use the core ports only. Filters accept whitelisted fields and the operators `eq ne in gt gte lt lte contains`; `contains` input is escaped. Every adapter passes the shared repository contract suite. Schema changes run only through explicit commands, never on boot.
- **Web security.** Security headers everywhere. CSP with nonces on dynamic routes and a tested nonce-less policy on static routes ([ADR-0008](./adr/0008-csp-static-vs-dynamic-routes.md), [ADR-0010](./adr/0010-dynamic-global-not-found.md)). No `NEXT_PUBLIC_*` variables.
- **Containers.** `turbo prune` multi-stage builds onto a distroless, non-root runtime with `HEALTHCHECK`; base images pinned by digest; DB users are least-privilege ([ADR-0012](./adr/0012-docker-turbo-prune-compose.md), [ADR-0014](./adr/0014-distroless-runtime-image.md), [ADR-0016](./adr/0016-remove-libssl-from-runtime.md)).
- **Performance.** `perf-budgets.json` budgets first-load JS per route, Lighthouse scores (median of 3) and image sizes, from the measured [baseline](./perf/baseline.md). Budgets can be raised, never removed or zeroed ([ADR-0015](./adr/0015-performance-budget-policy.md)).
- **Supply chain.** Exact pins, pnpm `minimumReleaseAge`, opt-in install scripts. CI runs gitleaks, CodeQL, `pnpm audit` (with expiring exceptions) and dependency-review; actions are pinned by SHA with least-privilege permissions. See [SECURITY.md](../SECURITY.md).

<!-- @module:base -->

## Traceability (PRD → ADR / doc)

| PRD decision                                                              | Recorded in                                                                                                                                                    |
| ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| §4.1 pnpm + Turborepo, Node 24, one TS version, Vitest only (NFR-QUAL-4)  | [ADR-0001](./adr/0001-monorepo-and-tooling.md)                                                                                                                 |
| §4.1 ESLint flat config + separate formatter, both run by Bun             | [ADR-0001](./adr/0001-monorepo-and-tooling.md), [ADR-0024](./adr/0024-adopt-bun-static-tools.md)                                                               |
| NFR-QUAL-3 husky + lint-staged pre-commit                                 | [DEVELOPMENT-RULES](./DEVELOPMENT-RULES.md#tests)                                                                                                              |
| §4.1 Zod contracts as single source of truth                              | [ADR-0002](./adr/0002-zod-contracts-single-source.md), [Contract-first flow](#contract-first-flow)                                                             |
| §4.1 Zod validation pipe, OpenAPI from Zod, no class-validator            | [ADR-0003](./adr/0003-validation-openapi-from-zod.md)                                                                                                          |
| §4.1 error envelope, request id, pino redaction (FR-4.2, FR-4.3)          | [Request flow](#request-flow), [Key behaviours](#key-behaviours)                                                                                               |
| FR-4.1 `/health/live` vs `/health/ready`                                  | [Key behaviours](#key-behaviours), [apps/api](../apps/api/AGENTS.md#folder-roles)                                                                              |
| NFR-SEC-1 env validated, production rules                                 | [Key behaviours](#key-behaviours), [apps/api](../apps/api/AGENTS.md#environment)                                                                               |
| FR-3, §4.2 DB ports, one engine per app, Mongoose default                 | [ADR-0004](./adr/0004-db-ports-and-adapters.md)                                                                                                                |
| FR-3.4 Drizzle, explicit migrations                                       | [ADR-0005](./adr/0005-drizzle-postgres-adapter.md)                                                                                                             |
| FR-2.1–2.7, FR-2.9 auth (Argon2id, JWT, rotation, lockout, RBAC, seed)    | [ADR-0006](./adr/0006-auth-jwt-rotating-refresh.md), [Auth flow](#auth-flow-auth-module)                                                                       |
| FR-2.8, FR-2.10 BFF cookie, CSRF, shared form schemas                     | [ADR-0009](./adr/0009-bff-session-cookie-csrf-key-rotation.md)                                                                                                 |
| §4.1 packages/ui tokens + shadcn                                          | [ADR-0007](./adr/0007-shared-ui-package-tailwind-tokens-shadcn.md)                                                                                             |
| NFR-SEC-2, NFR-SEC-3 headers + tested CSP                                 | [ADR-0008](./adr/0008-csp-static-vs-dynamic-routes.md), [ADR-0010](./adr/0010-dynamic-global-not-found.md)                                                     |
| FR-1 module manifest, markers, scaffold                                   | [ADR-0011](./adr/0011-module-manifest-marker-pruning.md), [Module system](#module-system)                                                                      |
| NFR-DEP-1, NFR-DEP-2 images and compose                                   | [ADR-0012](./adr/0012-docker-turbo-prune-compose.md), [ADR-0014](./adr/0014-distroless-runtime-image.md), [ADR-0016](./adr/0016-remove-libssl-from-runtime.md) |
| NFR-MAINT-1, NFR-MAINT-2, NFR-SEC-4, NFR-SEC-5 CI, Renovate, supply chain | [ADR-0013](./adr/0013-central-platform-config-ci.md)                                                                                                           |
| NFR-SEC-6 blocking severities and exceptions                              | [SECURITY.md](../SECURITY.md)                                                                                                                                  |
| NFR-SEC-7 tunable but non-disableable controls                            | [Overview](#overview) principles, [DEVELOPMENT-RULES](./DEVELOPMENT-RULES.md#security)                                                                         |
| NFR-QUAL-1, NFR-QUAL-2 gates and coverage                                 | [DEVELOPMENT-RULES](./DEVELOPMENT-RULES.md#tests)                                                                                                              |
| NFR-PERF-1–4 performance budgets                                          | [ADR-0015](./adr/0015-performance-budget-policy.md)                                                                                                            |
| NFR-MAINT-3 immutable ADRs                                                | [ADR index](./adr/README.md)                                                                                                                                   |
| NFR-DX-1, NFR-DX-2 clone-and-run, agent-ready docs                        | [README](../README.md#quick-start), [AGENTS.md](../AGENTS.md)                                                                                                  |
| §4.3 optional integrations                                                | [Optional integrations](#optional-integrations-documented-not-installed)                                                                                       |
| §8 fork and migration model                                               | [FORKING.md](./FORKING.md)                                                                                                                                     |

<!-- @end-module:base -->
