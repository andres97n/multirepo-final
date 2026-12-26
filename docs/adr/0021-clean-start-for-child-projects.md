# ADR-0021 — Clean start for child projects

- Status: Accepted
- Date: 2026-12-25
- Supersedes: — / Superseded-by: —

## Context

`modules:apply` pruned code but not docs. A child scaffolded from v1.2.2 had broken links, docs that described the base (both engines, the matrix, the milestones) and ADRs, a CHANGELOG and a skill it had no use for. Each scaffold needed a manual rewrite (issue #66).

## Decision

Every child starts clean, through the pruning that already exists ([ADR-0011](./0011-module-manifest-marker-pruning.md)):

- Markdown files take marker regions, written as HTML comments.
- A `base` module in `modules.json` owns what only serves the boilerplate: its plan, ADRs, release notes, FORKING guide, live checks, module matrix and the prose about them. `/scaffold` always passes `--without=base`; CI and the matrix keep it.
- Removing `base` also strips citations of base ADRs, because the child's own ADRs reuse those numbers.
- `scripts/scaffold-docs.test.mjs` prunes a copy of the repo to each of the four combos and fails on a broken link or a leftover mention.

## Alternatives

- **An option of `/scaffold`.** Rejected: two kinds of child, and twice the docs to keep right.
- **Separate child versions of the docs.** Rejected: they would drift from the base's.
- **Keep the base ADRs in the child.** Rejected: they record decisions of another repository and take the child's numbers.

## Consequences

- Shared docs must be written so they read well with any region removed, and tables with rows of several modules are split.
- ADR citations must follow the forms the script removes, and each new ADR is listed in `modules.json`. The test catches a miss.
- A child reads the update guide and the history in the base repository, and gets conflicts on marker lines when it cherry-picks.
