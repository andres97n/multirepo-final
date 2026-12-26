# @repo/contracts

Single source of truth for HTTP shapes. Zod 4 schemas + inferred types, built
for ESM and CJS consumers.

## Contract-first rule

HTTP request/response shapes are defined **here first**; `api` and `web` import
them. The full flow is in [`docs/ARCHITECTURE.md`](../../docs/ARCHITECTURE.md#contract-first-flow).

## Layout

- `src/http` — `successEnvelope`, `ErrorEnvelope`, `REQUEST_ID_PATTERN` / `isValidRequestId` (shared by api and web)
- `src/errors` — `ErrorCode`, `ErrorCodes`
- `src/pagination` — `PageQuery`, `paginated`
- `src/filters` — `filterSpec`, `FilterOps`
- `src/health` — `Health`

<!-- @module:auth -->

- `src/auth` — `Role`, `LoginInput`, `Password`, `MeResponse`. Optional module: nothing else imports it, and `src/index.ts` does not re-export it.

<!-- @end-module:auth -->

`src/index.ts` re-exports every folder that is not an optional module.

## Adding a schema

1. Create `src/<name>/index.ts` with the schema + inferred type export.
2. Add a `tsdown.config.ts` entry and a `package.json` `exports` subpath.
3. Add colocated tests under `src/<name>/`.
4. Run the gates: `pnpm --filter @repo/contracts build test test:coverage check:exports lint typecheck`.

## Notes

- `zod` is a peer dependency; apps own the zod version.
