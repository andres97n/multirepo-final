# Architecture Decision Records

One file per decision, numbered in order. ADRs are immutable: to change a decision, write a new ADR that supersedes the old one and update only the `Status` / `Supersedes` lines of both (the `/adr` skill does this). New ADRs start from [0000-template.md](./0000-template.md).

`pnpm docs:check` fails if an ADR file is missing from this table.

| ADR                                                        | Title                                                                       | Status                                                               | Date       |
| ---------------------------------------------------------- | --------------------------------------------------------------------------- | -------------------------------------------------------------------- | ---------- |
| [0001](./0001-monorepo-and-tooling.md)                     | Monorepo and tooling                                                        | Accepted                                                             | 2026-11-15 |
| [0002](./0002-zod-contracts-single-source.md)              | Zod contracts as single source                                              | Accepted                                                             | 2026-11-15 |
| [0003](./0003-validation-openapi-from-zod.md)              | Validation and OpenAPI from Zod                                             | Accepted                                                             | 2026-11-15 |
| [0004](./0004-db-ports-and-adapters.md)                    | DB behind ports; one primary engine per app                                 | Accepted                                                             | 2026-11-22 |
| [0005](./0005-drizzle-postgres-adapter.md)                 | Drizzle for the optional Postgres adapter                                   | Accepted                                                             | 2026-11-22 |
| [0006](./0006-auth-jwt-rotating-refresh.md)                | Auth: JWT access + rotating refresh families, Argon2id, progressive lockout | Accepted                                                             | 2026-11-22 |
| [0007](./0007-shared-ui-package-tailwind-tokens-shadcn.md) | Shared UI package with Tailwind v4 tokens + shadcn                          | Accepted                                                             | 2026-11-23 |
| [0008](./0008-csp-static-vs-dynamic-routes.md)             | CSP: nonce for dynamic routes, nonce-less for static routes                 | Accepted (refined by [0010](./0010-dynamic-global-not-found.md))     | 2026-11-23 |
| [0009](./0009-bff-session-cookie-csrf-key-rotation.md)     | BFF session cookie, CSRF strategy and key rotation                          | Accepted                                                             | 2026-11-24 |
| [0010](./0010-dynamic-global-not-found.md)                 | Unmatched URLs render a dynamic `global-not-found`                          | Accepted                                                             | 2026-11-24 |
| [0011](./0011-module-manifest-marker-pruning.md)           | Module manifest, marker convention and pruning script                       | Accepted                                                             | 2026-11-24 |
| [0012](./0012-docker-turbo-prune-compose.md)               | Docker images via turbo prune; runtime layout; compose files                | Partially superseded by [0014](./0014-distroless-runtime-image.md)   | 2026-11-25 |
| [0013](./0013-central-platform-config-ci.md)               | Central platform-config: Renovate preset + reusable CI workflows            | Accepted                                                             | 2026-11-28 |
| [0014](./0014-distroless-runtime-image.md)                 | Distroless runtime image for api and web                                    | Partially superseded by [0016](./0016-remove-libssl-from-runtime.md) | 2026-11-30 |
| [0015](./0015-performance-budget-policy.md)                | Performance budget policy                                                   | Accepted                                                             | 2026-12-01 |
| [0016](./0016-remove-libssl-from-runtime.md)               | Remove Debian's libssl3t64 from the runtime images                          | Accepted                                                             | 2026-12-02 |

Partial supersession: 0014 replaces only the runtime base image of 0012; 0016 replaces only 0014's acceptance of the `libssl3t64` CVEs. The rest of each older ADR stands.

History check (M15): after acceptance, edits were limited to `Supersedes` / `Superseded-by` lines and cross-links. The one exception is ADR-0013, whose body was corrected on its acceptance day, before M13 closed (`eac561d`: the `ci-ok` rule and the gitleaks allowlist scope).
