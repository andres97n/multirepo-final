# M17 — Bun toolchain evaluation

| Field      | Value                                                                                    |
| ---------- | ---------------------------------------------------------------------------------------- |
| Status     | Done                                                                                     |
| Depends on | [M16](./M16-acceptance.md)                                                               |
| PRD refs   | None (post-v1 tooling evaluation, see [ADR-0023](../adr/0023-evaluate-bun-toolchain.md)) |
| Axes       | —                                                                                        |

## Goal

Know, with measurements from this repo, whether Bun 1.5 should replace Vitest, ESLint, Prettier, `tsc` or pnpm, one verdict per tool.

## Scope

A trial in a disposable clone, its results, and the verdicts recorded in ADR-0023.

## Out of scope

- Migrating anything. An adopted tool gets its own milestone.
- Bun as the production runtime, Docker images and `platform-config` changes.

## Tasks

- [x] Write ADR-0023 as `Proposed`, with the adoption criteria fixed before measuring.
- [x] Update the local Bun to 1.5 or later.
- [x] Format: compare `bun fmt` with Prettier.
- [x] Types: compare `bun check` with `tsc`, per workspace.
- [x] Lint: compare the effective rules of `bun lint` and ESLint, and check that seeded violations are caught.
- [x] Tests: run every suite with `bun test`, without changing a test.
- [x] Coverage: compare the figures and check the per-folder thresholds.
- [x] Install: compare `bun install` with pnpm, including overrides, release age and install scripts.
- [x] Measure each pair of tools, and compare with recent CI job times.
- [x] Record the results and complete ADR-0023.

## Deliverables

- `docs/adr/0023-evaluate-bun-toolchain.md`
- `docs/perf/bun-evaluation.md`

## Acceptance criteria

- **AC-M17.1** `bun --version` reports 1.5.0 or later, and the results name the exact version used.
- **AC-M17.2** The report lists the files that `bun fmt` and Prettier format differently, and the errors that `bun check` reports and `tsc` does not.
- **AC-M17.3** The report lists every active ESLint rule that `bun lint` does not enforce. Seeded violations of `no-floating-promises`, `no-unnecessary-condition` and `react-hooks/rules-of-hooks` are each reported as caught or missed.
- **AC-M17.4** For every suite, the report gives the number of tests run by Vitest and by Bun, and the cause of each failure or difference. No test is edited, skipped or relaxed.
- **AC-M17.5** The report states whether the per-folder coverage thresholds can be kept, and how.
- **AC-M17.6** Each timing is the median of three uncached runs, with the command written down.
- **AC-M17.7** ADR-0023 gives a verdict (adopt, wait or reject) for each tool, checked against its three criteria.
- **AC-M17.8** The repo's code, dependencies and CI are unchanged.

## Verification

```bash
bun --version
pnpm docs:check
pnpm modules:check
pnpm test:scripts
pnpm format:check
git diff --stat develop
```

## ADRs produced

- [ADR-0023](../adr/0023-evaluate-bun-toolchain.md): evaluate the Bun toolchain, tool by tool.

## Risks & mitigations

| Risk                                               | Mitigation                                                          |
| -------------------------------------------------- | ------------------------------------------------------------------- |
| A green Bun run that executes fewer tests          | Compare test counts per suite, not only exit codes.                 |
| Timings distorted by caches or parallel work       | Bypass the Turbo cache, run timings one at a time, take the median. |
| Results that expire with the next Bun release      | Record the exact version, and name the gap behind each "wait".      |
| Updating Bun affects other projects on the machine | Keep the previous version installed until M17 ends.                 |

## Definition of Done

All ACs pass, ADR-0023 carries the verdicts and is ready for the owner to accept, and the CHANGELOG has its entry.
