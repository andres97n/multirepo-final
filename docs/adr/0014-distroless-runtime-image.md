# ADR-0014 — Distroless runtime image for api and web

- Status: Accepted
- Date: 2026-11-30
- Supersedes: [ADR-0012](./0012-docker-turbo-prune-compose.md) (runtime base image only) / Superseded-by: [ADR-0016](./0016-remove-libssl-from-runtime.md) (`libssl3t64` CVE acceptance only)

## Context

ADR-0012 put the runtime stage of both images on `node:24-trixie-slim`. Trivy found 51 HIGH CVEs in its Debian OS packages (util-linux family, gzip, libacl1, pam, systemd libs, ncurses, perl-base, zlib1g, libzstd1). 50 had no upstream fix, so a digest bump could not clear them, and they were accepted as `EXC-2026-1` in `.security/exceptions.json`. The app never calls any of these packages. ADR-0012 rejected distroless because the smoke test's `id -u` and leak checks needed a shell.

## Decision

- The `runtime` stage of `apps/api/Dockerfile` and `apps/web/Dockerfile` uses `gcr.io/distroless/nodejs24-debian13:nonroot`, pinned by digest (`RUNTIME_IMAGE` build arg). The `pruner`, `deps` and `build` stages stay on `node:24-trixie-slim` (`NODE_IMAGE`).
- The image has no shell, no package manager and no Debian userland. Its `ENTRYPOINT` is `/nodejs/bin/node`, and `node` is **not** on `PATH`:
  - `CMD` lists only the script: `["dist/main.js"]` (api), `["apps/web/server.js"]` (web).
  - `HEALTHCHECK` calls `/nodejs/bin/node -e "fetch(...)"`.
  - One-off commands pass only the script: `docker compose run --rm api dist/infra/database/postgres/migrate.js`.
- It runs as uid `65532` (`nonroot`). Files are copied with `--chown=65532:65532`.
- `scripts/docker-smoke.mjs` runs its in-container checks (NON_ROOT, NO_LEAKS, filesystem size) as `/nodejs/bin/node -e <script>`, with the same rules as the shell versions. A leak scan that fails to run fails the check.
- glibc and libstdc++ are present, so argon2 still loads its prebuilt binary.

## Alternatives

- **Bump the trixie-slim digest only.** Fixes `libzstd1`, leaves 50 HIGH with no fix.
- **Purge packages from trixie-slim.** util-linux, perl-base, gzip and others are Essential in Debian. Removing them is fragile and unsupported.
- **Alpine.** Same reasons as ADR-0012 (argon2 on musl).

## Consequences

- **Trivy (2026-11-30):** 0 CRITICAL and 2 HIGH in both images, both in `libssl3t64` (CVE-2026-107494, CVE-2026-124709, fix deferred in Debian). `EXC-2026-1` now covers only these two.
- **Size:** api 452 → 332 MB, web 392 → 272 MB (as listed by Docker; `perf-budgets.json` holds the measured baselines). Both are still above the M14 targets (250 / 200 MB).
- **Debugging:** there is no shell. Use `docker compose exec <svc> /nodejs/bin/node -e "..."`, or the `:debug-nonroot` tag of the same image, which adds busybox, for local debugging only.
- Renovate updates the distroless digest like any other Docker digest. Re-scan with Trivy on every bump (CI `docker` job).
