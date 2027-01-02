# ADR-0025 — Run PostgreSQL 18

- Status: Accepted
- Date: 2027-01-01
- Supersedes: — / Superseded-by: —

## Context

PGlite 0.5, used by the tests, runs PostgreSQL 18, while `compose.dev.yaml` and `compose.yaml` ran 17. Hosted services default to 18 ([#84](https://github.com/andres97n/multirepo-final/issues/84)).

## Decision

- Both compose files use `postgres:18`, pinned by digest.
- The data volume mounts at `/var/lib/postgresql`: the 18 image keeps data in a per-major subdirectory.
- Renovate blocks 19, because a major needs a data migration. PGlite stays on 0.5, since 0.6 is PostgreSQL 19.

## Alternatives

- **Stay on 17.** Tests would keep running a newer major than development and production.
- **Set `PGDATA` to the old path.** Keeps the mount line, but departs from the image layout and still cannot read 17 data.

## Consequences

- **Breaking for existing installs:** a 17 volume does not start on 18. It has to be recreated, or dumped on 17 and restored on 18.
- The next major upgrade can use `pg_upgrade --link`, since both versions fit under one mount.
