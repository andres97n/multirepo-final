# multirepo-final

<!-- @module:base -->

A reusable **monorepo boilerplate**: clone it to start each new project. The database engine and the auth module are removable.

<!-- @end-module:base -->

A **NestJS + Next.js + TypeScript monorepo** with:

- a NestJS 11 api and a Next.js 16 web app (BFF) sharing Zod contracts;
- one database engine behind ports;
- strict gates (lint, typecheck, coverage, e2e), secure defaults, request-id logging, health checks;
- distroless Docker images, CI through reusable workflows, Renovate and performance budgets;
- docs written so AI agents can extend it correctly.

<!-- @module:base -->

Why: every new project starts from the same tested base instead of re-deciding the same things. Requirements: [docs/prd.md](docs/prd.md).

<!-- @end-module:base -->

Architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Agents start at [AGENTS.md](AGENTS.md).

## Prerequisites

- Node 24 (`.nvmrc`) and pnpm 11 (`packageManager`; other package managers are refused).
- Docker, for the dev database, the prod-like stack and tests on a real database.

## Quick start

```bash
pnpm install
cp apps/api/.env.example apps/api/.env          # dev defaults work as is
cp apps/web/.env.example apps/web/.env.local
pnpm dev:db                                     # the DB engine, from compose.dev.yaml
pnpm --filter @repo/contracts build             # dev servers read the built contracts
pnpm dev                                        # api :3001, web :3000
```

<!-- @module:db-postgres -->

On Postgres, apply the migrations before `pnpm dev`, and again after each new one:

```bash
pnpm --filter api db:migrate
```

<!-- @end-module:db-postgres -->

- `pnpm build` needs the web variables in `apps/web/.env.local`. See [apps/web](apps/web/AGENTS.md#environment).
- Health: http://localhost:3001/api/v1/health/ready and http://localhost:3000/api/health. OpenAPI: http://localhost:3001/api/docs.

<!-- @module:auth -->

With the auth module:

- `pnpm build` also needs `APP_ORIGIN` and `SESSION_SECRET` (at least 32 bytes). `next build` runs in production mode, which rejects a secret containing `example`, so replace the example value in the copied file.
- First admin: `pnpm --filter api seed:admin`, then log in at http://localhost:3000/login.
- Without `JWT_ACCESS_SECRET` the api signs with a per-process dev key (sessions end on restart). Production requires a real one.

<!-- @end-module:auth -->

<!-- @module:base -->

To use Postgres instead of Mongo, pick it with `/scaffold` or `pnpm modules:apply --db=postgres` (see below).

## Choosing modules

| Module        | What                                           | Default |
| ------------- | ---------------------------------------------- | ------- |
| `db-mongo`    | Mongoose adapter                               | Yes     |
| `db-postgres` | Drizzle adapter, explicit migrations           | No      |
| `auth`        | users, sessions, RBAC, BFF login (reference)   | Yes     |
| `base`        | the plan, history and tests of the boilerplate | Yes     |

New project: run the `/scaffold` skill (Claude Code or OpenCode). It interviews you, prunes the tree, writes `.env` secrets, runs the gates and records an ADR. By hand:

```bash
pnpm modules:apply --db=postgres --without=base,auth --dry-run   # read the summary
pnpm modules:apply --db=postgres --without=base,auth
pnpm install
pnpm --filter api db:generate                               # Postgres only
```

The whole new-project and update flow is in [docs/FORKING.md](docs/FORKING.md).

<!-- @end-module:base -->

## Scripts

| Script                                       | What                                                  |
| -------------------------------------------- | ----------------------------------------------------- |
| `pnpm dev` / `pnpm dev:db`                   | apps in watch mode / selected DB via compose.dev.yaml |
| `pnpm build`                                 | build every workspace                                 |
| `pnpm lint` / `pnpm typecheck`               | ESLint (0 warnings) / strict `tsc`                    |
| `pnpm test` / `pnpm test:coverage`           | Vitest / with coverage thresholds (CI)                |
| `pnpm test:e2e`                              | api e2e (supertest)                                   |
| `pnpm test:e2e:web` / `pnpm test:e2e:web:ui` | Playwright on the production build / in UI mode       |
| `pnpm test:scripts`                          | `node:test` for `scripts/`                            |
| `pnpm format` / `pnpm format:check`          | Prettier write / check                                |
| `pnpm docs:check`                            | links, anchors, `pnpm` scripts, env tables, ADR index |
| `pnpm modules:check`                         | module manifest                                       |
| `pnpm docker:smoke`                          | build and run the stack, check it, tear down          |
| `pnpm perf:*`                                | performance budgets (see below)                       |

<!-- @module:base -->

| Script                | What                                      |
| --------------------- | ----------------------------------------- |
| `pnpm modules:list`   | modules and the current selection         |
| `pnpm modules:apply`  | prune the tree to a module selection      |
| `pnpm modules:matrix` | prove the four module combos in worktrees |

<!-- @end-module:base -->

<!-- @module:db-mongo -->

| Script                              | What                        |
| ----------------------------------- | --------------------------- |
| `pnpm --filter api db:sync-indexes` | Mongo indexes (deploy step) |

<!-- @end-module:db-mongo -->

<!-- @module:db-postgres -->

| Script                                         | What                                |
| ---------------------------------------------- | ----------------------------------- |
| `pnpm --filter api db:generate` / `db:migrate` | Postgres migrations (explicit step) |

<!-- @end-module:db-postgres -->

<!-- @module:auth -->

| Script                         | What                          |
| ------------------------------ | ----------------------------- |
| `pnpm --filter api seed:admin` | create the first admin (auth) |

<!-- @end-module:auth -->

## Run with Docker

Production-like stack (api, web and the database) from `compose.yaml`. See ADR-0012.

1. Create the env files from their examples and replace every example password and secret (`openssl rand -base64 48`):

```bash
cp docker/api.env.example docker/api.env
cp docker/web.env.example docker/web.env
```

<!-- @module:db-mongo -->

```bash
cp docker/mongo.env.example docker/mongo.env   # root + app user passwords
```

<!-- @end-module:db-mongo -->

<!-- @module:db-postgres -->

```bash
cp docker/postgres.env.example docker/postgres.env   # superuser + app role passwords
```

<!-- @end-module:db-postgres -->

2. Start the stack:

```bash
docker compose up -d --build --wait        # api :3001, web :3000 on 127.0.0.1, all healthy
docker compose down                        # add -v to drop the database volume
pnpm docker:smoke                          # build, start, check health/non-root/leaks/SIGTERM, tear down
```

<!-- @module:db-postgres -->

On Postgres, apply the migrations once the stack is up (the image entrypoint is node):

```bash
docker compose run --rm api dist/infra/database/postgres/migrate.js
```

<!-- @end-module:db-postgres -->

<!-- @module:base -->

Each database env file belongs to its engine module, and `modules:apply` removes the other one. Until then, both databases run and need their file.

<!-- @end-module:base -->

The api connects to the database as the least-privilege `app` user.

`docker/api.env` and `docker/web.env` use the api and web variables ([api](apps/api/AGENTS.md#environment), [web](apps/web/AGENTS.md#environment)). The database container uses:

<!-- @module:db-mongo -->

| Var                          | File               | Purpose                                                         |
| ---------------------------- | ------------------ | --------------------------------------------------------------- |
| `MONGO_INITDB_ROOT_USERNAME` | `docker/mongo.env` | Mongo root user (setting it turns on authentication)            |
| `MONGO_INITDB_ROOT_PASSWORD` | `docker/mongo.env` | Mongo root password                                             |
| `MONGO_APP_PASSWORD`         | `docker/mongo.env` | password of the `app` user; must match `MONGO_URI` in `api.env` |

<!-- @end-module:db-mongo -->

<!-- @module:db-postgres -->

| Var                 | File                  | Purpose                                               |
| ------------------- | --------------------- | ----------------------------------------------------- |
| `POSTGRES_PASSWORD` | `docker/postgres.env` | superuser password (provisioning only)                |
| `APP_DB_PASSWORD`   | `docker/postgres.env` | password of the `app` role; must match `DATABASE_URL` |

<!-- @end-module:db-postgres -->

<!-- @module:auth -->

`APP_ORIGIN` is baked into the web image at build time (`APP_ORIGIN=https://app.example.com docker compose build web`) and must match `docker/web.env`.

<!-- @end-module:auth -->

## Performance budgets

`perf-budgets.json` sets, per project, first-load client JS per route (gzip KB), Lighthouse CI minimum scores and Docker image sizes. Values come from the measured baseline in [docs/perf/baseline.md](docs/perf/baseline.md) ([ADR-0015](docs/adr/0015-performance-budget-policy.md)). You can raise a budget in a PR that gives the reason. The schema forbids removing a section or setting a budget to 0 or `null`.

```bash
pnpm perf:check                                # schema + lighthouserc files in sync
pnpm turbo run build --filter=web... && pnpm perf:bundle   # first-load JS per route (blocks CI)
pnpm perf:lhci                                 # LHCI, 3 runs median, desktop + mobile on / (needs Chrome or CHROME_PATH)
pnpm docker:smoke && pnpm perf:images          # image sizes vs images.*.maxMb (blocks CI; advisory locally on the containerd store)
pnpm perf:config write                         # regenerate lighthouserc*.json after editing perf-budgets.json
pnpm perf:api                                  # optional: p50/p95/p99 against a running api (not in CI)
```

Lighthouse runs in `warn` mode: a low score annotates the PR but does not fail it. To make it blocking, set `"lighthouse": { "mode": "error" }` and run `pnpm perf:config write` once 10 green `main` runs show each score varying by 0.05 or less (ADR-0015).

## More

- [AGENTS.md](AGENTS.md): instructions for AI agents (and a fast map for humans).
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · [docs/DEVELOPMENT-RULES.md](docs/DEVELOPMENT-RULES.md)
- [docs/adr/](docs/adr/README.md): decision records.
- [SECURITY.md](SECURITY.md) · [CHANGELOG.md](CHANGELOG.md)
