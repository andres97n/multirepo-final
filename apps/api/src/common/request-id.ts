import { isValidRequestId } from '@repo/contracts';
import { v7 as uuidv7 } from 'uuid';

/**
 * The shared rule from `@repo/contracts` (FR-4.3): 1-64 chars of
 * `[A-Za-z0-9._-]`, so uuids, ulids and plain trace ids (as forwarded by the
 * web) are echoed while anything hostile (e.g. `<script>`) or oversized is
 * rejected.
 */
export { isValidRequestId };

export function generateRequestId(): string {
  return uuidv7();
}

/** Echoes a valid incoming id, otherwise generates a fresh uuid v7. */
export function resolveRequestId(incoming: unknown): string {
  return isValidRequestId(incoming) ? incoming : generateRequestId();
}
