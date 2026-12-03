# multirepo-final

A reusable **NestJS + Next.js + TypeScript monorepo boilerplate**. Clone it to start a project that has, from day one:

- a NestJS 11 api and a Next.js 16 web app (BFF) sharing Zod contracts;
- one database engine behind ports (MongoDB by default, or Postgres) and an optional auth module, both removable;
- strict gates (lint, typecheck, coverage, e2e), secure defaults, request-id logging, health checks;
- distroless Docker images, CI through reusable workflows, Renovate and performance budgets;
- docs written so AI agents can extend it correctly.

Why: every new project starts from the same tested base instead of re-deciding the same things. Requirements: [docs/prd.md](docs/prd.md). Architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Agents start at [AGENTS.md](AGENTS.md).

## Prerequisites

- Node 24 (`.nvmrc`) and pnpm 11 (`packageManager`; other package managers are refused).
- Docker, for the dev database, the prod-like stack and the Postgres tests.

## Quick start

```bash
pnpm install
cp apps/api/.env.example apps/api/.env          # dev defaults work as is
cp apps/web/.env.example apps/web/.env.local
pnpm dev:db                                     # the selected DB engine (MongoDB on 127.0.0.1:27017 in the base)
pnpm --filter @repo/contracts build             # dev servers read the built contracts
pnpm dev                                        # api :3001, web :3000
```

- `pnpm build` needs `API_URL` in `apps/web/.env.local`, plus `APP_ORIGIN` and `SESSION_SECRET` (at least 32 bytes) with the auth module. `next build` runs in production mode, which rejects a secret containing `example`, so replace the example value in the copied file. See [apps/web](apps/web/AGENTS.md#environment).

- Health: http://localhost:3001/api/v1/health/ready and http://localhost:3000/api/health. OpenAPI: http://localhost:3001/api/docs.
- First admin (auth module): `pnpm --filter api seed:admin`, then log in at http://localhost:3000/login.
- Without `JWT_ACCESS_SECRET` the api signs with a per-process dev key (sessions end on restart). Production requires a real one.
- Postgres instead of Mongo: pick it with `/scaffold` or `pnpm modules:apply --db=postgres` (see below).

## Choosing modules

| Module        | What                                         | Default |
| ------------- | -------------------------------------------- | ------- |
| `db-mongo`    | Mongoose adapter                             | Yes     |
| `db-postgres` | Drizzle adapter, explicit migrations         | No      |
| `auth`        | users, sessions, RBAC, BFF login (reference) | Yes     |

New project: run the `/scaffold` skill (Claude Code or OpenCode). It interviews you, prunes the tree, writes `.env` secrets, runs the gates and records an ADR. By hand:

```bash
pnpm modules:apply --db=postgres --without=auth --dry-run   # read the summary
pnpm modules:apply --db=postgres --without=auth
pnpm install
pnpm --filter api db:generate                               # Postgres only
```

The whole new-project and update flow is in [docs/FORKING.md](docs/FORKING.md).

## Scripts

| Script                                         | What                                                  |
| ---------------------------------------------- | ----------------------------------------------------- |
| `pnpm dev` / `pnpm dev:db`                     | apps in watch mode / selected DB via compose.dev.yaml |
| `pnpm build`                                   | build every workspace                                 |
| `pnpm lint` / `pnpm typecheck`                 | ESLint (0 warnings) / strict `tsc`                    |
| `pnpm test` / `pnpm test:coverage`             | Vitest / with coverage thresholds (CI)                |
| `pnpm test:e2e`                                | api e2e (supertest)                                   |
| `pnpm test:e2e:web` / `pnpm test:e2e:web:ui`   | Playwright on the production build / in UI mode       |
| `pnpm test:scripts`                            | `node:test` for `scripts/`                            |
| `pnpm format` / `pnpm format:check`            | Prettier write / check                                |
| `pnpm docs:check`                              | links, anchors, `pnpm` scripts, env tables, ADR index |
| `pnpm modules:check`                           | module manifest and marker regions                    |
| `pnpm modules:list`                            | modules and the current selection                     |
| `pnpm modules:apply`                           | prune the tree to a module selection                  |
| `pnpm modules:matrix`                          | prove the four module combos in worktrees             |
| `pnpm docker:smoke`                            | build and run the stack, check it, tear down          |
| `pnpm perf:*`                                  | performance budgets (see below)                       |
| `pnpm --filter api db:sync-indexes`            | Mongo indexes (deploy step)                           |
| `pnpm --filter api db:generate` / `db:migrate` | Postgres migrations (explicit step)                   |
| `pnpm --filter api seed:admin`                 | create the first admin (auth)                         |

## Run with Docker

Production-like stack (api, web and the selected database) from `compose.yaml`. See ADR-0012.

```bash
cp docker/api.env.example docker/api.env   # fill JWT_ACCESS_SECRET (openssl rand -base64 48)
cp docker/web.env.example docker/web.env   # fill SESSION_SECRET (openssl rand -base64 48)
cp docker/mongo.env.example docker/mongo.env       # root + app user passwords; MONGO_URI in api.env uses the app one
cp docker/postgres.env.example docker/postgres.env # superuser + app role passwords; DATABASE_URL uses the app one
docker compose up -d --build --wait        # api :3001, web :3000 on 127.0.0.1, all healthy
docker compose run --rm api dist/infra/database/postgres/migrate.js        # Postgres only: migrations (entrypoint is node)
docker compose down                        # add -v to drop the database volume
pnpm docker:smoke                          # build, start, check health/non-root/leaks/SIGTERM, tear down
```

Each database env file belongs to its engine module, and `modules:apply` removes the other one. Until then, both databases run and need their file. Mongo runs with authentication; the api connects as the least-privilege `app` user on both engines. Never reuse the example passwords.

`docker/api.env` and `docker/web.env` use the api and web variables ([api](apps/api/AGENTS.md#environment), [web](apps/web/AGENTS.md#environment)). The database containers use:

| Var                          | File                  | Purpose                                                         |
| ---------------------------- | --------------------- | --------------------------------------------------------------- |
| `MONGO_INITDB_ROOT_USERNAME` | `docker/mongo.env`    | Mongo root user (setting it turns on authentication)            |
| `MONGO_INITDB_ROOT_PASSWORD` | `docker/mongo.env`    | Mongo root password                                             |
| `MONGO_APP_PASSWORD`         | `docker/mongo.env`    | password of the `app` user; must match `MONGO_URI` in `api.env` |
| `POSTGRES_PASSWORD`          | `docker/postgres.env` | superuser password (provisioning only)                          |
| `APP_DB_PASSWORD`            | `docker/postgres.env` | password of the `app` role; must match `DATABASE_URL`           |

`APP_ORIGIN` is baked into the web image at build time (`APP_ORIGIN=https://app.example.com docker compose build web`) and must match `docker/web.env`.

## Performance budgets

`perf-budgets.json` sets, per project, first-load client JS per route (gzip KB), Lighthouse CI minimum scores and Docker image sizes. Values come from the measured baseline in [docs/perf/baseline.md](docs/perf/baseline.md), and the policy is [ADR-0015](docs/adr/0015-performance-budget-policy.md). You can raise a budget in a PR that gives the reason. The schema forbids removing a section or setting a budget to 0 or `null`.

```bash
pnpm perf:check                                # schema + lighthouserc files in sync
pnpm turbo run build --filter=web... && pnpm perf:bundle   # first-load JS per route (blocks CI)
pnpm perf:lhci                                 # LHCI, 3 runs median, desktop + mobile on / (needs Chrome or CHROME_PATH)
pnpm docker:smoke && pnpm perf:images          # image sizes vs images.*.maxMb (blocks CI; advisory locally on the containerd store)
pnpm perf:config write                         # regenerate lighthouserc*.json after editing perf-budgets.json
pnpm perf:api                                  # optional: p50/p95/p99 against a running api (not in CI)
```

Lighthouse runs in `warn` mode: a low score annotates the PR but does not fail it. To make it blocking, set `"lighthouse": { "mode": "error" }` and run `pnpm perf:config write`, after the calibration in ADR-0015.

## More

- [AGENTS.md](AGENTS.md): instructions for AI agents (and a fast map for humans).
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · [docs/DEVELOPMENT-RULES.md](docs/DEVELOPMENT-RULES.md) · [docs/FORKING.md](docs/FORKING.md)
- [docs/adr/](docs/adr/README.md): decision records.
- [SECURITY.md](SECURITY.md) · [CHANGELOG.md](CHANGELOG.md)
