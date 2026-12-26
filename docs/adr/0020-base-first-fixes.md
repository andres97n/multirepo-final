# ADR-0020 — Base-first fixes for child projects

- Status: Superseded by [ADR-0022](./0022-report-base-bugs-as-issues.md)
- Date: 2026-12-24
- Supersedes: — / Superseded-by: [ADR-0022](./0022-report-base-bugs-as-issues.md)

## Context

Children pull base changes selectively (PRD §8), but nothing told an agent what to do on finding a bug or improvement in inherited code. Fixing it in the child leaves the base and the other children broken, and the copies drift.

## Decision

The fix starts in the base. The child's agent stops, reports it in a `Proposed` ADR, and applies at most an approved, marked temporary patch. The base fixes it on an incident branch merged into `develop`, and the child cherry-picks it. A security vulnerability also gets a dated exception (`tool: agent-review` when no scanner found it). The steps are in [FORKING.md](../FORKING.md#found-a-base-bug-or-improvement-in-a-child).

## Alternatives

- **Fix in the child, port back later.** Rejected: porting back is easy to forget.
- **Never patch in the child.** Rejected: it can leave a child blocked until the next base release.
- **A GitHub issue instead of an ADR.** Rejected: an issue is public, and the child would keep no record of its own.

## Consequences

- A child may wait for a base release.
- Its ADR numbers can collide with later base ADRs; renumber the child's file when pulling.
- An expired exception fails the child's CI until it is renewed or fixed.
