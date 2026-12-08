# syntax=docker/dockerfile:1@sha256:572cebbc2b15e6f84c077742952674889cb63cd5e9b80abdffcbe587b6f19183
# Build context is the repository root: docker build -f apps/web/Dockerfile .

ARG NODE_IMAGE=node:24.23.0-trixie-slim@sha256:83079001d4ca6bf276035aa1c7b819b9542fc87a858a4fdc52ccc014bbf92143
ARG RUNTIME_IMAGE=gcr.io/distroless/nodejs24-debian13:nonroot@sha256:8beef58914f2d015cc01f24e8b004761363b7613163049cb7b751eb475cfe5a7

FROM ${NODE_IMAGE} AS pruner
WORKDIR /repo
RUN npm install --global turbo@2.11.13
COPY . .
RUN turbo prune web --docker

FROM ${NODE_IMAGE} AS deps
WORKDIR /repo
RUN corepack enable
COPY --from=pruner /repo/out/json/ ./
COPY --from=pruner /repo/out/pnpm-lock.yaml /repo/out/pnpm-workspace.yaml /repo/.npmrc ./
RUN pnpm config set store-dir /pnpm/store
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm fetch
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --offline --frozen-lockfile

FROM deps AS build
ARG API_URL=http://api:3001
# @module:auth
ARG APP_ORIGIN=http://localhost:3000
# Build-only placeholder: next.config.ts validates env at build time. It is never
# set in the runtime stage, so it does not ship in the image.
ENV APP_ORIGIN=${APP_ORIGIN} SESSION_SECRET=docker-build-only-session-secret-not-used-at-runtime
# @end-module:auth
ENV API_URL=${API_URL} \
  NEXT_TELEMETRY_DISABLED=1 \
  TURBO_TELEMETRY_DISABLED=1
COPY --from=pruner /repo/out/full/ ./
RUN pnpm exec turbo run build --filter=web

FROM ${RUNTIME_IMAGE} AS runtime
# Distroless: no shell, no package manager, no Debian userland (drops the OS CVEs of trixie-slim; ADR-0014).
# node bundles its own OpenSSL: drop Debian's unused libssl3t64 and its CVEs (ADR-0016).
USER 0
RUN ["/nodejs/bin/node", "-e", "const fs=require('node:fs');const hits=fs.globSync(['/usr/lib/*-linux-gnu/{libssl.so.3,libcrypto.so.3,engines-3,ossl-modules}','/usr/share/doc/libssl3t64','/usr/share/lintian/overrides/libssl3t64','/var/lib/dpkg/status.d/libssl3t64*']);if(!hits.length)process.exit(1);for(const p of hits)fs.rmSync(p,{recursive:true,force:true})"]
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000 NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY --from=build --chown=65532:65532 /repo/apps/web/.next/standalone ./
COPY --from=build --chown=65532:65532 /repo/apps/web/.next/static ./apps/web/.next/static
USER 65532
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=5 \
  CMD ["/nodejs/bin/node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["apps/web/server.js"]
