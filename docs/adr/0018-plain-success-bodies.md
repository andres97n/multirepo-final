# ADR-0018 — Success responses are the plain contract payload

- Status: Accepted
- Date: 2026-12-04
- Supersedes: — / Superseded-by: —

## Context

PRD §4.1 and §7 describe a uniform response envelope: `SuccessEnvelope<T> = { data: T, meta?: object }` for success and `ErrorEnvelope` for errors.

During M14 (CHANGELOG 0.14.1), success bodies were deliberately left as the plain payload of each route's contract schema. Only errors are wrapped. That decision appeared only in `docs/ARCHITECTURE.md` and the CHANGELOG, not in an ADR, and the PRD was not updated. The v1.0.0 review flagged the mismatch.

## Decision

- Success responses are the plain payload of the route's `@repo/contracts` schema, serialized by `@ZodResponse`. Paginated lists use `paginated()` (`{ items, page, limit, total }`).
- Errors always use `ErrorEnvelope` (`{ error: { code, message, details?, requestId } }`). The uniform envelope requirement applies to errors only.
- `successEnvelope()` stays in contracts for projects that want `meta` on a route. A route that uses it declares the wrapped schema in its contract.
- The PRD was updated to match.

## Alternatives

- **Wrap every success in `{ data, meta? }`.** Every response type and every web call would carry one more layer that adds no information. Pagination already carries its own metadata.
- **Remove `successEnvelope()`.** It is kept because it costs nothing and some child projects need `meta`.

## Consequences

- The web reads responses directly with the contract schema. The OpenAPI document shows the real payloads.
- Clients tell success from failure by HTTP status. An error body always has the `error` key.
