# syntax=docker/dockerfile:1
# Build context is the repository root: docker build -f apps/api/Dockerfile .

ARG NODE_IMAGE=node:24-trixie-slim@sha256:4d00acb4bcc42c454c4eb801526f7ad7f772ea3bd4fd168c5cc2e384abcbb9d4
ARG RUNTIME_IMAGE=gcr.io/distroless/nodejs24-debian13:nonroot@sha256:675c532423b908f9e56f9d60a4e62309b63cd2a3175acb90a46b96f7ee68e121

FROM ${NODE_IMAGE} AS pruner
WORKDIR /repo
RUN npm install --global turbo@2.11.13
COPY . .
RUN turbo prune api --docker

FROM ${NODE_IMAGE} AS deps
WORKDIR /repo
RUN corepack enable
COPY --from=pruner /repo/out/json/ ./
COPY --from=pruner /repo/out/pnpm-lock.yaml /repo/out/pnpm-workspace.yaml /repo/.npmrc ./
RUN pnpm config set store-dir /pnpm/store
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm fetch
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --offline --frozen-lockfile

FROM deps AS build
ENV TURBO_TELEMETRY_DISABLED=1
COPY --from=pruner /repo/out/full/ ./
RUN pnpm exec turbo run build --filter=api
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm --filter=api deploy --prod --legacy /prod/api

FROM ${RUNTIME_IMAGE} AS runtime
# Distroless: no shell, no package manager, no Debian userland (drops the OS CVEs of trixie-slim; ADR-0014).
ENV NODE_ENV=production PORT=3001
WORKDIR /app
COPY --from=build --chown=65532:65532 /prod/api ./
USER 65532
EXPOSE 3001
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=5 \
  CMD ["/nodejs/bin/node", "-e", "fetch('http://127.0.0.1:3001/api/v1/health/live').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["dist/main.js"]
