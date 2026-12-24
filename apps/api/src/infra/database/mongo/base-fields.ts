import { Schema, type SchemaDefinition, type SchemaDefinitionType } from 'mongoose';
import { DEFAULT_RECORD_STATUS, RECORD_STATUSES, type RecordStatus } from '../core/record-status';

/**
 * The `recordStatus` base field `createBaseSchema` adds to every collection
 * schema (mirrors Postgres `baseColumns`). Entities never carry it: the
 * repository mappers strip it and it stays reserved for writes.
 */
const RECORD_STATUS_FIELD = {
  type: String,
  required: true,
  enum: RECORD_STATUSES,
  default: DEFAULT_RECORD_STATUS,
} as const;

/** The stored-document-only base fields (entities keep the port shape). */
export interface BaseFields {
  recordStatus: RecordStatus;
}

/**
 * Parent schema factory (mirrors Postgres `baseColumns`): the given definition
 * plus `recordStatus`, with Mongoose `timestamps` on, so every collection
 * stores `createdAt` and `updatedAt`.
 */
export function createBaseSchema<T extends BaseFields>(
  definition: SchemaDefinition<SchemaDefinitionType<T>, T>,
): Schema<T> {
  return new Schema<T>({ ...definition, recordStatus: RECORD_STATUS_FIELD }, { timestamps: true });
}
