# ADR-0017 — Refresh grace re-serves the winner's pair; the BFF forwards the client IP

- Status: Accepted
- Date: 2026-12-04
- Supersedes: [ADR-0006](./0006-auth-jwt-rotating-refresh.md) (grace-window behaviour only), [ADR-0009](./0009-bff-session-cookie-csrf-key-rotation.md) (client-IP consequence only) / Superseded-by: —

## Context

A review of v1.0.0 against the PRD found two auth defects.

1. **Grace window logouts (FR-2.4, FR-2.8).** In ADR-0006, a replay inside `REFRESH_GRACE_SECONDS` rotated the family head a second time.
   - With two parallel refreshes, one cookie ended up holding a retired token. Its next refresh, after the grace window had closed, looked like reuse and revoked the whole family.
   - Three parallel refreshes revoked the family immediately.
   - Parallel requests are normal in the BFF (tabs, RSC prefetches), so users were logged out at random.
2. **Login throttle shared by everyone (FR-2.6).** The web BFF made every api call without the client's IP. With `TRUST_PROXY=0`, the api's per-IP login throttle keyed on the BFF, so one client could block logins for all users. Sessions also recorded the web server's IP and user agent. ADR-0009 deferred this.

## Decision

1. **Grace replays get the winner's exact pair.**
   - After a successful rotation, `AuthService` keeps the returned `TokenPair` in a per-process map, keyed by the hash of the token that was rotated away, for `REFRESH_GRACE_SECONDS`.
   - A replay of that token inside the window receives the same pair, and nothing rotates again.
   - On a cache miss (another api instance, or a just-lost race), the previous re-rotate path still applies.
   - Family revocations in the replay path now also invalidate the revocation cache.
2. **The BFF deduplicates refreshes.** `auth-proxy.ts` runs at most one `POST /auth/refresh` per refresh token at a time in each Next process.
3. **The BFF forwards the client.**
   - `apiPost`/`apiGet` take `client: { ip, userAgent }`. Login, logout and the proxy refresh pass `clientInfoFromHeaders(request.headers)`.
   - The forwarded IP is the rightmost `x-forwarded-for` entry, falling back to `x-real-ip`. Only IPv4/IPv6 text of up to 64 characters is forwarded.
   - The api env examples (`apps/api/.env.example`, `docker/api.env.example`) set `TRUST_PROXY=1`, so the api trusts the one BFF hop. The schema default stays `0`.

## Alternatives

- **Store the successor token in the database.** This works across instances, but the database would hold a usable refresh secret, or an encrypted one that needs a new key. Rejected for v1. The per-process cache follows the revocation cache: move both to Redis when the api scales out (ADR-0006).
- **Remove the grace window.** Simpler, but every parallel refresh would log the user out.
- **Keep the shared throttle.** It is safe against spoofing, but one client can lock everyone out, and the PRD requires a per-IP throttle.

## Consequences

- Parallel refreshes no longer log users out within one api instance. Several api instances still race only inside the 10 s window, and the old behaviour applies there.
- The raw refresh token of the winning rotation stays in api memory for the grace window (up to 10 s).
- **Deployment requirement:** Next 16 sets `x-forwarded-for` only when the header is absent; it does not append to it.
  - Without a reverse proxy in front of web that appends to or overwrites `x-forwarded-for`, a client can choose its own throttle bucket.
  - Per-account progressive lockout still limits password guessing on each account.
  - Production must run web behind exactly one such proxy. With more proxies, extend `clientInfoFromHeaders` to read the right hop.
- `TRUST_PROXY=1` is correct only while the api is reachable solely through the BFF (`compose.yaml` binds it to `127.0.0.1`). If the api is exposed directly, set `TRUST_PROXY=0`.
