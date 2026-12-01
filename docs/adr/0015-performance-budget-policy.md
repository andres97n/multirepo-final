# ADR-0015 — Performance budget policy

- Status: Accepted
- Date: 2026-12-01
- Supersedes: — / Superseded-by: —

## Context

M14 needs performance budgets that CI enforces. They must come from real measurements, a child project must be able to tune them, and no config change may switch them off. The milestone file calls this ADR "ADR-0013", but that number and 0014 were already taken, so it is ADR-0015.

## Decision

- **Baseline first.** `docs/perf/baseline.md` records measured numbers, date, versions and machine before any budget value exists. Budgets are baseline + 10 % headroom: KB and MB are rounded up, and Lighthouse scores are `min × 0.9`, rounded down to 2 decimals.
- **One config file.** `perf-budgets.json` has three sections:
  - `routes.<route>.firstLoadJsKb`
  - `lighthouse.{runs, mode, urls, minScores}`
  - `images.{api,web}.maxMb`
- **Cannot be disabled.** `perf-budgets.schema.json` requires all sections, a non-empty `routes` and values above 0, and rejects `null` and unknown keys. `pnpm perf:check` (CI `quality` job) and `pnpm modules:check` validate it, and `perf:check` fails when the file is missing.
- **First-load JS per route, not total `.next` size.** `scripts/perf/bundle-check.mjs` reads `apps/web/.next/diagnostics/route-bundle-stats.json` (Next 16 Turbopack), dedupes each route's chunk list, and sums the gzip size of each chunk. A breach always blocks CI.
- **Lighthouse CI moves from warn to error.**
  - Runs 3 times per URL with `median-run` aggregation: desktop preset on `lighthouse.urls`, plus mobile on `/`. The mobile run is informational and always `warn`.
  - `lighthouserc.json` and `lighthouserc.mobile.json` are generated from `perf-budgets.json` (`pnpm perf:config write`). `perf:check` fails when they drift.
  - Failed assertions become PR annotations (`::warning::` or `::error::`). Reports are uploaded as the `perf-reports` artifact.
- **Image size.** `pnpm perf:images` runs after `pnpm docker:smoke` in the `docker` job and compares `docker image inspect` sizes (bytes / 1e6) with `images.*.maxMb`. A breach blocks CI.
- **Modules.** A module lists its routes in `modules.json` under `perfRoutes`. `modules:apply` prunes them from `routes` and `lighthouse.urls`, then regenerates the LHCI files. For example, `auth` owns `/login` and `/dashboard`.
- **CI placement.** The reusable workflow `perf.yml` lives in platform-config (v1.1.0), next to the other reusable workflows from ADR-0013. It builds web, runs the bundle check and LHCI, and always uploads the reports.
- **Optional api latency.** `pnpm perf:api` is a fetch-based load script that prints p50, p95 and p99. It replaces the autocannon the milestone suggested: a few lines of Node do the job, so no dependency is added (AGENTS rule 6). It does not run in CI.

## Calibration procedure (warn → error)

1. After each green `main` run, read the median performance score per URL from the `perf-reports` artifact and fill the CI table in `docs/perf/baseline.md`.
2. Once 10 runs are recorded and the spread (max − min) of each score is ≤ 0.05, retune `minScores` from the CI numbers with the same rule (min × 0.9).
3. Promote: set `"mode": "error"` in `perf-budgets.json` (one line), run `pnpm perf:config write`, and commit both.
4. A noisy runner later? Go back to `warn` in a PR that explains why. Never delete the section.

## Alternatives

- **Total `.next/static` size.** Counts code that no route loads, so it says nothing about what users download.
- **LHCI `temporary-public-storage`.** Publishes reports publicly. A workflow artifact is enough.
- **`perf` job inside `ci.yml` only.** Simpler, but it breaks the ADR-0013 rule that reusable CI logic lives in platform-config.
- **autocannon.** Adds a dependency for a script that is optional and runs locally.

## Consequences

- **Raising a budget is a PR.** It changes one number in `perf-budgets.json` and gives the reason in the description.
- **Measurements are local for now.** The baseline was measured on the owner's machine. CI variance (AC-M14.10) is filled in from the first 10 `main` runs.
- **Next upgrades can break the stats file.** A change to `route-bundle-stats.json` breaks the bundle check loudly, not silently. Its fixture tests sit in `scripts/perf/`, and Renovate Next PRs run the `perf` job.
- **Apply now formats its output.** `modules:apply` runs Prettier on the files it rewrites when Prettier is installed. Otherwise it prints `FORMAT PENDING` (run `pnpm format` after `pnpm install`).
