# ADR-0019 — Record status and logical delete in the DB adapters

- Status: Accepted
- Date: 2026-12-23
- Supersedes: — / Superseded-by: —

## Context

Records had creation and modification dates but no lifecycle state, and `delete()` removed them for good in both engines. Projects built on the base need every record to be `active`, `inactive` or `deleted`, and need deletion that keeps the data. `users.status` (`active` / `disabled`) already describes the account, not the record.

## Decision

- Every table and collection has a `recordStatus` base field (`record_status` on Postgres, through `baseColumns`; `recordStatus` on Mongo, through `createBaseSchema`), default `active`. The same two parents provide `createdAt` / `updatedAt`, so sessions now carry `updatedAt` on Mongo too.
- Like the timestamps, it stays in the database: mappers strip it, and `create` / `update` cannot write it.
- `Repository.delete()` marks the record `deleted`. Every port operation ignores `deleted` records.
- `Repository.setStatus(id, 'active' | 'inactive')` is the only other way to change it. `inactive` records stay visible; what `inactive` means is up to the feature.
- Unique constraints stay global: a deleted record keeps its unique values.
- Queries that bypass the port exclude `deleted` themselves, through the adapter's `withNotDeleted` (Mongo) / `notDeleted` (Postgres). This covers every direct user and session query.
- Deleting a user also revokes that user's sessions. The two writes are not transactional: if the second fails, refresh is still rejected because the user is deleted, but access tokens live until they expire and calling `delete()` again returns not found.
- `seed:admin` fails (exit 1) when the admin's email belongs to a deleted account.
- `sessions.deleteExpired` stays a physical delete: it is housekeeping.

## Alternatives

- **Hard delete plus an audit table:** more moving parts for the same recovery need.
- **Partial unique indexes** so deleted values can be reused: the two engines express them differently, and reusing an email would let a new account collide with a restored one. Add per table when a project needs it.
- **Expose `recordStatus` in entities and contracts:** no feature reads it yet.

## Consequences

- Deleted rows accumulate, and personal data stays after `delete()`. A project with erasure obligations needs its own purge.
- Creating a user with a deleted user's email fails with a conflict.
- There is no restore or purge operation through the port.
- A new direct query in a feature repository must add the exclusion; nothing enforces it.
- An access token of a deleted user can stay valid until the revocation cache expires (`AUTH_REVOCATION_CACHE_TTL_SECONDS`).
- Postgres deployments must run `db:migrate`. Mongo needs no migration: documents without the field count as not deleted.
