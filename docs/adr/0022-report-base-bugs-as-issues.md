# ADR-0022 — Report base bugs as issues in the base

- Status: Accepted
- Date: 2026-12-25
- Supersedes: [ADR-0020](./0020-base-first-fixes.md) / Superseded-by: —

## Context

[ADR-0020](./0020-base-first-fixes.md) made a child report a base bug in a `Proposed` ADR of its own. That report stays in the child, so someone has to carry it to the base, and it uses one of the child's ADR numbers for something that is not the child's decision.

## Decision

Base-first stays: the child's agent stops, tells the user, and never fixes base code on its own; the fix lands in the base and the child cherry-picks it. What changes is the report: it is always an issue in the base repository, opened after the user approves the draft. A temporary patch still needs approval and names the issue.

A vulnerability never goes in an issue. It uses the base's private report, plus a dated exception in the child. The steps are in [FORKING.md](../FORKING.md#found-a-base-bug-or-improvement-in-a-child).

## Alternatives

- **Keep the ADR in the child.** Rejected for the reasons above.
- **Both an ADR and an issue.** Rejected: two records of the same thing.

## Consequences

- Issues are public, so the draft must leave out the child's name, code and data.
- The child's only record is the CHANGELOG note of a temporary patch, when there is one.
- A child may still wait for a base release.
