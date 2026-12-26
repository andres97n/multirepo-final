# Performance baseline (M14)

Measured before any budget value was committed (AC-M14.1). These are the numbers of the boilerplate; a project measures its own as it grows. See [ADR-0015](../adr/0015-performance-budget-policy.md).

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

MB = bytes / 1e6. The budgets come from the CI runner, where `perf:images` blocks. Local sizes (`pnpm docker:smoke`, M12)
are larger on this machine because Docker Desktop uses the containerd image store (`io.containerd.snapshotter.v1`).
On that store `docker image inspect .Size` adds the compressed content blobs to the unpacked layers. The images did not
grow.

`perf:images` detects the containerd store and then sums `docker history` (unpacked layers) instead. Outside CI
(`CI` unset) an over-budget row is reported as `OVER (advisory)` and exits 0. With `CI` set it stays blocking, so a
runner that moves to the containerd store fails loudly and the budgets must be re-derived. The unpacked sum is still
above CI for `smoke-api` (244.6 vs 219.0 MB). The likely cause is the snapshotter's disk accounting of many small
`node_modules` files. That cause is not verified.

| Image       | CI MB (`ubuntu-24.04`) | CI run ids (same size in each)        |
| ----------- | ---------------------: | ------------------------------------- |
| `smoke-api` |                  219.0 | 46560016300, 46931163374, 46932965940 |
| `smoke-web` |                  194.4 | 46560016300, 46931163374, 46932965940 |

Local (2026-12-01):

| Image       | Bytes     |    MB |
| ----------- | --------- | ----: |
| `smoke-api` | 308514756 | 308.5 |
| `smoke-web` | 269822167 | 269.8 |

Local (2026-12-03, Docker 29.10.1, containerd store): `.Size` = unpacked + content.

| Image       | `.Size` MB | Unpacked MB (`docker history` sum) | Content MB |
| ----------- | ---------: | ---------------------------------: | ---------: |
| `smoke-api` |      311.0 |                              244.6 |       66.4 |
| `smoke-web` |      270.0 |                              202.5 |       68.0 |

## Variance

- **Local (this machine):** zero spread across the 3 LHCI runs for every URL and category above
  (min = median = max). Bundle sizes and image sizes are deterministic for a given lockfile.
- **CI runner (`ubuntu-24.04`, AC-M14.10):** measured from the `perf-reports` artifacts of 7 CI runs on 2026-12-01 and
  2026-12-02, with 3 Lighthouse runs per URL in each (21 samples per row).

| Performance score | Samples |  Min | Median |  Max | Spread | Largest spread within one CI run (3 runs) |
| ----------------- | ------: | ---: | -----: | ---: | -----: | ----------------------------------------: |
| Desktop `/`       |      21 | 0.99 |   1.00 | 1.00 |   0.01 |                                      0.01 |
| Desktop `/about`  |      21 | 1.00 |   1.00 | 1.00 |   0.00 |                                      0.00 |
| Desktop `/login`  |      21 | 1.00 |   1.00 | 1.00 |   0.00 |                                      0.00 |
| Mobile `/`        |      21 | 0.98 |   1.00 | 1.00 |   0.02 |                                      0.02 |

Accessibility (1.00; 0.98 on `/login`) and best-practices (0.96) did not vary. CI run ids: 46558897616, 46559386545,
46559392407, 46559519807, 46559533620, 46560016300 (`main`), 46787414211 (`main`; the `perf` job passed, other jobs failed).

This documents the variance; it is not the calibration. `lighthouse.mode` stays `warn` until 10 green `main` runs show each
score varying by 0.05 or less ([ADR-0015](../adr/0015-performance-budget-policy.md)). One green `main` run counts so far.

## Verified failure paths

Checked locally on 2026-12-02 with temporary edits, reverted afterwards:

- **AC-M14.3:** a large client module on `/about` fails `perf:bundle` with
  `/about is 195.1 KB, over its 150 KB budget by 45.1 KB` (exit 1). Without it the check passes.
- **AC-M14.4:** with a minimum best-practices score of 1, `perf:lhci` prints a `::warning::` line and exits 0 in `warn`
  mode, and prints an `::error::` line and exits 1 in `error` mode.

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
| `images.api.maxMb`                    | 219.0 MB | 219.0 × 1.1 = 240.9 → up  | 241 MB |
| `images.web.maxMb`                    | 194.4 MB | 194.4 × 1.1 = 213.8 → up  | 214 MB |
