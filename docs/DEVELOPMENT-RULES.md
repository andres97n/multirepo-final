# Development rules

Do and don't, per area. The short list is in [AGENTS.md](../AGENTS.md#rules-for-agents); this file gives the detail. How the parts fit is in [ARCHITECTURE.md](./ARCHITECTURE.md). Workspace how-tos are in each workspace's `AGENTS.md`.

## General

- **Do** keep every gate green on each commit: `pnpm lint`, `pnpm typecheck`, `pnpm test:coverage`, `pnpm build`.
- **Do** keep a module's code in its own folders; shared files only wire it. Run `pnpm modules:check` after touching `modules.json`.
- **Don't** start dev servers or watchers by hand to verify something; use the tests or a [live check](#live-verification).
- **Don't** commit or push unless the user asks.

<!-- @module:base -->

In the base:

- **Do** keep it generic. A change that only fits one kind of project goes to that project.
- **Do** put a module's code and docs in shared files only inside its `@module:<name>` regions, then run `pnpm modules:check`. Prose that only serves the boilerplate goes in a `base` region. In Markdown, leave a blank line around each marker and never put one inside a table or a code block.

<!-- @end-module:base -->

## api

- **Do** build DTOs from contract schemas (`createZodDto`) and annotate responses with `@ZodResponse`.
- **Do** throw Nest HTTP exceptions or `DbError`s; the global filter turns them into the envelope.
- **Do** add new env vars to a Zod fragment, `.env.example` and the [Environment](../apps/api/AGENTS.md#environment) table together.
- **Don't** read `process.env` in app code; inject `APP_CONFIG`. Only `src/config/` and the standalone CLIs read it.
- **Don't** import `passport`, `class-validator`, `class-transformer` or `bcrypt`.

<!-- @module:auth -->

With `auth`: **do** mark public routes with `@Public()` and admin routes with `@Roles('admin')`.

<!-- @end-module:auth -->

## web

- **Do** fetch data server-side with `apiGet` / `apiPost` and a contract schema.
- **Do** add a new static page to the `src/proxy.ts` matcher exclusions and confirm it stays ○ in the build output.
- **Do** read env only through `src/lib/env.ts`.
- **Don't** call the api from client components or add `NEXT_PUBLIC_*` variables.
- **Don't** add `unsafe-eval` or loosen the CSP to fix a violation; find the inline script or eval source instead.

<!-- @module:auth -->

With `auth`:

- **Do** wrap cookie-authenticated mutating route handlers in `withCsrf` and register them in the handler test.
- **Don't** put tokens anywhere but the encrypted cookie.

<!-- @end-module:auth -->

## contracts

- **Do** define every HTTP request and response shape here first, with colocated tests.
- **Do** add a `tsdown.config.ts` entry and an `exports` subpath for a new folder; `pnpm --filter @repo/contracts check:exports` must pass.
- **Don't** import from api or web, or re-export an optional module from `src/index.ts`.

## ui

- **Do** keep primitives generic and unbranded, styled only with tokens (no raw colors).
- **Do** give every primitive a test with a zero-violation axe check.
- **Don't** import Next.js or any app framework; business components stay in `apps/web`.

## db

- **Do** depend on the `infra/database/core` ports only; driver imports stay inside their adapter folder (`pnpm lint` enforces it).
- **Do** whitelist filter and sort fields per repository and run the shared repository contract suite for each adapter.
- **Do** keep coverage ≥ 85% on `infra/database/**`.
- **Don't** wire a second engine in one app without an ADR.

<!-- @module:db-mongo -->

Mongo: **don't** turn on `autoIndex` in production; run `pnpm --filter api db:sync-indexes` on deploy.

<!-- @end-module:db-mongo -->

<!-- @module:db-postgres -->

Postgres: **do** generate migrations with `pnpm --filter api db:generate` and apply them with `pnpm --filter api db:migrate`. **Don't** run them on boot.

<!-- @end-module:db-postgres -->

## Security

- **Do** make new controls configurable through validated env, with safe defaults.
- **Don't** add a switch that turns a default protection off (helmet, CSP, CSRF, throttling, lockout, redaction, production secret rules).
- **Don't** log secrets: authorization headers, cookies, passwords and tokens. Log `userId` or a hashed email instead.
- **Don't** commit real secrets. Example values must look like examples; production rejects them.
- **Do** record an accepted finding in `.security/exceptions.json` with an expiry (see [SECURITY.md](../SECURITY.md#exceptions)).

## Tests

- **Do** use Vitest (unit, integration, api e2e with supertest) and Playwright (web e2e); no other runner.
- **Do** keep 0 lint warnings, strict typecheck and no `any`.
- **Do** pass `--no-script` when you call `bun fmt`, `bun lint` or `bun check` directly: without it Bun runs the `package.json` script of that name. `bun test` and `bun install` are not used here.
- **Do** stay at or above the coverage thresholds in each workspace's vitest config (`pnpm test:coverage` is what CI runs).
- **Do** use the in-memory database in unit tests; prove the real engine with a [live check](#live-verification).
- **Do** let the pre-commit hook run (husky + lint-staged: `bun fmt`, `bun lint`, `modules:check`, `docs:check`). Never use `--no-verify`.
- **Don't** use `test.only`, `test.skip` or `waitForTimeout` in Playwright specs.

## Docs

- **Do** update docs in the same PR as the change: the workspace `AGENTS.md`, env tables, README scripts.
- **Do** run `pnpm docs:check` (links, anchors, `pnpm` scripts, env tables, ADR index). CI and the pre-commit hook run it too.
- **Do** write an ADR for a non-trivial decision: a new dependency or tool, a security trade-off, a new module, a changed default, or anything a later reader would ask "why?" about. Use the `/adr` skill.
- **Don't** rewrite an accepted ADR. Supersede it with a new one and update only the status lines.
- **Don't** put secrets, personal paths or local tool-state folders in docs.
- **Do** keep the root `AGENTS.md` under 150 lines; put detail here or in the workspace `AGENTS.md` and link to it.

## Deps

- **Do** pin versions exactly; pnpm `minimumReleaseAge` blocks fresh releases.
- **Don't** add a dependency for something a few lines can do.
- **Don't** enable install scripts unless the package needs them (`allowBuilds` in `pnpm-workspace.yaml`).
- **Do** let Renovate propose upgrades (preset in platform-config); hold a package back only in `renovate.json` `packageRules`.

## Live verification

Anything that needs a running process or a real DB goes through a one-shot command that cleans up after itself, never a dev server or watcher started by hand. `pnpm docker:smoke` builds and runs the whole stack, checks it and tears it down (Docker must be running).

<!-- @module:base -->

The base also has one-shot scripts in `scripts/live-check/`, which cover both engines:

```bash
bash scripts/live-check/api-health.sh postgres   # or: mongo
bash scripts/live-check/modules-postgres.sh auth # or: no-auth — a tree pruned by modules:apply (HEAD) on real Postgres
bash scripts/live-check/docker-postgres.sh       # docker:smoke on a copy of the working tree pruned to Postgres without auth
```

- Needs Docker running. Each script uses its own compose project (`lc-<task>`) and spare ports (Postgres 5433, Mongo 27018, API 3915), so unrelated containers and a local Mongo on the default ports are never touched.
- Hard timeout 480 s. It always tears down (containers and volumes removed, temporarily edited marker files reverted) and exits non-zero if a check fails. Logs go to `.tasks/.result/logs/`.
- New checks reuse `scripts/live-check/lib.sh` (`lc_init`, `lc_wait_for`, `lc_start_api`, `lc_res`, `lc_finish`).

<!-- @end-module:base -->
