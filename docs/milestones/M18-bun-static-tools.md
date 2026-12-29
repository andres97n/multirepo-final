# M18 — Bun static tools

| Field      | Value                                                                                      |
| ---------- | ------------------------------------------------------------------------------------------ |
| Status     | Done                                                                                       |
| Depends on | [M17](./M17-bun-evaluation.md)                                                             |
| PRD refs   | NFR-QUAL-1 (post-v1 tooling change, see [ADR-0024](../adr/0024-adopt-bun-static-tools.md)) |
| Axes       | —                                                                                          |

## Goal

Format, lint and typecheck run on Bun with the same rules, and no package is left unused.

## Scope

`bun fmt`, `bun lint` and `bun check` in the root and workspace scripts, the pre-commit hook and `modules:apply`; removal of the packages they replace; docs.

## Out of scope

- `bun test` and `bun install`: ADR-0023 says wait and reject.
- Lint, format or type rules, Dockerfiles, CI workflows and `platform-config`.

## Tasks

- [x] Accept ADR-0023 and write ADR-0024.
- [x] Add `bun` as a pinned root devDependency and allow its install script.
- [x] Switch the `format`, `format:check`, `lint` and `typecheck` scripts.
- [x] Switch lint-staged and the formatting step of `modules:apply`, with a test.
- [x] Remove the unused `prettier`, `eslint` and `typescript` entries.
- [x] Update the docs and the scaffold skill.

## Deliverables

- `docs/adr/0024-adopt-bun-static-tools.md`
- Updated `package.json` files, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `lint-staged.config.mjs` and `scripts/modules.mjs`

## Acceptance criteria

- **AC-M18.1** After `pnpm install --frozen-lockfile`, the scripts run Bun 1.5.0 from `node_modules`, with no global Bun needed.
- **AC-M18.2** `pnpm format:check`, `pnpm lint` and `pnpm typecheck` pass uncached, and each fails on a seeded violation.
- **AC-M18.3** The pre-commit hook formats and lints a staged file, including one in a route group such as `(app)`.
- **AC-M18.4** `modules:apply` formats the files it writes, and still prints `FORMAT PENDING` before the first install.
- **AC-M18.5** `prettier` is gone, and `eslint` and `typescript` remain only where ADR-0024 lists them. The install reports no missing peer.
- **AC-M18.6** Tests, coverage thresholds, api e2e and builds pass, with no existing test or rule changed.
- **AC-M18.7** The four module combos pass their gates.
- **AC-M18.8** The runtime images stay within `perf-budgets.json` and do not contain Bun.

## Verification

```bash
pnpm install --frozen-lockfile
pnpm exec bun --version
pnpm format:check
pnpm exec turbo run lint typecheck --force
pnpm lint
pnpm test:coverage
pnpm test:e2e
pnpm build
pnpm test:scripts
pnpm modules:check
pnpm docs:check
pnpm perf:check
pnpm modules:matrix
pnpm docker:smoke
pnpm perf:images
```

## ADRs produced

- [ADR-0024](../adr/0024-adopt-bun-static-tools.md): adopt `bun fmt`, `bun lint` and `bun check`.

## Risks & mitigations

| Risk                                             | Mitigation                                              |
| ------------------------------------------------ | ------------------------------------------------------- |
| A global Bun hides a broken local install        | Check the path of the binary that the scripts run.      |
| A gate that passes without checking anything     | Seed a violation for each gate and expect a failure.    |
| A removed package that something still loads     | Run every gate and the module matrix after the removal. |
| A slower `docker` job, already the longest in CI | Compare its time on the first CI run.                   |

## Results (2026-12-29)

- All ACs were checked locally on Windows. Lint and types of api and contracts also passed in a Linux container. The first CI run on this branch is still pending.
- Tests: 626 in `pnpm test:coverage` and 59 api e2e, the same as before.
- The first local image build failed: a cached layer held a truncated `turbo` binary (5 of 62 MB). The cause was not found. After that layer was dropped the smoke test passed, and five cold builds of both images also passed. If `turbo` ends with SIGSEGV in an image build, drop the cached `pnpm install` layer.

## Definition of Done

All ACs pass, ADR-0024 is accepted, and the docs and the CHANGELOG describe the new tools.
