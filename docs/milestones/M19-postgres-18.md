# M19 — PostgreSQL 18

| Field      | Value                                                                                                                     |
| ---------- | ------------------------------------------------------------------------------------------------------------------------- |
| Status     | Done                                                                                                                      |
| Depends on | [M18](./M18-bun-static-tools.md)                                                                                          |
| PRD refs   | — (post-v1 change, [#84](https://github.com/andres97n/multirepo-final/issues/84), [ADR-0025](../adr/0025-postgres-18.md)) |
| Axes       | —                                                                                                                         |

## Goal

Tests, development and production run the same PostgreSQL major, 18.

## Scope

The `postgres` image and data volume in `compose.dev.yaml` and `compose.yaml`; the Renovate rules; the upgrade steps for existing installs; docs.

## Out of scope

- PGlite (already PostgreSQL 18), the Drizzle adapter, migrations and the provisioning script.
- An automated data upgrade.
- The release and version bump.

## Tasks

- [x] Move both compose files to `postgres:18`, pinned by digest, with the volume at `/var/lib/postgresql`.
- [x] Update the Renovate `postgres` and PGlite rules.
- [x] Check a fresh volume, persistence and a 17 to 18 dump and restore on real containers.
- [x] Write ADR-0025, update ARCHITECTURE and add the CHANGELOG entry with the upgrade steps.

## Deliverables

- `compose.dev.yaml`, `compose.yaml`, `renovate.json`
- `docs/adr/0025-postgres-18.md`

## Acceptance criteria

- **AC-M19.1** Both compose files use `postgres:18` pinned by digest and mount `postgres-data` at `/var/lib/postgresql`.
- **AC-M19.2** The server reports major 18, the `app` role is not a superuser, and data survives `down` and `up`.
- **AC-M19.3** Data written on 17 is restored on 18 by the documented steps, with the same table owners.
- **AC-M19.4** `test`, `test:scripts`, `modules:check`, `docs:check` and `docker:smoke` pass, and on a tree pruned to Postgres so do `test:e2e`, `test:e2e:web` and `docker:smoke`.

## Verification

```bash
pnpm modules:check
pnpm docs:check
pnpm test:scripts
pnpm test
pnpm test:e2e
pnpm test:e2e:web
pnpm docker:smoke
bash scripts/live-check/docker-postgres.sh
```

After the commit (these use `HEAD`):

```bash
bash scripts/live-check/modules-postgres.sh auth
bash scripts/live-check/modules-postgres.sh no-auth
```

## ADRs produced

- [ADR-0025](../adr/0025-postgres-18.md): run PostgreSQL 18.

## Risks & mitigations

| Risk                                           | Mitigation                                                    |
| ---------------------------------------------- | ------------------------------------------------------------- |
| A 17 volume does not start on 18               | CHANGELOG marks the change as breaking and gives the steps.   |
| A wrong mount path loses data on recreate      | Check that a table survives `down` and `up`.                  |
| The base tree is Mongo, so gates skip Postgres | Run the Postgres checks on a pruned copy of the working tree. |

## Results (2027-01-01)

- All ACs were checked locally on Windows. A fresh volume reports 18.7, data survives `down` and `up`, and a 17 dump restores on 18 with the same owners.
- `test`, `test:e2e` (59), `test:e2e:web` (14), `test:scripts` (121) and `docker:smoke` pass; on a tree pruned to Postgres so do api and web e2e and the smoke test.
- `modules-postgres.sh` uses `HEAD`, so it runs after the commit. The CI matrix has not run yet.

## Definition of Done

All ACs pass, ADR-0025 is accepted, and the docs and the CHANGELOG describe the upgrade.
