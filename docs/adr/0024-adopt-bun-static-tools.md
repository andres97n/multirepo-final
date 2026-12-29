# ADR-0024 — Adopt `bun fmt`, `bun lint` and `bun check`

- Status: Accepted
- Date: 2026-12-29
- Supersedes: [ADR-0001](./0001-monorepo-and-tooling.md) (the format, lint and typecheck commands only) / Superseded-by: —

## Context

[ADR-0023](./0023-evaluate-bun-toolchain.md) found that Bun 1.5.0 gives the same results as Prettier, ESLint and `tsc --noEmit` on this repo in about a tenth of the time. It assumed that adopting them would make Bun a separate install on every machine and in the `platform-config` workflows. Bun is also published on npm, which avoids both.

## Decision

- **Bun is a root devDependency, pinned exactly** (`bun` 1.5.0). `pnpm install` brings it, Renovate updates it, and its install script is allowed in `pnpm-workspace.yaml` because it puts the binary in place. `platform-config` does not change.
- `format` and `format:check` run `bun fmt`, `lint` runs `bun lint --type-aware`, and `typecheck` runs `bun check`. The pre-commit hook and `modules:apply` use the same tools.
- Every call passes `--no-script`. Without it, `bun lint` runs the package's own `lint` script.
- **The rules do not change.** Bun reads the existing `eslint.config.*`, `prettier.config.mjs` and `.prettierignore`.
- **Packages left unused are removed:**
  - `prettier`, everywhere.
  - `eslint`, except in `config-eslint` and `ui`, whose plugins need it as a peer.
  - `typescript`, except in api and contracts (build), web (Next.js) and `config-eslint` (typescript-eslint).
- pnpm, Turborepo, Vitest and the Node runtime stay.

## Alternatives

- **Install Bun globally.** Versions can drift between machines, and every `platform-config` workflow would need a setup step.
- **Keep `eslint` in every workspace for the editor.** Nothing in the repo would run it there.
- **Move the config to `bunfig.toml`.** Rewrites working rules for no gain, and makes going back harder.

## Consequences

- Lint, types and format take about 4 s without a cache, against about 30 s before (one run, 2026-12-29). CI does not get faster.
- `bun check` follows TypeScript 7.1, while the api and contracts builds and `next build` use 6.0.3. The build still catches an error that only 6.0.3 reports.
- The runtime images do not contain Bun and keep their size (measured locally before and after: api 262.5 MB, web 204.1 MB). In the Docker build stage of the api, `node_modules` grows from 549 to 615 MB; an image build without a cache took 42–50 s, against 44 s before.
- The ESLint editor extension no longer finds `eslint` from api, web or contracts, and Bun has no language server yet. Setting `eslint.nodePath` to `packages/config-eslint/node_modules` in personal editor settings should restore it (not tested).
- A Bun upgrade can change lint, format and type results at once. Treat it as a toolchain upgrade and read its release notes.
- To go back, restore the scripts and the removed packages. No config file has to change.
