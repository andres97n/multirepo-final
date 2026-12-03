# ADR-0016 — Remove Debian's libssl3t64 from the runtime images

- Status: Accepted
- Date: 2026-12-02
- Supersedes: [ADR-0014](./0014-distroless-runtime-image.md) (accepting the `libssl3t64` CVEs; the base image choice stands) / Superseded-by: —

## Context

After ADR-0014, both images still had 2 HIGH CVEs in `libssl3t64` (CVE-2026-107494, CVE-2026-124709, QUIC denial of service), accepted as `EXC-2026-1`. Debian postponed the fix for trixie, and the newest `distroless/nodejs24-debian13` digest still ships the vulnerable `3.5.9-1~deb13u1`. `/nodejs/bin/node` bundles its own OpenSSL and links neither `libssl.so.3` nor `libcrypto.so.3`.

## Decision

- The `runtime` stage of both Dockerfiles deletes the package's libraries, engines, docs and dpkg record. It runs `/nodejs/bin/node` as `USER 0` for that one step; the image still runs as `65532`. The step fails the build if it matches nothing.
- `scripts/docker-smoke.mjs` fails `NO_LEAKS_*` if `libssl.so.3`, `libcrypto.so.3` or the dpkg record is back.
- `RUNTIME_IMAGE` moves to the digest current on 2026-12-02. `EXC-2026-1` is removed.

## Alternatives

- **Keep the exception until Debian ships a fix.** Leaves unused vulnerable code in the image, with no fix date.
- **`nodejs24-debian12`.** Not affected by these two, but its `libssl3` 3.0.18 is behind bookworm security.
- **Install the fixed OpenSSL from sid.** Mixes Debian releases.
- **Copy the filesystem into `scratch` after deleting.** Removes the bytes from the lower layer too, but loses the base image config, which would have to be repeated in both Dockerfiles.

## Consequences

- Trivy (2026-12-02): 0 HIGH and 0 CRITICAL in both images.
- The files are removed by whiteout: they are gone from the container filesystem, but their bytes stay in the base layer, so the image does not shrink.
- No system OpenSSL exists at runtime. A native dependency that links `libssl.so.3` would fail to load; drop the removal step or bundle OpenSSL in that dependency, with a new ADR.
- When Debian fixes the package, removing this step is optional: nothing uses the library.
