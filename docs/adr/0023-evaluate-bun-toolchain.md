# ADR-0023 — Evaluate the Bun toolchain, tool by tool

- Status: Accepted
- Date: 2026-12-28
- Supersedes: — / Superseded-by: —

## Context

[ADR-0001](./0001-monorepo-and-tooling.md) chose pnpm, Turborepo, Vitest, ESLint, Prettier and Node 24. Bun 1.5 (2026-12-18) now claims to cover every one of those jobs except Turborepo's: `bun install`, `bun test` with a built-in `vitest` module, `bun lint`, `bun fmt` and `bun check`. The owner wants faster local runs and faster CI.

The release is new, and before measuring, its notes and docs left these risks open for this repo:

- **Coverage.** `bun test` documents global thresholds only. This repo sets higher ones per folder (85% on `infra/database/**`, 90% on auth and session code).
- **Tests.** `bun test` does not read `vitest.config`. Support for `globalSetup`, `expectTypeOf` and Nest's decorator metadata is not documented in the release notes.
- **Lint.** The presets use typescript-eslint `strictTypeChecked`. The notes mention only `recommendedTypeChecked` and 62 type-aware rules.
- **Types.** `bun check` follows TypeScript 7.1. The repo pins 6.0.3 because typescript-eslint does not support 7.
- **Install.** No equivalent of `pnpm deploy` was found, and the api image depends on it. The shared `platform-config` workflows set up pnpm.

## Decision

Measure before choosing, in [M17](../milestones/M17-bun-evaluation.md), and decide per tool rather than all at once.

- **Adopt** a tool only if it meets all three conditions, fixed before measuring:
  1. It runs the same tests, or enforces the same effective rules.
  2. It keeps the per-folder coverage thresholds.
  3. It takes at least 30% less time than the current tool for that step.
- Otherwise the verdict is **wait** (a named gap that a later Bun release could close) or **reject**.
- M17 migrates nothing. pnpm and the distroless Node runtime stay throughout. An adopted tool gets its own milestone.

### Verdicts

Measured with Bun 1.5.0; the figures and method are in [bun-evaluation.md](../perf/bun-evaluation.md).

| Tool          | Replaces | Same result            | Coverage thresholds | Time | Verdict    |
| ------------- | -------- | ---------------------- | ------------------- | ---- | ---------- |
| `bun fmt`     | Prettier | Yes, except 1 CSS file | n/a                 | −96% | **Adopt**  |
| `bun lint`    | ESLint   | Yes                    | n/a                 | −90% | **Adopt**  |
| `bun check`   | `tsc`    | Yes                    | n/a                 | −86% | **Adopt**  |
| `bun test`    | Vitest   | Yes, 685 of 685 tests  | **No**              | −51% | **Wait**   |
| `bun install` | pnpm     | Yes, same versions     | n/a                 | −27% | **Reject** |

- **Test: wait** for branch and statement coverage, and for files that no test loads to count. Running Bun locally and Vitest in CI is ruled out: it would keep two test runners.
- **Install: reject.** It misses the 30% mark (and is no faster on a cold install), drops the release-age and install-script settings without a warning, and has the widest reach.
- **Child projects: the same verdict on `bun test`.** It would save about 19 s per uncached local run and nothing in CI, at the cost of the coverage checks above, the preloads for mongoose and e2e, and a split from the base. Revisit when Bun reports branches and counts files that no test loads.
- `bun check` replaces only the `typecheck` step. `tsc` still builds the api, so TypeScript 6.0.3 stays.

## Alternatives

- Migrate everything now: ties every quality gate to a release that is days old.
- Do not evaluate: leaves a possible CI and local speed-up unmeasured.
- Replace only pnpm: the change with the widest reach (Dockerfiles, CI, `platform-config`, scaffold, docs), so the wrong one to start with.

## Consequences

- This ADR changes no tool. [ADR-0024](./0024-adopt-bun-static-tools.md) adopts the three static ones and partially supersedes ADR-0001.
- Adopting `bun install` would also touch [ADR-0012](./0012-docker-turbo-prune-compose.md) and [ADR-0013](./0013-central-platform-config-ci.md). A Bun runtime would touch [ADR-0014](./0014-distroless-runtime-image.md) and [ADR-0016](./0016-remove-libssl-from-runtime.md), and is outside M17.
- Turborepo already caches these tasks, so the real saving is smaller than the raw timings suggest.
- **CI does not get faster.** The `docker` job sets its length (157–177 s, against 39–44 s for `quality`). The gain is in local runs: lint, types and format drop from about 27 s to 3 s without a cache.
- Adopting the three static tools makes Bun required for every gate run. A pinned npm devDependency covers that without a separate install or a `platform-config` change. ESLint's plugins and TypeScript stay installed.
