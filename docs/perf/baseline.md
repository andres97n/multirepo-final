# Performance baseline (M14)

Measured before any budget value was committed (AC-M14.1). Policy and calibration: [ADR-0015](../adr/0015-performance-budget-policy.md).

## Environment

| Item    | Value                                                                            |
| ------- | -------------------------------------------------------------------------------- |
| Date    | 2026-12-01 (01:35 UTC)                                                           |
| Node    | v24.19.0                                                                         |
| Next.js | 16.4.6 (Turbopack)                                                               |
| React   | 19.3.1                                                                           |
| Machine | Windows 11 Pro (MINGW64), AMD Ryzen 7 7700X, local (not the CI runner)           |
| Browser | Chromium from Playwright (`chromium-1255`), used by LHCI through `CHROME_PATH`   |
| Build   | `pnpm turbo run build --filter=web...` (production build, `next start` for LHCI) |

## First-load client JS (gzip)

Source: `apps/web/.next/diagnostics/route-bundle-stats.json`, measured by `scripts/perf/bundle-check.mjs` logic
(shared + route chunks, each counted once, gzip level default).

| Route        | Chunks | Raw KB | Gzip KB |
| ------------ | -----: | -----: | ------: |
| `/`          |      8 |  455.8 |   136.0 |
| `/about`     |      8 |  455.8 |   136.0 |
| `/login`     |      9 |  588.3 |   173.9 |
| `/dashboard` |      9 |  478.9 |   142.7 |

## Lighthouse CI (3 runs per URL, median-run aggregation)

Desktop preset:

| URL      | Category       |  Min | Median |  Max | n   |
| -------- | -------------- | ---: | -----: | ---: | --- |
| `/`      | performance    | 1.00 |   1.00 | 1.00 | 3   |
| `/`      | accessibility  | 1.00 |   1.00 | 1.00 | 3   |
| `/`      | best-practices | 0.96 |   0.96 | 0.96 | 3   |
| `/about` | performance    | 1.00 |   1.00 | 1.00 | 3   |
| `/about` | accessibility  | 1.00 |   1.00 | 1.00 | 3   |
| `/about` | best-practices | 0.96 |   0.96 | 0.96 | 3   |
| `/login` | performance    | 1.00 |   1.00 | 1.00 | 3   |
| `/login` | accessibility  | 0.98 |   0.98 | 0.98 | 3   |
| `/login` | best-practices | 0.96 |   0.96 | 0.96 | 3   |

Mobile preset (`/` only, 3 runs):

| URL | Category       |  Min | Median |  Max | n   |
| --- | -------------- | ---: | -----: | ---: | --- |
| `/` | performance    | 0.98 |   0.98 | 0.98 | 3   |
| `/` | accessibility  | 1.00 |   1.00 | 1.00 | 3   |
| `/` | best-practices | 0.96 |   0.96 | 0.96 | 3   |

## Docker image sizes

MB = bytes / 1e6. Built locally by `pnpm docker:smoke` (M12).

| Image       | Bytes     |    MB |
| ----------- | --------- | ----: |
| `smoke-api` | 308514756 | 308.5 |
| `smoke-web` | 269822167 | 269.8 |

## Variance

- **Local (this machine):** zero spread across the 3 LHCI runs for every URL and category above
  (min = median = max). Bundle sizes and image sizes are deterministic for a given lockfile.
- **CI runner (ubuntu-24.04):** to be filled from the first 10 green `main` runs.

| Metric                       | Runs | Min | Median | Max | Spread |
| ---------------------------- | ---: | --: | -----: | --: | -----: |
| LHCI desktop `/` performance |   10 |   – |      – |   – |      – |
| LHCI desktop `/login` perf.  |   10 |   – |      – |   – |      – |
| LHCI mobile `/` performance  |   10 |   – |      – |   – |      – |

Promotion of `lighthouse.mode` from `warn` to `error` happens only after this table shows low variance
(see the calibration procedure in [ADR-0015](../adr/0015-performance-budget-policy.md)).

## Budgets derived

Rule: baseline plus 10 % headroom, rounded up for KB and MB; scores are `min × 0.9`, rounded down to two decimals.
Values committed in `perf-budgets.json`.

| Budget                                | Baseline | Rule                      | Budget |
| ------------------------------------- | -------- | ------------------------- | -----: |
| `routes["/"].firstLoadJsKb`           | 136.0 KB | 136.0 × 1.1 = 149.6 → up  | 150 KB |
| `routes["/about"]`                    | 136.0 KB | 136.0 × 1.1 = 149.6 → up  | 150 KB |
| `routes["/login"]`                    | 173.9 KB | 173.9 × 1.1 = 191.3 → up  | 192 KB |
| `routes["/dashboard"]`                | 142.7 KB | 142.7 × 1.1 = 157.0 → up  | 157 KB |
| `lighthouse.minScores.performance`    | 1.00     | 1.00 × 0.9 = 0.90         |   0.90 |
| `lighthouse.minScores.accessibility`  | 0.98     | 0.98 × 0.9 = 0.882 → 0.88 |   0.88 |
| `lighthouse.minScores.best-practices` | 0.96     | 0.96 × 0.9 = 0.864 → 0.86 |   0.86 |
| `images.api.maxMb`                    | 308.5 MB | 308.5 × 1.1 = 339.4 → up  | 340 MB |
| `images.web.maxMb`                    | 269.8 MB | 269.8 × 1.1 = 296.8 → up  | 297 MB |
