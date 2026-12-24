/**
 * Record lifecycle state stored by every adapter (`record_status` on Postgres,
 * `recordStatus` on Mongo) and stripped from entities by the mappers, exactly
 * like the timestamps. It is not an HTTP shape, so it lives here and not in
 * `@repo/contracts`; writes through the port cannot set it (both engines keep
 * the key in `RESERVED_WRITE_KEYS`).
 */
export const RECORD_STATUSES = ['active', 'inactive', 'deleted'] as const;

export type RecordStatus = (typeof RECORD_STATUSES)[number];

/** Statuses `Repository.setStatus` accepts; logical deletion goes through `delete()`. */
export type SettableRecordStatus = Exclude<RecordStatus, 'deleted'>;

/** Default for every stored record (also the schema default on both engines). */
export const DEFAULT_RECORD_STATUS: RecordStatus = 'active';

/** Logical-deletion marker: hidden from every read and write through the port. */
export const DELETED_RECORD_STATUS: RecordStatus = 'deleted';
