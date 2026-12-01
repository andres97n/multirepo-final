# multirepo-final

NestJS + Next.js + TypeScript monorepo boilerplate. See [docs/prd.md](docs/prd.md) and [docs/plan.md](docs/plan.md).

## Quick start

```bash
pnpm install
pnpm lint && pnpm typecheck
pnpm dev:db   # MongoDB for local dev (compose.dev.yaml)
```

(Full quick start arrives with M15.)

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

`APP_ORIGIN` is baked into the web image at build time (`APP_ORIGIN=https://app.example.com docker compose build web`) and must match `docker/web.env`.

## Performance budgets

`perf-budgets.json` sets, per project, first-load client JS per route (gzip KB), Lighthouse CI minimum scores and Docker image sizes. Values come from the measured baseline in [docs/perf/baseline.md](docs/perf/baseline.md), and the policy is [ADR-0015](docs/adr/0015-performance-budget-policy.md). You can raise a budget in a PR that gives the reason. The schema forbids removing a section or setting a budget to 0 or `null`.

```bash
pnpm perf:check                                # schema + lighthouserc files in sync
pnpm turbo run build --filter=web... && pnpm perf:bundle   # first-load JS per route (blocks CI)
pnpm perf:lhci                                 # LHCI, 3 runs median, desktop + mobile on / (needs Chrome or CHROME_PATH)
pnpm docker:smoke && pnpm perf:images          # image sizes vs images.*.maxMb (blocks CI)
pnpm perf:config write                         # regenerate lighthouserc*.json after editing perf-budgets.json
pnpm perf:api                                  # optional: p50/p95/p99 against a running api (not in CI)
```

Lighthouse runs in `warn` mode: a low score annotates the PR but does not fail it. To make it blocking, set `"lighthouse": { "mode": "error" }` and run `pnpm perf:config write`, after the calibration in ADR-0015.
