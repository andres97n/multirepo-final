# Bun 1.5 evaluation (M17)

Results of [M17](../milestones/M17-bun-evaluation.md), measured on 2026-12-28 in a disposable clone of 1.3.0. The decision is in [ADR-0023](../adr/0023-evaluate-bun-toolchain.md). Nothing was migrated.

**Versions:** Bun 1.5.0 against Prettier 3.10.1, ESLint 10.15.0, TypeScript 6.0.3, Vitest 5.1.2 and pnpm 11.28.13, on Node 24.19.0.

**Machine:** Ryzen 7 7700X (8 cores), 31 GB RAM, Windows 11.

## Summary

| Tool                       | Same result                | Current | Bun    | Change | Verdict |
| -------------------------- | -------------------------- | ------- | ------ | ------ | ------- |
| `bun fmt` (Prettier)       | Yes, except 1 file         | 2.5 s   | 0.1 s  | −96%   | Adopt   |
| `bun lint` (ESLint)        | Yes                        | 16.6 s  | 1.6 s  | −90%   | Adopt   |
| `bun check` (`tsc`)        | Yes                        | 7.5 s   | 1.1 s  | −86%   | Adopt   |
| `bun test` (Vitest)        | Tests yes, **coverage no** | 37.6 s  | 18.4 s | −51%   | Wait    |
| `bun install` (pnpm), warm | Yes, same package versions | 8.3 s   | 6.1 s  | −27%   | Reject  |

Lint, types and tests are sums over the workspaces, run directly and without the Turbo cache.

**CI would not finish sooner.** In the three scheduled runs of 2026-12-26 to 2026-12-28, the `docker` job took 157–177 s and set the total. The `quality` job, which holds these steps, took 39–44 s in parallel with it, 11–18 s of them running the gates (with the Turbo cache). The gain is local.

## Timings

Median of three runs after one discarded warm-up, one measurement at a time, in milliseconds.

| Step                | Current | Bun   | Change |
| ------------------- | ------- | ----- | ------ |
| Format              | 2521    | 92    | −96%   |
| Types, contracts    | 917     | 100   | −89%   |
| Types, ui           | 1125    | 100   | −91%   |
| Types, web          | 2272    | 179   | −92%   |
| Types, api          | 3175    | 680   | −79%   |
| Lint, contracts     | 2170    | 153   | −93%   |
| Lint, ui            | 2950    | 171   | −94%   |
| Lint, web           | 4984    | 352   | −93%   |
| Lint, api           | 6459    | 898   | −86%   |
| Tests, contracts    | 618     | 223   | −64%   |
| Tests, ui           | 2794    | 1267  | −55%   |
| Tests, web          | 3130    | 2019  | −35%   |
| Tests, api unit     | 4844    | 3456  | −29%   |
| Tests, api e2e      | 26166   | 11423 | −56%   |
| Coverage, contracts | 696     | 211   | −70%   |
| Coverage, ui        | 2750    | 1204  | −56%   |
| Coverage, web       | 3250    | 2036  | −37%   |
| Coverage, api unit  | 5201    | 3527  | −32%   |
| Install, cold       | 12244   | 13047 | +7%    |
| Install, warm       | 8310    | 6078  | −27%   |

- `bun test` figures use `--parallel`. With `--isolate`, the api unit suite takes 10143 ms, twice as long as Vitest.
- Cold installs depend on the network.

Commands:

| Step     | Current                                             | Bun                                                            |
| -------- | --------------------------------------------------- | -------------------------------------------------------------- |
| Format   | `prettier --check .`                                | `bun fmt --check --no-script`                                  |
| Types    | `tsc -p tsconfig.json --noEmit --incremental false` | `bun check --no-script -p tsconfig.json --incremental false`   |
| Lint     | `eslint . --max-warnings 0`                         | `bun lint --type-aware --max-warnings=0 --no-script`           |
| Tests    | `vitest run`                                        | `bun test --globals=vitest --parallel`, plus the options below |
| Coverage | `vitest run --coverage`                             | the same, with `--coverage`                                    |
| Install  | `pnpm install --frozen-lockfile --ignore-scripts`   | `bun install --frozen-lockfile --ignore-scripts`               |

`--no-script` matters: without it, `bun lint` runs the package's own `lint` script.

## Format

Both tools accept the repo as it is. To test harder, 321 files were reformatted with other options and then restored by each tool. One file differed: `packages/ui/src/tokens.css`, where Bun keeps double quotes in two font lists.

## Types

No difference on the repo. With `exactOptionalPropertyTypes`, `noPropertyAccessFromIndexSignature` and `erasableSyntaxOnly` forced on, both report the same errors (122 in the api). `isolatedDeclarations`, which this repo does not use, gives different error codes and positions.

`bun check` follows TypeScript 7.1, and there is no option to change it. `typescript` 6.0.3 is still needed: `tsc` builds the api, and the lint config loads it.

## Lint

- `bun lint` reads the existing flat config. Active ESLint rules that it does not enforce: **none found**.
- With disable comments ignored and three extra type-aware rules, both linters report the same problems: 40 in the api, 37 in web, 11 in ui and 3 in contracts.
- Seeded violations of `no-floating-promises`, `no-unnecessary-condition` and `react-hooks/rules-of-hooks` are caught, as are those of the database driver import rule, four Playwright rules and two Next rules.
- The Playwright and Next plugins still run as JavaScript, so ESLint and its plugins stay installed. Bun has no language server for the editor yet.

## Tests

| Suite     | Vitest | Bun | Same tests and outcomes |
| --------- | ------ | --- | ----------------------- |
| contracts | 61     | 61  | Yes                     |
| ui        | 41     | 41  | Yes                     |
| web       | 168    | 168 | Yes                     |
| api unit  | 356    | 356 | Yes                     |
| api e2e   | 59     | 59  | Yes                     |

Tests were compared one by one, by file, title and outcome, and none was edited. Three repeated runs per suite gave the same result. Deliberately broken assertions fail, as they should. `expectTypeOf` checks nothing at run time in either runner; `tsc` or `bun check` covers it.

What Bun needs that Vitest does not:

- **api:** decorator options declared in its own tsconfig, because Bun does not resolve `extends: "@repo/config-typescript/nest.json"`.
- **api:** a preload that exposes `Connection` and `ConnectionStates` from mongoose, and that resets `process.argv[1]` so `seed-admin.ts` does not run its CLI.
- **api e2e:** a preload in place of `globalSetup`. It starts one MongoDB per file instead of one per run.
- **web:** three runs instead of one (node, jsdom and the `server-only` test), and `--user-agent=node`.

### Coverage

This is what blocks adoption:

- Bun reports lines and functions only. The web thresholds on branches and statements (80% overall, 90% on session, CSRF and redirect code) cannot be enforced.
- Source files that no test loads are left out, so a new untested file does not lower the figure. Vitest counts it.
- Thresholds per folder need a script that reads the lcov report. A trial script worked for lines.

## Install

- `bun install` converts `pnpm-lock.yaml`. Both lockfiles resolve the same 950 package versions, and the `overrides` are kept.
- **`minimumReleaseAge` and `allowBuilds` are dropped without a warning.** Bun has equivalents (`minimumReleaseAge` in `bunfig.toml`, `trustedDependencies` in `package.json`), but they must be set by hand.
- No equivalent of `pnpm deploy`, which the api image uses, was found in the docs. Docker images were not tested.
