# AGENTS.md

Canonical instructions for every AI agent (Claude Code, OpenCode/OMO, others) working in this repo. `CLAUDE.md` imports this file, so edit here only. Keep it under 150 lines: detail goes in the linked docs.

## Purpose

A **NestJS + Next.js + TypeScript monorepo** with shared contracts between api and web, strict quality gates, secure defaults, observability, container deployment, and docs written so agents can extend it. Its users are the owner (a solo dev) and AI agents; both must be able to work from this file, the docs and the skills alone.

<!-- @module:base -->

`multirepo-final` is the reusable **boilerplate**: you clone it to start each new project, and its modules are removable.

**The base stays generic.** A change that only fits one kind of project belongs in that project, not here.

<!-- @end-module:base -->

## Read first

| Need                                              | Read                                                                                                                                      |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| How it fits together, stack, flows, module system | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)                                                                                              |
| Do and don't per area, live verification          | [docs/DEVELOPMENT-RULES.md](docs/DEVELOPMENT-RULES.md)                                                                                    |
| Workspace conventions (read before editing one)   | [apps/api](apps/api/AGENTS.md) · [apps/web](apps/web/AGENTS.md) · [contracts](packages/contracts/AGENTS.md) · [ui](packages/ui/AGENTS.md) |
| Why a decision was made                           | [docs/adr/README.md](docs/adr/README.md)                                                                                                  |
| Security policy, blocking severities, exceptions  | [SECURITY.md](SECURITY.md)                                                                                                                |

<!-- @module:base -->

| Need                                            | Read                                                                           |
| ----------------------------------------------- | ------------------------------------------------------------------------------ |
| Starting or updating a project from the base    | [docs/FORKING.md](docs/FORKING.md)                                             |
| Requirements, plan, milestones and their status | [docs/prd.md](docs/prd.md) · [docs/plan.md](docs/plan.md) · `docs/milestones/` |

<!-- @end-module:base -->

## Layout

```
apps/api            NestJS 11 / Express 5 — controllers → services (where needed) → DB ports → one adapter
apps/web            Next.js 16 / React 19 — RSC, BFF route handlers, proxy.ts
packages/contracts  Zod 4 schemas + types: the single source of truth for HTTP shapes
packages/ui         Tailwind v4 tokens + accessible shadcn primitives
packages/config-*   shared tsconfig and ESLint presets (`bun lint` reads them)
modules.json        module manifest (paths, deps, env, markers, requires/conflicts)
scripts/            modules, docs-check, CI glue, docker-smoke, perf/
docs/               adr/ · perf/ · ARCHITECTURE · DEVELOPMENT-RULES
```

<!-- @module:base -->

Only in the base: `docs/` also holds prd · plan · milestones/ · releases/ · FORKING, and `scripts/` holds live-check/ and the module matrix.

<!-- @end-module:base -->

## Contract-first flow

1. Change the Zod schema in `packages/contracts` first, then `pnpm --filter @repo/contracts build`.
2. api: DTO via `createZodDto(Schema)`, response via `@ZodResponse(...)` (OpenAPI follows).
3. web: pass the schema to `apiGet` / `apiPost`; forms validate with the same schema.
4. Fix every type error the change caused. Never redefine a shape in api or web.

Data access goes through the `infra/database/core` ports (`Repository`, filters, pagination); see [Request flow](docs/ARCHITECTURE.md#request-flow).

## Modules

`modules.json` lists the modules in this tree with their paths, dependencies and env. A module's code lives in its own folders; shared files only wire it. `pnpm modules:check` validates the manifest.

<!-- @module:base -->

`db-mongo` (default) or `db-postgres`: exactly one DB engine. `auth`: optional, default on, and the reference module. `base`: what only serves the boilerplate (plan, history, matrix); `/scaffold` always removes it.

- **Markers.** A module's code in shared files lives only inside whole-line regions: `// @module:<name>` … `// @end-module:<name>` (TS/JS/JSONC) or `# @module:<name>` … `# @end-module:<name>` (YAML/env), or the same in an HTML comment (Markdown). `db-postgres` ships commented out inside its regions. `pnpm modules:check` validates every region.
- `pnpm modules:apply --db=<mongo|postgres> [--without=base,auth] [--dry-run]` prunes a tree to a selection; then `pnpm install` (and `pnpm --filter api db:generate` on Postgres).
- `pnpm modules:matrix [combo]` proves all four combos.
- `/scaffold` runs the whole selection flow. Adding a module: follow the [checklist](docs/ARCHITECTURE.md#adding-an-optional-module).

<!-- @end-module:base -->

## Commands

```bash
pnpm install
pnpm dev                 # all apps (turbo); never start it from an agent to verify work
pnpm dev:db              # the DB engine via compose.dev.yaml
pnpm lint | typecheck | test | test:e2e | build   # lint and types run on Bun; build: env in apps/web/AGENTS.md#environment
pnpm test:coverage       # tests with coverage thresholds (what CI runs)
pnpm test:e2e:web        # Playwright on the production build
pnpm test:scripts        # node:test for scripts/
pnpm format              # bun fmt (reads prettier.config.mjs)
pnpm modules:check       # module manifest
pnpm docs:check          # links, anchors, pnpm scripts, env tables, ADR index
pnpm perf:check          # perf-budgets.json + generated lighthouserc files
pnpm docker:smoke        # build + run the stack, check it, tear down
pnpm --filter @repo/contracts build        # contracts build before consumers
node scripts/audit-gate.mjs                # pnpm audit + exception expiry
```

Database and seeding commands: [README](README.md#scripts). Real-database checks: [Live verification](docs/DEVELOPMENT-RULES.md#live-verification). Perf commands: [README](README.md#performance-budgets).

## Rules for agents

1. Read the workspace `AGENTS.md` before you edit in it.
2. **Contract-first.** HTTP shapes live in `@repo/contracts` only.
3. Features use DB ports only. Database driver imports stay in their adapter folder; `pnpm lint` enforces it.
4. Keep a module's code in its own folders; shared files only wire it (see [Modules](#modules)).
5. Gates: 0 lint warnings, strict typecheck, no `any`, coverage at or above thresholds (≥ 85% on `infra/database/**`), one test runner (Vitest; Playwright for web e2e).
6. Pin dependencies exactly. Never add a dependency for something a few lines can do.
7. Never log secrets: authorization headers, cookies, passwords and tokens are redacted.
8. Secure by default: controls are tunable through validated env, never switchable off.
9. **ADRs.** Write one (`/adr` skill, template `docs/adr/0000-template.md`) for a new dependency or tool, a security trade-off, a new `modules.json` module, a changed default, or any choice a later reader would question. A plain feature module needs no ADR unless it adds a dependency or a trade-off. Accepted ADRs are immutable: supersede, never rewrite.
10. **Docs.** Update the affected docs in the same change; `pnpm docs:check` must pass.
11. Commit or push only when the user asks. OpenCode users should deny both in their local `opencode.json` (it is per machine and not tracked).
12. **Base first.** In a child project (`package.json#name` is not `multirepo-final`), don't fix a bug or improve code that came from the base on your own. Stop, tell the user, and report it as an issue in [the base](https://github.com/andres97n/multirepo-final/issues), always: show the draft first, and leave out anything private to the child. Report a vulnerability [privately](https://github.com/andres97n/multirepo-final/security/advisories/new) instead. The fix lands in the base and the child then takes it; the steps are in the base's [FORKING.md](https://github.com/andres97n/multirepo-final/blob/main/docs/FORKING.md#found-a-base-bug-or-improvement-in-a-child).

Per-area detail: [DEVELOPMENT-RULES.md](docs/DEVELOPMENT-RULES.md).

## Workflow

1. Make the change with its tests and docs, keeping every gate green.
2. Add a `CHANGELOG.md` entry.
3. Commit as `type(scope): summary`, for example `feat(api): add the orders module`.

<!-- @module:base -->

### Milestones and releases of the base

1. Pick the next milestone in [docs/plan.md](docs/plan.md) (§4 holds the status table). Read its `docs/milestones/Mxx-*.md`: tasks, acceptance criteria (`AC-Mxx.n`), verification, Definition of Done.
2. Implement it, keeping every gate green, and run the milestone's verification commands.
3. Tick the tasks; set the status in the milestone file **and** the `docs/plan.md` table.
4. Add a `CHANGELOG.md` entry under a new version with its category (Security, Tooling, Architecture or Base feature), and bump `package.json#boilerplate.version` when releasing. A change outside a milestone gets a CHANGELOG entry too.
5. Commit as `type(scope): summary (Mxx)`, for example `feat(api): add Postgres adapter on Drizzle (M05)`.

### Forking a new project

Clone (don't fork), delete `.git`, `git init`, run `/scaffold`, customize only name, env, branding and deploy config, and record the selection in an ADR. Pulling later base changes: [docs/FORKING.md](docs/FORKING.md).

<!-- @end-module:base -->
