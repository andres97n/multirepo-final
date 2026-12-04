/**
 * The shared request-id rule (PRD FR-4.3): 1-64 chars of `[A-Za-z0-9._-]`.
 * uuids, ulids and plain trace ids (e.g. `live-check-rid-123`) all pass; empty,
 * oversized or hostile values (`<script>`, spaces, …) are rejected. Both the
 * api and the web echo ids that match and mint a fresh one otherwise.
 */
export const REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;

/** True for values that satisfy {@link REQUEST_ID_PATTERN}. */
export function isValidRequestId(value: unknown): value is string {
  return typeof value === 'string' && REQUEST_ID_PATTERN.test(value);
}
