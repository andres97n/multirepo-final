import type { PageQuery } from '@repo/contracts';
import type { Filter, Paginated } from './query';
import type { SettableRecordStatus } from './record-status';

/**
 * The persistence port every feature repository depends on. Adapters implement
 * it; feature code never imports a driver (AC-M04.9 / AC-M04.10).
 *
 * Records carry a DB-only `recordStatus` (`active | inactive | deleted`, see
 * `record-status.ts`). Every method below ignores `deleted` records: they are
 * hidden, never hard-removed, and their unique fields stay occupied.
 */
export interface Repository<T, Id = string> {
  /** Throws NotFoundError (missing, malformed id OR logically deleted). */
  findById(id: Id): Promise<T>;
  findOne(filter: Filter): Promise<T | null>;
  findMany(page: PageQuery, filter?: Filter): Promise<Paginated<T>>;
  /** ConflictError(field) on unique violation. */
  create(data: Omit<T, 'id'>): Promise<T>;
  /** NotFoundError if missing/malformed/deleted. */
  update(id: Id, patch: Partial<Omit<T, 'id'>>): Promise<T>;
  /** NotFoundError if missing/malformed/deleted. `inactive` records remain writable. */
  setStatus(id: Id, status: SettableRecordStatus): Promise<T>;
  /** Logical delete: marks `recordStatus = 'deleted'` (and `updatedAt`). */
  delete(id: Id): Promise<void>;
  /** false for missing/malformed/deleted, never throws NotFound. */
  exists(id: Id): Promise<boolean>;
}
