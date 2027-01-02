# Changelog

All notable changes to this project are documented here. Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning follows [Semantic Versioning](https://semver.org/).

<!-- @module:base -->

**Format.** One section per release, `## [x.y.z] - YYYY-MM-DD`, newest first. Each entry names its commit and sits under one of four category headings, which tell a child project whether to pull it (see [docs/FORKING.md](docs/FORKING.md#read-the-changelog)):

- `### Security`: vulnerability fixes, critical dependency bumps, hardening. Almost always propagate.
- `### Tooling`: lint, TypeScript, Turbo, CI, scripts, perf and docs tooling. Propagate if it fits the child.
- `### Architecture`: structure changes (module system, image layout, ports, flows). Only if the child needs it.
- `### Base feature`: work that exists only to build and test the base. Never propagate.

Entries before 0.14.0 under `Added`, `Changed` or `Fixed` predate the categories and are left as written.

## [Unreleased]

## [2.0.0] - 2027-01-01

_PostgreSQL 18. Breaking for existing installs: a 17 data volume does not start on 18._

### Architecture

- **2027-01-01 20:15 — `eb0017c`: PostgreSQL 18 (M19)** ([ADR-0025](docs/adr/0025-postgres-18.md), [M19](docs/milestones/M19-postgres-18.md), #84) — `compose.dev.yaml` and `compose.yaml` move from 17 to 18, and the data volume mounts at `/var/lib/postgresql`. **Breaking:** a 17 volume does not start on 18. **Upgrade:** for development use `-f compose.dev.yaml`, for the prod-like stack `-f compose.yaml`.
  - To keep the data, dump **before** you pull this change:

    ```bash
    docker compose -f compose.dev.yaml up -d --wait postgres
    docker compose -f compose.dev.yaml exec postgres pg_dump -U postgres -d app -Fc -f /tmp/app.dump
    docker compose -f compose.dev.yaml cp postgres:/tmp/app.dump ./app.dump
    ```

  - Remove the old volume (this deletes its data). `docker volume ls` shows its name, `<project>_postgres-data`:

    ```bash
    docker compose -f compose.dev.yaml down
    docker volume rm <project>_postgres-data
    ```

  - Pull the change, then start 18. To restore, wait until `pg_isready -h 127.0.0.1` succeeds inside the container, then:

    ```bash
    docker compose -f compose.dev.yaml up -d --wait postgres
    docker compose -f compose.dev.yaml cp ./app.dump postgres:/tmp/app.dump
    docker compose -f compose.dev.yaml exec postgres pg_restore -U postgres -d app --exit-on-error /tmp/app.dump
    ```

    The dump covers the `app` database only. In Git Bash, set `MSYS_NO_PATHCONV=1` first.

## [1.4.2] - 2026-12-31

_Driver-import lint rule covers dynamic imports._

### Tooling

- **2026-12-31 13:46 — `35013f7`: the driver-import lint rule catches `import()`** — `no-restricted-imports` skips dynamic imports, so a driver loaded with `import()` outside its adapter folder passed lint. A `no-restricted-syntax` rule built from the same driver list now rejects it (#79). **Upgrade:** none, unless your code dynamically imports a driver outside its adapter.

## [1.4.1] - 2026-12-31

_Dependency security patches._

### Security

- **2026-12-31 10:36 — `d170713`, `41738bb`: patched mongoose, minimatch and ws** — mongoose 9.13.5 (GHSA-5cx5-32j5-vrmm, `d170713`); the minimatch override moves to 11.0.25 for every consumer (GHSA-p9q2-3w37-w9wr); a new override moves ws to 8.23.4, dev only, through `@lhci/cli` (GHSA-8862-65x6-997w). **Upgrade:** run `pnpm install`.

## [1.4.0] - 2026-12-29

_Format, lint and typecheck on Bun._

### Tooling

- **2026-12-29 10:59 — `838f6f6` M18: format, lint and typecheck run on Bun** ([ADR-0024](docs/adr/0024-adopt-bun-static-tools.md), [M18](docs/milestones/M18-bun-static-tools.md)) — `pnpm format`, `lint` and `typecheck`, the pre-commit hook and `modules:apply` now use `bun fmt`, `bun lint` and `bun check` 1.5.0. The rules and config files do not change, and a full uncached pass drops from about 30 s to about 4 s. Bun is a pinned root devDependency, so `pnpm install` brings it. Removed as unused: `prettier`; `eslint` from the root, api, web and contracts; `typescript` from the root, ui and `config-typescript`. **Upgrade:** run `pnpm install`. The ESLint editor extension no longer finds `eslint` in api, web or contracts; pointing `eslint.nodePath` to `packages/config-eslint/node_modules` should restore it (not tested).

### Base feature

- **2026-12-29 10:59 — `838f6f6` M17: Bun toolchain evaluation** ([ADR-0023](docs/adr/0023-evaluate-bun-toolchain.md)) — [M17](docs/milestones/M17-bun-evaluation.md) measures Bun 1.5.0 against the current tools ([results](docs/perf/bun-evaluation.md)). Verdicts: adopt `bun fmt`, `bun lint` and `bun check`; wait on `bun test`, which cannot enforce the branch and statement thresholds; reject `bun install`. CI would not get faster. M17 itself migrates nothing.

## [1.3.0] - 2026-12-25

_Clean start for child projects._

### Architecture

- **2026-12-25 22:07 — `a87c169` feat(scaffold): give child projects a clean start** ([ADR-0021](docs/adr/0021-clean-start-for-child-projects.md), [ADR-0022](docs/adr/0022-report-base-bugs-as-issues.md), #66) — `modules:apply` prunes the docs with the code: Markdown files take marker regions, and the new `base` module owns the plan, ADRs, release notes, live checks and module matrix. `/scaffold` always removes it (`--without=base`), strips citations of base ADRs and renames the JWT issuer and audience. `scripts/scaffold-docs.test.mjs` proves the four combos. A child now reports base bugs as issues in the base, which supersedes ADR-0020. Also fixes a folder that ARCHITECTURE listed but does not exist, and adds the missing `db:migrate` step to the quick start.

## [1.2.2] - 2026-12-24

_ADR-0020 accepted._

### Tooling

- **2026-12-24 14:29 — `1bcc17b` docs(adr): accept ADR-0020** — the [base-first process](docs/adr/0020-base-first-fixes.md) moves from `Proposed` to `Accepted`.

## [1.2.1] - 2026-12-24

_Base-first process for bugs and improvements found in child projects._

### Tooling

- **2026-12-24 14:07 — `ee7a035` docs(process): base-first fixes for child projects** ([ADR-0020](docs/adr/0020-base-first-fixes.md)) — agents in a child stop and report base bugs in a `Proposed` ADR, the fix lands in the base through an incident branch, and security findings get a dated exception (new `agent-review` tool value).

## [1.2.0] - 2026-12-24

_Record status and logical delete in both database adapters._

### Architecture

- **2026-12-24 11:09 — `c258c33` feat(api): add record status and logical delete** ([ADR-0019](docs/adr/0019-record-status-logical-delete.md)) — every record has `recordStatus` (`active`, `inactive`, `deleted`). `Repository.delete()` now marks the record instead of removing it, and the new `Repository.setStatus()` toggles `active` / `inactive`. Deleted records are invisible through the port and keep their unique values. Mongo schemas are built with `createBaseSchema` (status and timestamps in one place), so sessions now store `updatedAt`. Deleting a user revokes their sessions, and `seed:admin` fails when the admin's email belongs to a deleted account. **Upgrade:** on Postgres run `db:migrate` (migration `0001`); Mongo needs nothing.

## [1.1.5] - 2026-12-22

_Renovate updates: a MongoDB security patch and a newer SWC._

### Security

- **2026-12-21 05:14 — `9e43ba8` chore(deps): update mongo:8.0 docker digest to 409c6c0** — both compose files move the MongoDB image from 8.0.38 to 8.0.40, a security patch release (#52).

### Tooling

- **2026-12-21 05:15 — `ae2c132` chore(deps): update dependency @swc/core to v1.16.31** — dev-only, from 1.16.22; used by tests and the `@swc-node/register` scripts, not by the `tsc` build (#53).

## [1.1.4] - 2026-12-15

_Dev-dependency updates that close four Dependabot alerts._

### Security

- **2026-12-15 22:13 — `561767a` chore(deps): update mongodb-memory-server to 12.0.0** — the transitive dev-only mongodb driver 7.5.0 moves to a patched release; closes GHSA-qmhq-mh7j-xr7c (critical), GHSA-77w5-j825-v4qm (high) and GHSA-c5cf-gf4q-92vj (medium). The test binary stays pinned at MongoDB 8.0.4. The production driver was already patched.
- **2026-12-15 22:13 — `561767a` chore(deps): update @lhci/cli to 0.17.0** — removes the dev-only glob 7.2.3 (via rimraf 3 and chrome-launcher 0.13); closes GHSA-c6wh-w8c3-cv3g (medium). Lighthouse moves 13.6 -> 13.8.

## [1.1.3] - 2026-12-07

_Dependency pins, a low-severity advisory and a flaky test._

### Security

- **2026-12-07 20:57 — `17d7ca2` chore(deps): update transitive minimatch to 11.0.10** — lockfile only: the remaining 11.0.8 and 11.0.9 copies move to 11.0.10, which closes GHSA-3924-r96c-gp9w.
- **2026-12-06 19:34 — `68ee8ca` chore(deps): update dependency minimatch to v11.0.10** — the `pnpm-workspace.yaml` override moves from 11.0.9 to 11.0.10 for GHSA-3924-r96c-gp9w (low). A transitive `minimatch@11.0.8` outside the override is still in the affected range (#43).

### Tooling

- **2026-12-07 20:57 — `dc52cf7` test(web): wait for both session decrypts in the refresh dedupe test** — the `authProxy` dedupe test no longer relies on a 20 ms sleep, which failed intermittently in CI.
- **2026-12-07 20:57 — `61d03d8` chore(deps): pin node.js** — the Dockerfiles use the `24.23.0-trixie-slim` tag with the same digest (#45).
- **2026-12-07 20:50 — `a6446ed` chore(deps): pin mongo docker tag to 9441acc** — both compose files pin `mongo:8.0` by digest (#44).
- **2026-12-04 14:36 — `fb7ed5d` chore(deps): pin node.js to v24.23.0** — `.nvmrc` pins the exact Node release instead of `24` (#17).
- **2026-12-04 14:36 — `fcfd56f` chore(deps): pin dependencies** — the Dockerfiles pin the `docker/dockerfile` syntax image by digest and move to a newer `node:24-trixie-slim` digest; both compose files pin `postgres:17` by digest (#16).

## [1.1.2] - 2026-12-04

_Modern Web Guidance pass over `apps/web` and `packages/ui`._

### Architecture

- **14:28 — `5f55cce` refactor(ui): declare theme tokens once with light-dark() and color-scheme** — `tokens.css` declares each color once with `light-dark()` and sets `color-scheme`, so native controls and scrollbars now follow the dark theme. The root layout also emits the `color-scheme` meta tag. The build lowers `light-dark()` for older browsers.
- **14:28 — `4a0ac4b` refactor(ui): take ref as a prop instead of forwardRef** — `Button`, `Input`, `Label` and the `Card` parts are plain function components; `ref` is a normal prop (React 19).
- **14:29 — `99a4057` refactor(web): use URL.parse and username autocomplete on login** — the login email field uses `autocomplete="username"`; `csrf.ts` and `safe-redirect.ts` use `URL.parse` instead of `try`/`catch`.
- **14:29 — `fd9515f` docs(ui): describe light-dark() theming and ref props** — `packages/ui/AGENTS.md` matches both changes.

## [1.1.1] - 2026-12-04

_Follow-up to the v1.1.0 security review._

### Security

- **13:00 — `64efea2` fix(auth): refuse the cached grace pair to disabled or deleted users** — a replay inside `REFRESH_GRACE_SECONDS` returned the winner's cached pair without checking the user, so a user disabled within those 10 s still received tokens. The cached path now calls `activeUser()` like the other refresh paths. `apps/api/AGENTS.md` now states the rule for disabling a user: set `status` and revoke all of the user's sessions, because the guard checks sessions, not user status.

## [1.1.0] - 2026-12-04

_Post-release review of v1.0.0 against `docs/prd.md`: two auth defects, a 500 on oversized bodies, logging gaps and module-system leftovers are fixed, and the docs match the code again._

### Security

- **11:24 — `519059e` fix(auth): re-serve the winner's pair on refresh grace and forward the client** — inside `REFRESH_GRACE_SECONDS`, a replayed refresh token receives the exact pair from the winning rotation (a per-process cache keyed by the old token hash) instead of rotating again. Parallel refreshes no longer log users out, and three of them no longer revoke the family. Replay-path family revocations also invalidate the revocation cache. `auth-proxy.ts` deduplicates in-flight refreshes. `apiGet`/`apiPost` take `client: { ip, userAgent }`: login, logout and refresh send the rightmost `x-forwarded-for` (IPv4/IPv6 only) and `user-agent`, so the login throttle is per client again and sessions record the real client. The env examples set `TRUST_PROXY=1`; web must run behind one reverse proxy. [ADR-0017](docs/adr/0017-refresh-grace-winner-pair-and-client-ip.md).
- **11:24 — `3e2d6cd` fix(contracts): cap the login password at the policy maximum** — over-long input never reaches Argon2.
- **11:24 — `1621cfc` fix(api): return 413 and 415 envelopes for body-parser errors** — body-parser errors with `expose: true` and a 4xx status keep their status. New codes `PAYLOAD_TOO_LARGE` and `UNSUPPORTED_MEDIA_TYPE` in `@repo/contracts`. They used to be logged as 500 `INTERNAL`.
- **11:24 — `d545e32` fix(api): redact nested secrets, hashes and connection URIs in logs** — `REDACT_PATHS` covers top-level and depth-2 `password`/`token`/`refreshToken`/`accessToken`, `passwordHash`/`tokenHash`, `JWT_ACCESS_SECRET`/`SESSION_SECRET`/`MONGO_URI`/`DATABASE_URL` and `x-api-key`.
- **11:24 — `ceaecc3` fix(web): reject weak session secrets in production like the api** — under 32 bytes, `example`/`changeme`/`placeholder`, or fewer than 8 distinct characters.

### Architecture

- **11:24 — `b228511` feat(contracts): share one request-id rule between web and api** — `REQUEST_ID_PATTERN` / `isValidRequestId` (1-64 chars of `[A-Za-z0-9._-]`). The api now echoes trace ids like `live-check-rid-123` instead of replacing them.
- **11:24 — `55680d1` feat(api): bind userId to every log line after auth** — `JwtAuthGuard` calls `PinoLogger.assign({ userId })`.
- **11:24 — `ed91d4e` fix(api): add Mongo auth timestamps and the roles default** — users get `createdAt`/`updatedAt` and a `roles` default of `['user']`; sessions get `createdAt`. As on Postgres, timestamps stay in the DB and are not mapped onto entities.
- **11:24 — `c18c50b` fix(repo): move leftover module references into marker regions** — the Postgres e2e env and teardown (`apps/web/e2e/env.ts`, `global-teardown.ts`), the engine check in `apps/api/scripts/e2e-server.mjs`, the JWT secret in two api e2e specs and `/login` in the web security spec now sit in their module regions and are listed in `modules.json`. A manual Mongo → Postgres switch also uncomments the two web e2e regions (`apps/api/AGENTS.md`). The security spec proves `/about` stays prerendered with the nonce-less CSP while `/` gets a nonce (NFR-SEC-3).
- **11:24 — `1180177` docs(adr): record refresh grace, client ip forwarding and plain success bodies** — [ADR-0018](docs/adr/0018-plain-success-bodies.md) records the M14 decision; the PRD's envelope requirement now applies to errors only.

### Tooling

- **11:24 — `5ec7fac` fix(scripts): reject unknown --without names in modules:apply** — `validateWithout` exits 1 before any file changes, naming the module or pointing DB engines to `--db`. A second `apply` on a pruned tree uses `--db` alone.
- **11:24 — `4a5b58b` ci: prove all four module combos as pruned trees** — `mongo+auth` joins both CI matrix jobs. `pnpm modules:matrix` also runs the api e2e tests.
- **11:24 — `e9780dd` chore(repo): make pnpm add write exact versions** — `savePrefix: ''` in `pnpm-workspace.yaml`.

### Base feature

- **11:24 — `91c2dab` docs: align the PRD, plan, milestones and agent docs with the code** — PRD and plan marked Approved; the PRD says ESLint 10 (ADR-0001), plain success bodies (ADR-0018) and the reverse-proxy requirement (ADR-0017). M00/M01/M16 statuses fixed. `AGENTS.md` and `docs/ARCHITECTURE.md` say `opencode.json` is per machine and untracked. `boilerplate.version` is `1.1.0`.

## [1.0.0] - 2026-12-03

_M16: v1 acceptance. Every PRD §9 criterion was proven from a clean state on Windows and in Linux CI. The evidence is in [docs/releases/v1.0.0.md](docs/releases/v1.0.0.md)._

### Tooling

- **20:32 — `6cf59a7` fix(repo): declare no outputs for the turbo test task** — `pnpm test` runs with zero Turbo warnings. `turbo.json` `test.outputs` is `[]`. Only `test:coverage` writes `coverage/**`.
- **20:32 — `c871c5b` fix(web): run Playwright against the shipped standalone server** — the new `apps/web/scripts/e2e-web-server.mjs` copies `.next/static` (and `public/`) into `.next/standalone` and runs its `server.js`, the server the image ships. It replaces `next start`, which warns under `output: 'standalone'`. `e2e/env.ts` pins `HOSTNAME=localhost`, because CI runners set `HOSTNAME` to the machine name and the standalone server binds to it.
- **20:32 — `59e9046` docs(skills): scan the work tree in /scaffold doc checks after git init** — with `git grep --no-index --exclude-standard`. A fresh index is empty, so a plain `git grep` found nothing.

### Architecture

- **20:32 — `386e263` fix(repo): mark e2e env and allowBuilds leftovers for module pruning** — `modules:apply` prunes the last module leftovers. New regions: `db-mongo` and `auth` in `apps/web/e2e/env.ts` (Mongo e2e env, JWT and lockout env) and in `pnpm-workspace.yaml` (`argon2` and `mongodb-memory-server` `allowBuilds`). Both files are now listed in `modules.json`.
- **20:32 — `c234e4c` refactor(api): remove the unused `DATABASE_CONNECTION_NAME` token** — removed from `infra/database/core` and both adapters (nothing injected it). `AppConfig` is now a plain type re-export.

### Base feature

- **20:32 — `fa48195` docs(release): record v1.0.0 acceptance evidence; M16 done** — evidence in `docs/releases/v1.0.0.md`. M16 is Done, and `boilerplate.version` is `1.0.0`.

## [0.14.2] - 2026-12-03

_Local image sizes explained: Docker Desktop's containerd image store counts images differently from the CI runner._

### Tooling

- **16:58 — `eec1f3b` fix(perf): measure image sizes on the containerd image store** — `scripts/perf/image-check.mjs` detects the store from `docker info`. There it sums `docker history` (unpacked layers) instead of `.Size`, which also counts compressed blobs. Outside CI an over-budget row is `OVER (advisory)` and exits 0. With `CI` set it stays blocking. New tested helpers: `isContainerdStore`, `sumHistoryBytes` (throws on a non-integer line), `isAdvisory`. The cause and the numbers are in `docs/perf/baseline.md`.
- **16:58 — `1a061fd` docs(perf): explain local image sizes on the containerd store** — `docs/perf/baseline.md` gives the cause and the 2026-12-03 sizes (total, unpacked, content). The `README.md` perf line says the check is advisory locally.

## [0.14.1] - 2026-12-03

_M15 closed: the agent tests pass. A fresh agent adds a paginated endpoint, and scaffolds Postgres without auth using only the docs and skills._

### Tooling

- **16:21 — `2b900e3` fix(scripts): skip the pnpm-script check in ADRs and milestones** — they are history and may name scripts of pruned modules, so a scaffolded child no longer fails `docs:check`.
- **16:21 — `b5efaaa` fix(repo): mark auth and mongo leftovers so `modules:apply` prunes them** — `modules.mjs` handles `#` regions in Dockerfiles (tested). New regions in `compose.yaml`, `apps/web/Dockerfile`, `apps/web/e2e/env.ts`, `docker/web.env.example` and `apps/api/vitest.config.mts`.
- **16:21 — `42add60` fix(repo): engine-neutral `dev:db` and module adapter lint** — `dev:db` starts whichever engine `compose.dev.yaml` keeps, so a Postgres child no longer starts `mongo`. The ESLint driver rule covers `src/modules/*/{mongo,postgres}`, not only auth.

### Architecture

- **16:21 — `0452d77` docs: fix the scaffold skill, forking, architecture and api docs:**
  - Scaffold skill: `pnpm format` after install (again after the Postgres journal is generated); secrets and `APP_ORIGIN` only with `auth`; every place the app name goes; CI trim; a grep checklist for doc cleanup.
  - `docs/FORKING.md`: what a child keeps or deletes; the first commit is made on request.
  - `docs/ARCHITECTURE.md`: new "Adding a feature" checklist. Success bodies are the plain contract payload (no `{ data, meta }` wrapper). Services are optional.
  - `apps/api/AGENTS.md`: `runRepositoryContract` scope, `01-app-role.sh`, the shared Postgres e2e project. `README.md`: the env a web build needs. `AGENTS.md`: when a feature needs an ADR or a CHANGELOG entry.
- **16:21 — `fffa261` docs(plan): mark M15 done** — results of both agent tests are in `docs/milestones/M15-docs.md`.

## [0.14.0] - 2026-12-03

_M15: documentation complete enough for an agent to work from it alone (agent tests AC-M15.7/8 pending)._

### Tooling

- **15:29 — `26e7047` feat(scripts): add `pnpm docs:check`** — `scripts/docs-check.mjs`, no new dependency. It checks that relative links and heading anchors resolve and that every `pnpm` script named in the docs exists. It also checks that every `.env.example` key is in the app's `## Environment` table and every table key is read by an env schema, and that the ADR index lists every ADR. Tested by `scripts/docs-check.test.mjs`.
- **15:29 — `4873915` ci(repo): run `docs:check` in the `quality` job and in pre-commit** for staged `*.md`. Matrix jobs skip it, because pruned trees need their docs edited first.
- **15:29 — `c825299` chore(repo): stop ignoring the `.recall` folder.**

### Architecture

- **15:29 — `1fb8c4a` docs: add ARCHITECTURE, DEVELOPMENT-RULES and the ADR index; slim AGENTS.md:**
  - New `docs/ARCHITECTURE.md` (stack, request flow, contract-first flow, auth sequence, module system with the add-a-module checklist, PRD traceability table), `docs/DEVELOPMENT-RULES.md` (do/don't per area, live verification) and `docs/adr/README.md`.
  - `docs/FORKING.md` completed: new-project flow, selective merge vs re-scaffold, the four CHANGELOG categories with real examples, `boilerplate.version`.
  - Root `AGENTS.md` cut from 299 to 105 lines; detail is linked. Adds the "base stays generic", ADR and docs-in-the-same-change rules. The progress table moved out; `docs/plan.md` §4 is the only one.
  - `README.md` rewritten. Workspace `AGENTS.md` files gain `## Environment` tables and drop rules repeated from the root. The `/scaffold` skill runs `pnpm docs:check`.

## [0.13.3] - 2026-12-02

_The two accepted OpenSSL CVEs are fixed._

### Security

- **22:10 — `966f83c` fix(docker): remove unused `libssl3t64` from the runtime images** — clears CVE-2026-107494 and CVE-2026-124709 (Trivy: 0 HIGH, 0 CRITICAL) and removes `EXC-2026-1`. Node uses its own bundled OpenSSL. `pnpm docker:smoke` fails if the library comes back. The distroless digest is updated.

### Tooling

- **22:10 — `6173736` docs(adr): record the `libssl3t64` removal** — ADR-0016, which partially supersedes ADR-0014.

## [0.13.2] - 2026-12-02

_M14 review fixes._

### Tooling

- **14:44 — `53d2d0d` fix(perf): stop tying the tests to the committed budgets** — raising a budget, removing `auth` or switching `lighthouse.mode` no longer breaks `pnpm test:scripts` (AC-M14.6, AC-M14.8, AC-M14.10).
- **14:44 — `ad3c5f8` fix(perf): calibrate image budgets on the CI runner** — api 340 → 241 MB, web 297 → 214 MB. The old values came from local sizes and left over 50 % headroom in CI. A local `pnpm perf:images` can report OVER.
- **14:44 — `bde35e8` ci(repo): run the module matrix when a file `modules.mjs` depends on changes** — `scripts/lib`, `scripts/perf/budgets.mjs`, `perf-budgets.json` and its schema.
- **14:44 — `20cdf0b` fix(perf): `perf:api` leaves failed requests out of the percentiles and exits 1 when there are any** — the output field `non-2xx` is now `failed`.
- **14:44 — `0e59f1d` fix(perf): look up budgets with `Object.hasOwn`** in `bundle-check` and `image-check`.
- **14:44 — `2d6fd81` docs(milestones): fix the ADR number in the M14 definition of done** — ADR-0015, not ADR-0013.

## [0.13.1] - 2026-12-02

_M14 closeout._

### Security

- **12:00 — `b9fc564` fix(deps): force cross-spawn 7.1.2** — pnpm override for GHSA-ghv9-86vm-4v8m (critical), pulled in by eslint and by argon2's cross-env.

### Tooling

- **12:00 — `a914a3f` fix(perf): validate inputs and skip no-op writes** — `perf:bundle --budgets <file>` no longer needs a schema copy next to the file, `perf:api` rejects invalid `--duration` and `--connections`, and the LHCI files are written only when they change.
- **12:00 — `c79b355` ci(repo): lint the root scripts folder in `pnpm lint`** — before, only the pre-commit hook linted `scripts/`.
- **12:00 — `07bc3b6` docs(perf): document CI variance and verified failure paths** — AC-M14.10, AC-M14.3 and AC-M14.4, in `docs/perf/baseline.md`.

## [0.13.0] - 2026-12-01

_M14 closed: performance budgets._

### Tooling

- **21:09 — `2d65f16` feat(perf): add measured performance budgets and checks** — `perf-budgets.json` (+ `perf-budgets.schema.json`) is built from the baseline in `docs/perf/baseline.md` plus 10 % headroom:
  - First-load JS per route, gzip: `/` 150, `/about` 150, `/login` 192, `/dashboard` 157 KB.
  - Lighthouse minimum scores: performance 0.9, accessibility 0.88, best-practices 0.86. Mode is `warn`.
  - Image sizes: api 340, web 297 MB.
  - The schema rejects missing sections, an empty `routes`, and 0 or `null` values.
- New scripts:
  - `pnpm perf:check`: schema check, plus the generated `lighthouserc.json` / `lighthouserc.mobile.json` must be in sync.
  - `perf:bundle`: per-route gzip first-load JS from Next's `route-bundle-stats.json`.
  - `perf:lhci`: 3 runs, median; desktop plus mobile on `/`; PR annotations.
  - `perf:images`, `perf:config write`, and the optional `perf:api` (p50/p95/p99, no dependency).
- `@lhci/cli` 0.16.1 is a root devDependency. `test:scripts` now also runs `scripts/**`.
- **21:09 — `0a9b229` ci(repo): add perf job and image budgets from perf-budgets.json:**
  - New `perf` job on platform-config `perf.yml` v1.1.0: the bundle check blocks, LHCI follows `mode`, and the `perf-reports` artifact is uploaded.
  - `quality` runs `perf:check`.
  - `docker` runs `perf:images` after the smoke test.

### Architecture

- **21:09 — `c0b47c4` feat(modules): prune module perf routes and format files on apply:**
  - Modules declare `perfRoutes` (auth: `/login`, `/dashboard`).
  - `modules:apply` validates the pruned budgets before writing anything, then prunes those routes from the budgets and the LHCI config. `modules:check` verifies the routes exist.
  - `apply` runs Prettier on the files it rewrites, or prints `FORMAT PENDING` before `pnpm install`. This fixes `format:check` failing on the rewritten `modules.json`.
  - The JSON-schema validator moved to `scripts/lib/json-schema.mjs`.
- **21:09 — `679bb69` docs(adr): add ADR-0015 — performance budget policy:** baseline first, first-load JS per route, LHCI warn → error after calibration, configurable but never disable-able.

## [0.12.4] - 2026-11-30

### Security

- **20:12 — `0d59795` fix(docker): run api and web on a distroless runtime image** — the runtime stage of both Dockerfiles moves to `gcr.io/distroless/nodejs24-debian13:nonroot`, pinned by digest. It has no shell, no package manager and no Debian userland, and runs as uid 65532. Trivy goes from 51 HIGH to 2 HIGH (`libssl3t64`, fix deferred in Debian), with 0 CRITICAL. `EXC-2026-1` now covers only those two. Image sizes: api 452 → 332 MB, web 392 → 272 MB (`perf-budgets.json` baselines updated).
- `pnpm docker:smoke` runs its NON_ROOT, NO_LEAKS and size checks with `/nodejs/bin/node`, using the same leak rules as before. A scan that cannot run now fails the check.

### Architecture

- **20:13 — `6ddb7f2` docs(adr): add ADR-0014 — distroless runtime image** — supersedes the runtime base-image part of ADR-0012. **Breaking for forks:** the image entrypoint is node, so one-off commands pass only the script, e.g. `docker compose run --rm api dist/infra/database/postgres/migrate.js`. `node` is not on `PATH` inside the image.

## [0.12.3] - 2026-11-29

### Tooling

- **21:16 — `7dcb3c6` chore(repo): drop the duplicate Renovate range rule** — `engines` and `peerDependencies` ranges now come from `platform-config` v1.0.1.

## [0.12.2] - 2026-11-29

### Tooling

- **20:48 — `d788d79` build(repo): apply triaged patch and minor dependency updates** — updates triaged from the Renovate dashboard (#7): NestJS 11.2.12, throttler 6.8.0, nestjs-pino 5.3.2, mongoose 9.13.1, Vitest 5.1.2, turbo 2.11.13 (also in the Dockerfiles), lint-staged, types and mongodb-memory-server.
- **20:48 — `a0d781d` chore(repo): Renovate rules** — PRs target `develop`; `engines` and `peerDependencies` stay as ranges; blocked upgrades are listed in `renovate.json`, each with its reason.

### Security

- **20:48 — `d788d79` deps:** the `minimatch` override moves to 11.0.9.

## [0.12.1] - 2026-11-28

_M13 closed: AC-M13.5 verified by the [Renovate Dependency Dashboard](https://github.com/andres97n/multirepo-final/issues/7)._

### Security

- **deps:** pnpm overrides force patched transitives: `minimatch` 11.0.8 (GHSA-g3hv-75wg-m249) and `esbuild` 0.25.12 (GHSA-67mh-4wv8-2f99).
- **tests:** module-script fixtures are committed as `package.fixture.json`, so GitHub no longer raises alerts for their pinned versions (53 alerts).

## [0.12.0] - 2026-11-28

_Released to `main` at 12:21 (tag `v0.12.0`, merge of `858ed9a`). M13 stays open until AC-M13.5 (Renovate onboarding) is verified._

### Fixed

- **11:43 — `2fb0bcb` fix(api): provision Postgres for api e2e (M13)** — found by the first CI run of the matrix.
- **11:43 — `4ebacc0` fix(api): keep helmet's Content-Security-Policy enabled (M13)**

### Added

- **ci(repo): CI on the central `platform-config` workflows (M13, tooling)** — `.github/workflows/ci.yml` calls the reusable `quality`, `e2e`, `security` and `docker` workflows of [`andres97n/platform-config`](https://github.com/andres97n/platform-config), pinned by commit SHA (ADR-0013).
  - **Triggers:** PRs and pushes to `develop`/`main`, nightly, manual dispatch.
  - **Default selection:** mongo+auth runs on every change.
  - **Other combos:** mongo, postgres and postgres+auth run when `scripts/ci-changes.mjs` sees a module-system change, nightly, or on dispatch.
  - **Required check:** `ci-ok` aggregates every job and is the only check branch protection needs.
- **`scripts/ci-prepare.mjs [combo]`:** frozen install, or apply a combo, re-resolve the lockfile and regenerate Postgres migrations. It then writes env files with random secrets. `scripts/combos.mjs` now holds the combos and the env writer shared with `modules:matrix`.
- **`pnpm test:coverage`:** new Turbo task. CI enforces the per-workspace coverage thresholds.
- **api e2e on Postgres:** `test/global-setup-postgres.ts` starts and migrates a Postgres container, so `pnpm test:e2e` on that selection needs Docker.
- **`renovate.json`:** extends `github>andres97n/platform-config#v1`.
- **`docs/FORKING.md` (draft):** how a child pins and upgrades platform-config, and the branch protection to set.

### Security

- **ci(repo): blocking security checks in CI (M13)** — gitleaks on the full history, CodeQL (error level), `scripts/audit-gate.mjs`, dependency-review and Trivy (CRITICAL). Levels are in `SECURITY.md`.
- **api:** helmet's default Content-Security-Policy is now enabled (it was off; CodeQL `js/insecure-helmet-configuration`).
- **Exceptions:** moved to `.security/exceptions.json`, each with an expiry date. `audit-gate.mjs` fails on an expired entry of any tool and on high/critical production advisories without a live exception. EXC-2026-1 is migrated.
- **`.gitleaks.toml`:** keeps the default rules and allowlists test-fixture paths only, where the dummy secrets are deliberate.

## [0.11.1] - 2026-11-25

### Security

- **10:49 — `9e89719` fix(docker): DB credentials and Mongo auth in compose (M12)**
  - `compose.yaml` no longer contains database passwords. Mongo and Postgres read them from gitignored `docker/mongo.env` and `docker/postgres.env`; the templates are owned by the `db-*` modules.
  - Mongo runs with authentication. The api connects as a `readWrite`-only `app` user, created by `docker/mongo/init/01-app-user.js`.
  - The Postgres app role password comes from `APP_DB_PASSWORD` (`01-app-role.sh`). Dev keeps `app` in `compose.dev.yaml`.
  - `docker:smoke` generates the credentials and checks that unauthenticated or default-password access is refused (`DB_AUTH`).
- **10:49, 10:58 — `84cfb28`, `b2e8da0` fix(api): the migrator redacts credentials in error output** — `scheme://user:pass@` becomes `scheme://[REDACTED]@`, including passwords with an unencoded `/` or `@`.
- **11:02 — `770628b` fix(api): scheme-less authorities and the known password are masked too** — `//user:pass@host` is masked again (a regression in `b2e8da0`), and the password parsed from `DATABASE_URL` is replaced, raw and URL-decoded, wherever it appears.

### Added

- **10:49 — `800a0fb` docs: `SECURITY.md`** — how to report, supported versions, secure defaults, blocking severities and the exception table (EXC-2026-1: Debian OS HIGHs, per ADR-0012). README and `apps/api/AGENTS.md` document the database env files. M13 notes that its ADR becomes 0013.

## [0.11.0] - 2026-11-25

### Added

- **10:16 — `c820ea9` docs: ADR-0012 and Docker docs (M12)** — README "Run with Docker", Dockerfile stages in `apps/api/AGENTS.md` and `apps/web/AGENTS.md`, and the `docker:smoke` command in `AGENTS.md`. M12 is done.
- **10:15 — `822877f` test(repo): docker smoke and Postgres docker live check (M12, tooling)**
  - `pnpm docker:smoke` builds and starts the stack on ports 3916/3917 with throwaway secrets. It checks api and web health, web → api over the compose network, a static asset, a non-root uid, no leaked `.env`/source/`.git`/devDeps/package managers, and SIGTERM (stop < 10 s, shutdown logged). It always tears down.
  - `bash scripts/live-check/docker-postgres.sh` runs the same smoke on a copy of the working tree pruned to Postgres without auth. Migrations run first.
  - `perf-budgets.json` (draft) holds the image-size baseline: api 452 MB / web 392 MB (318 / 261 MB on disk).
- **10:15 — `1d214e7` feat(api): in-image Postgres migrator and shutdown log (M12, base-specific)**
  - `node dist/infra/database/postgres/migrate.js` applies the Drizzle journal with the runtime `drizzle-orm` migrator. It is an explicit deploy step, never run on boot.
  - The api logs `shutting down (<signal>)` once its DB connections are closed.
- **10:15 — `77003d8` build(docker): turbo-prune images and prod-like compose stack (M12, architecture)**
  - `apps/{api,web}/Dockerfile` use pruner → deps → build → runtime stages on `node:24-trixie-slim` pinned by digest. They run as non-root, health-check with node `fetch`, and ship no package manager at runtime.
  - The api runtime is `pnpm deploy --prod` output (`files`: `dist`, `migrations`). The web runtime is Next `standalone`.
  - `compose.yaml` (project `app-stack`): api, web and the selected DB in `@module:db-*` regions, healthchecks with `service_healthy`, secrets from gitignored `docker/{api,web}.env` (templates `docker/*.env.example`), and `init`, read-only root fs, `no-new-privileges`, `restart: unless-stopped`.

### Security

- Trivy reports 0 CRITICAL in both runtime images. The bookworm base carried CRITICAL zlib1g CVE-2023-45853, hence trixie. The remaining 51 HIGH are Debian OS packages (50 without an upstream fix), accepted in ADR-0012 until the next base digest bump.

## [0.10.0] - 2026-11-24

### Added

- **21:33 — `2801236` test(repo): live check for pruned Postgres trees (M11, tooling)** — `bash scripts/live-check/modules-postgres.sh <auth|no-auth>` applies the selection in a worktree of HEAD and checks it on Postgres 17: pruned compose, non-superuser role, idempotent migrations with no schema drift, boot, seed-admin + login + `/auth/me` (or 404 without auth), health down/up.

- **21:18 — `90666bb` feat(repo): module manifest and pruning script (M11, architecture)**
  - `modules.json` + `modules.schema.json` describe `db-mongo`, `db-postgres` and `auth`: paths, markers, deps, env, compose, requires/conflicts.
  - `pnpm modules:check` validates the schema, paths and marker balance and flags orphan markers, `requires` cycles and invalid default selections (`file:line` errors). lint-staged runs it when a marked file is staged.
  - `pnpm modules:apply --db=<mongo|postgres> [--without=auth] [--dry-run]` deletes paths, strips regions (also JSX `{/* @module */}`), uncomments the chosen non-default engine, prunes `package.json` deps, scripts and exports, and rewrites the manifest. Idempotent; stdlib only.
  - `pnpm modules:matrix [combo]` runs the 4 combos in git worktrees through every gate and Playwright.
- **21:18 — `ae3cfb5` feat(agents): `scaffold` and `adr` skills (M11, tooling)** — the interview, apply, `.env` secrets written without printing them, gates and ADR; the next-number ADR with two-way supersede links. OpenCode discovers both natively.
- **21:18 — `1365f6d`, `bb40658` docs: ADR-0011 and the AGENTS.md Modules section** (marker convention, inactive engine, add-a-module checklist); M11 is done.

### Changed

- **21:18 — `f98387c` build(repo): `lint` and `typecheck` depend on `^build` (tooling)** — a fresh clone failed type-aware lint before `@repo/contracts` was built.
- The M04 `db-mongo.markers.spec.ts` is removed; `modules:check` covers every module.

### Fixed

- **21:33 — `ab85a78` fix(repo): the auth migration is pruned with auth (M11)** — a Postgres tree without auth still created `users`/`sessions`, and `db:generate` wanted to drop them. Postgres trees now run `pnpm --filter api db:generate` after install (a no-op with auth; without auth it writes an empty journal).
- **21:18 — `90ff1af`, `1eb4ea1`, `91c2c96` fix(repo): pruned trees stay green** — JSX marker regions, `e2e-server.mjs` imports per engine, `proxy.ts` stays valid without auth, the Mongo-only env spec is marked, and the matrix writes local env files.

## [0.9.0] - 2026-11-24

### Added

- **19:19 — `89938a4` test(web): E2E on Postgres and steadier CSP checks (M10, tooling)**
  - `e2e-server.mjs` reads the engine from `app.module.ts`: MongoDB in memory, or Postgres in Docker (compose project `e2e`, migrated with `db:migrate`, removed by a global teardown).
  - The violations fixture waits for browser idle before asserting; the root scripts install Chromium when missing.
- **19:07 — `ef2a8cf` test(web): Playwright E2E smoke suite (M10, tooling)**
  - `pnpm test:e2e:web` runs against the production build of web and a running api, with an `auth` or `no-auth` project picked from the installed modules.
  - CSP violations and uncaught page errors fail any test; `eslint-plugin-playwright` blocks focused and skipped tests.

### Fixed

- **19:19 — `95e780e` fix(web): login submit is disabled until hydrated** — a click before hydration posted the form natively to the JSON-only handler and showed a raw 400. E2E waits on the button instead of `networkidle`.
- **19:07 — `b8bcf69` fix(web): CSP violations found by the browser suite (security)**
  - `/login` no longer triggers a `script-src eval` report from Zod.
  - Unknown URLs render a dynamic `global-not-found.tsx`, so their scripts carry the nonce instead of being blocked (ADR-0010).

## [0.8.0] - 2026-11-24

- **18:42 — `292c637` chore:** ignore the generated `next-env.d.ts` and `*.tsbuildinfo` files.

### Added

- **18:40 — `819272c`, `68a52ee` feat(web): auth Backend-for-Frontend (M09), inside `@module:auth`**
  - Encrypted session cookie (jose `dir` + `A256GCM`), with `SESSION_SECRET_PREVIOUS` for key rotation.
  - `/api/auth/login` and `/api/auth/logout`, the `/login` and `/dashboard` pages and a logout button.
  - `proxy.ts` protects `/dashboard` and refreshes the access token in place.
  - Env: `APP_ORIGIN`, `SESSION_SECRET`, `SESSION_SECRET_PREVIOUS`, `SESSION_MAX_AGE_SECONDS`, `SESSION_REFRESH_SKEW_SECONDS`.
  - ADR-0009 and the "Auth (BFF)" section of `apps/web/AGENTS.md`.

### Changed

- `apiGet` / `apiPost` accept a `token` option (Bearer).
- `APP_ORIGIN` and `SESSION_SECRET` are now required by `next build`; `turbo.json` passes the web env to `build`.

### Fixed

- `b6f4f66`: `seed:admin` always failed against a real database. The adapters implement the `UsersRepository` port without extending it, so its `instanceof` check never passed.

### Security

- CSRF origin checks on every mutating route handler, safe `next` redirects, and example session secrets rejected in production.

## [0.7.0] - 2026-11-23

### Added

- **23:05 — `36ada97`, `e23da7d` feat(web): add `apps/web` Next.js 16 core (M08)**
  - Validated server-only env (`env.schema.ts` + `server-only` `env.ts`): invalid or missing variables fail `next build` and boot naming the variable; no `NEXT_PUBLIC_*`.
  - `api-client.server.ts`: `apiGet`/`apiPost` on contract schemas, `ErrorEnvelope` mapped to typed `ApiError`, `ApiTimeoutError`, `x-request-id` forwarded or generated.
  - Home page (RSC api health), `error.tsx` / `global-error.tsx` / `not-found.tsx` showing the `requestId` and never the stack, `/api/health` with `?deep=1`.
  - Security: headers on static and dynamic routes; `proxy.ts` per-request CSP nonce with `strict-dynamic` on dynamic routes; nonce-less CSP on static routes so they stay static; no `unsafe-eval` in production; client-bundle leak check.
  - Vitest (node + jsdom): 64 tests, ~99% line coverage on `lib/`. Live check against a mock api.
  - ADR-0008 and `apps/web/AGENTS.md`.
  - Review fixes: readiness 503 `Health` body renders the health card instead of `error.tsx`; `CSP_REPORT_URI` is wired to both CSP paths and emits only `report-uri`; the static CSP allows `unsafe-eval` under `next dev` only.

### Security

- Static routes use `script-src 'self' 'unsafe-inline'` because Next emits inline scripts without hashes (documented in ADR-0008).

## [0.6.0] - 2026-11-23

### Added

- **20:14 — `f8a600f`, `d087bf8` feat(ui): add `@repo/ui` shared UI package (M07)**
  - Source-only package: `@repo/ui/tokens.css`, `@repo/ui/components/*`, `@repo/ui/lib/cn`; React 19 as peer dependency, no Next.js dependency.
  - Tailwind v4 tokens (`@theme inline`) with light and dark themes: `prefers-color-scheme` by default, `data-theme="light|dark"` override, CSS-only so there is no flash on load.
  - Primitives: Button (cva variants and sizes), Input, Label, Card, FormField (`aria-invalid` / `aria-describedby` wiring), Toaster (sonner, colors bound to the tokens so it follows both `prefers-color-scheme` and `data-theme`); `cn()` helper; `components.json` for the shadcn CLI.
  - Tests: Vitest + Testing Library + jsdom, a vitest-axe check per component, WCAG AA contrast tests computed from the tokens, and a real Tailwind compile test proving `@source` generates the package utilities. 41 tests, 100% line coverage.
  - ADR-0007 and `packages/ui/AGENTS.md` (boundary rule: only generic, unbranded primitives live here).

### Changed

- `pnpm-workspace.yaml`: `esbuild` added to `allowBuilds` (needed by the Vitest/Tailwind tooling install).
- `d12a420` Tooling: `scripts/live-check/` (`lib.sh`, `api-health.sh <mongo|postgres>`) runs one-shot checks against real databases in Docker with a private compose project, spare ports, a hard timeout and guaranteed teardown, so agents can verify against real engines without starting servers by hand. Verified end to end, including an unattended OpenCode run.
- `ef40d11` M05 closed: live checks ran against a real Postgres 17 in Docker (compose project, spare port): non-superuser `app` role, `db:migrate` twice is a no-op and `db:generate` finds no changes, engine swap touched only the `@module:db-*` regions of three files, API boots, `/health/ready` is 200 up, 503 down and recovers while `/health/live` stays 200.

## [0.5.0] - 2026-11-22

### Added

- **22:30 — `0a188c0`, `5a51f24`, `d80f143`, `2628f2f`, `bc593d2` feat(api): add auth module (M06)**
  - `modules/auth` (`@module:auth`): Argon2id passwords, HS256 access JWT (`sub`, `roles`, `sid`, `iss`/`aud` checked), rotating refresh sessions in families with reuse detection and a bounded grace window, progressive lockout, global `JwtAuthGuard` + `RolesGuard`, `@Public()` / `@Roles()`.
  - Endpoints: `POST /auth/login`, `/auth/refresh`, `/auth/logout`, `GET /auth/me`, admin `GET /users` (paginated + filtered).
  - Users/sessions ports with Mongo and Postgres adapters (+ first Postgres migration) sharing one contract suite; per-IP `login` throttler; `seed:admin` command; expired-session cleanup interval.
  - Contracts: `TokenPair`, `RefreshInput`, `UserStatus`, `UserListItem`, `UsersQuery`, `UsersPage`.
  - E2E auth suite on Mongo and on Postgres (PGlite); ADR-0006; "Auth module" section in `apps/api/AGENTS.md`.

### Security

- Refresh rotation is an atomic compare-and-swap on the presented token and every retired hash is remembered, so concurrent refreshes cannot both succeed and old-token replays always revoke the family.
- Passwords stored only as argon2id hashes; refresh tokens only as SHA-256 hex; identical 401 for unknown email, wrong password, disabled or locked accounts; logs carry `userId` or a hashed email only.

### Changed

- `@Public()` lives in `src/common/` so health stays free of auth imports; `MongoRepository`/`PostgresRepository` expose `model`/`db`/`table` as `protected` for adapter-specific atomic operations.

## [0.4.0] - 2026-11-22

### Added

- **18:09 — `d747250` docs: add full project context to AGENTS.md and CLAUDE.md import**
  - Root `AGENTS.md` summarizes the target project (M00–M16): architecture, structure, stack, modules, rules, workflow and progress.
  - `CLAUDE.md` imports `AGENTS.md`, which stays canonical.
- **feat(api): add Postgres adapter on Drizzle (M05)**
  - `infra/database/postgres` (`@module:db-postgres`, present but not wired by default): `PostgresDatabaseModule.forRoot()` (lazy `pg.Pool`, env-driven pool/timeouts, graceful `pool.end()`), `PostgresRepository` on Drizzle (uuid v7 ids, `created_at`/`updated_at`), `PostgresQueryTranslator`, `select 1` health indicator and SQLSTATE `23505` → `ConflictError(field)` from `<table>_<column>_unique`.
  - The unmodified M04 repository contract suite passes on PGlite; new specs for the mapper, translator, health, module and a no-`sql.raw` guard.
  - `drizzle.config.ts`, `migrations/`, `db:generate` / `db:migrate` (migrations never run on boot).
  - `compose.dev.yaml` Postgres service (healthcheck, named volume) and a non-superuser `app` role (`docker/postgres/init`).
  - ADR-0005; "Switching database engine" section in `apps/api/AGENTS.md`.

### Security

- `contains` escapes `%`, `_` and `\`; filter values are bound parameters coerced to the column type; ESLint keeps `drizzle-orm`/`pg`/`@electric-sql/pglite` inside the adapter and Mongo drivers out of it.

### Changed

- The Mongo adapter and the config-fixture specs no longer depend on `AppConfig` carrying `MONGO_*`, so either engine's regions can be switched off; `db-mongo.markers.spec.ts` now checks both modules.

## [0.3.0] - 2026-11-22

### Added

- **15:00 — `66437b3`, `e12e70d`, `d1005d5` feat(api): add db-core ports and Mongo adapter (M04)**
  - `infra/database/core`: `Repository`/`QueryTranslator`/`DatabaseHealth` ports, `DbError` family and a reusable repository contract suite.
  - `infra/database/mongo` (`@module:db-mongo`): Mongoose adapter with whitelisted filter/sort translation, regex escaping, `sanitizeFilter`, E11000 → `ConflictError`, background connect, health ping and `db:sync-indexes`.
  - `GET /api/v1/health/ready` (200 ok / 503 down); `/health/live` stays process-only.
  - `SERVICE_UNAVAILABLE` error code; `AllExceptionsFilter` maps `DbError`s (404, 409 with `details.field`, 400, 503).
  - `compose.dev.yaml` Mongo service and `pnpm dev:db`; `MONGO_URI`/`MONGO_TIMEOUT_MS` env.
  - ESLint `no-restricted-imports` keeps `mongoose`/`mongodb` inside the adapter; coverage gate ≥ 85% on `infra/database/**`.
  - ADR-0004 (DB behind ports; one primary engine per app).

### Security

- Bad client input can no longer cause a 500: Mongoose cast/validation errors map to 400 `VALIDATION_FAILED`, and object values for `eq`/`ne` are rejected by the translator.
- `MONGO_URI` is required in production (`.meta({ requiredInProduction: true })` is honoured by `composeEnvSchema`); `id`/`_id`/`$` keys are rejected on `create`/`update`.

### Changed

- Constants, types and the health interface live in their own files (`core/constants.ts`, `core/health.ts`, `mongo/mongo.constants.ts`, `mongo/mongo.types.ts`); driver-error mapping moved to `mongo/mongo-error.mapper.ts`.
- `compose.dev.yaml` host port is overridable with `MONGO_PORT`; `sync-indexes` awaits the connection first.

## [0.2.1] - 2026-11-15

### Fixed

- **21:10 — `12fb842` fix(api): exempt health from throttling and harden logging and secrets**
  - `GET /api/v1/health/live` is no longer rate limited, so Docker/orchestrator probes cannot get 429.
  - Fatal `uncaughtException`/`unhandledRejection` handlers emit one pino-shaped JSON line and exit 1.
  - Logged `req.url` drops the query string (no tokens in logs); the request id now has a single source (the middleware).
  - Production rejects low-entropy secrets (< 8 distinct characters); removed the unused `secretFragment` helper and the hard-coded Swagger title.

### Changed

- **`a0405aa` build(api): rename vitest configs to .mts** — removes the Vite ESM-in-CommonJS warning.

### Added

- **`894cc96` test(api): cover remaining AC gaps and restore env after e2e**
  - New tests: log-line request id, 200-char id replacement, HSTS, allowlisted CORS, docs UI 404 in production, never-throttled health.
  - `withEnv` test helper restores `process.env` even when assertions fail.

## [0.2.0] - 2026-11-15

### Added

- **20:32 — `e8c724f` feat(api): add NestJS api core (M03)**
  - `apps/api`: NestJS 11 / Express 5 app with `/api` prefix, URI versioning (`v1`), shutdown hooks and fatal-error handlers that log and exit non-zero.
  - Zod-validated env with a composable fragment builder; boot fails listing every invalid variable, and production rejects `CORS_ORIGIN` containing `*`/`null` and weak or example secrets.
  - Global `ZodValidationPipe` and `ZodSerializerInterceptor` (`nestjs-zod`) and a catch-all exception filter rendering the `ErrorEnvelope` (`VALIDATION_FAILED`, `NOT_FOUND`, `RATE_LIMITED`, `INTERNAL`) with `requestId`; 5xx messages are hidden in production.
  - Request-id middleware (uuid/ulid ≤ 64 chars accepted, else uuid v7) shared with pino; redacted JSON logs via nestjs-pino.
  - helmet, CORS allowlist (`credentials: false`), `@nestjs/throttler`, `GET /api/v1/health/live` and OpenAPI at `/api/docs` (off in production unless `API_DOCS_ENABLED=true`).
  - Vitest + SWC unit tests (97% line coverage on `common/` and `config/`) and supertest e2e tests; ADR-0003 (nestjs-zod, NodeNext resolution) and `apps/api/AGENTS.md`.

### Changed

- `pnpm-workspace.yaml`: `onlyBuiltDependencies` replaced by `allowBuilds` (`@swc/core` allowed) so the SWC install script can run.
- **`7e7e660` docs: tick M03 tasks and mark done** — M03 milestone and plan row set to Done.

## [0.1.0] - 2026-11-15

### Added

- **12:17 — `a55168b` feat(contracts): add zod contracts package (M02)**
  - `@repo/contracts` with Zod 4 schemas and inferred types: `successEnvelope`, `ErrorEnvelope` (requires `requestId`), `ErrorCode`, `PageQuery` / `paginated`, `filterSpec`, `Health`.
  - Prunable `auth` subpath: `Role`, `PASSWORD_POLICY`, `LoginInput` (email trimmed and lowercased), `Password`, `MeResponse`.
  - ESM + CJS + `.d.ts` builds via tsdown; export-resolution check per subpath; Vitest suite at 100% line coverage (threshold 90%).
  - `zod` is a peer dependency, so apps own the single zod version.
  - ADR-0002 (Zod contracts as single source) and `packages/contracts/AGENTS.md`.
- **11:18 — `c20941d` chore: add repo skeleton (M01)**
  - pnpm 11 + Turborepo workspace with Node 24, a single TypeScript 6.0.3, `minimumReleaseAge` and an empty `onlyBuiltDependencies` allowlist.
  - `@repo/config-typescript` (base, library, nest, next) and `@repo/config-eslint` (base, nest, next) presets; strict TS flags enabled.
  - Prettier, Husky pre-commit running lint-staged (eslint `--max-warnings 0`).
  - ADR template and ADR-0001 (monorepo and tooling); README and AGENTS.md stubs.

<!-- @end-module:base -->
