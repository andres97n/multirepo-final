# Forking a new project

How to start a project from this base, and how to pull later base changes into it. The model comes from PRD §8: children are independent repositories that take base changes selectively.

## New project

1. **Clone, don't fork.** `git clone https://github.com/andres97n/multirepo-final.git my-app`. Fork only if you will contribute back to the base.
2. **Fresh history.** Delete `.git`, then `git init`. Make the first commit when you ask for it (agents commit only on request, see AGENTS.md rule 11). Note the base version you started from: `package.json#boilerplate.version` (for example `0.14.0`).
3. **Scaffold.** Run `/scaffold` (Claude Code or OpenCode). It asks for the DB engine, the optional modules, the app name, ports, CORS origins and the seed-admin email, then:
   - runs `pnpm modules:apply --db=<engine> --without=base[,<modules>] --dry-run`, shows the summary and asks before the real run;
   - writes `.env` files with generated secrets, runs `pnpm install` (and the api `db:generate` script on Postgres);
   - runs the gates and writes an ADR with the selection and the pinned dependency versions.

   By hand, the same steps are in [README](../README.md#choosing-modules).

4. **Customize only env, branding and deploy config.** App name (JWT issuer and audience included), origins, ports, secrets, logos and copy, hosting. Everything else stays as the base has it, so later base changes apply cleanly.
5. **Record it.** The scaffold ADR is the record. Add one for any later deviation from the base.
6. **Check the docs.** `apply` prunes the docs with the code, so `pnpm docs:check` must pass without a manual rewrite. If it does not, that is a base bug: [report it](#found-a-base-bug-or-improvement-in-a-child).
7. **CI and Renovate.** See [CI and dependency policy in a child](#ci-and-dependency-policy-in-a-child).

Keep `package.json#boilerplate.version`. It says which base release the child is on; bump it each time you finish pulling base changes up to a release.

## What a child keeps or deletes

Every child gets a clean start ([ADR-0021](./adr/0021-clean-start-for-child-projects.md)). `--without=base` deletes what only serves the base:

- `docs/prd.md`, `docs/plan.md`, `docs/milestones/`, `docs/releases/` and this file;
- the base's ADRs, and the citations of them in docs and comments;
- the base's CHANGELOG entries, the module matrix (script and CI jobs) and `scripts/live-check/`;
- every `base` region in the shared docs.

`/scaffold` deletes itself as its last step.

A child keeps the ADR template and index (its scaffold ADR is the first entry), the CHANGELOG header, the `/adr` skill and `package.json#boilerplate.version`. When it needs the history or this guide, it reads them in the [base repository](https://github.com/andres97n/multirepo-final).

## Updating a child from the base

### Read the CHANGELOG

Every base release is a section `## [x.y.z] - date` in [CHANGELOG.md](../CHANGELOG.md). Entries sit under one of four category headings, and each entry names its commit. Read the sections newer than the child's `boilerplate.version`.

| Category heading | What it holds                                                              | Propagate?                                  |
| ---------------- | -------------------------------------------------------------------------- | ------------------------------------------- |
| `Security`       | vulnerability fixes, critical dependency bumps, hardening                  | Almost always                               |
| `Tooling`        | Bun, lint rules, TypeScript, Turbo, CI, scripts, perf checks, docs tooling | Yes, if it doesn't break the child's layout |
| `Architecture`   | structure changes: module system, image layout, ports, flows               | Only if the child needs it                  |
| `Base feature`   | things that exist only to build and test the base itself                   | Never                                       |

Entries from before v0.14.0 that sit under `Added`, `Changed` or `Fixed` predate the categories; judge them by the same table.

Examples from the CHANGELOG:

- **Security — take it.** 0.13.3, `966f83c` _remove unused `libssl3t64` from the runtime images_: clears two OpenSSL CVEs in both Dockerfiles. 0.13.1, `b9fc564` _force cross-spawn 7.1.2_: a pnpm override for a critical advisory.
- **Tooling — take it if it fits.** 0.13.2, `ad3c5f8` _calibrate image budgets on the CI runner_: take the script change; keep the child's own numbers in `perf-budgets.json`. 0.13.1, `c79b355` _lint the root scripts folder_: a one-line `package.json` change.
- **Architecture — only if needed.** 0.12.4, `6ddb7f2` _distroless runtime image_ (ADR-0014): worth it for the smaller attack surface, but breaking: one-off container commands change. 0.13.0, `c0b47c4` _prune module perf routes on apply_: only matters to a child that still runs `modules:apply`.
- **Base feature — skip it.** 0.13.2, `bde35e8` _run the module matrix when `modules.mjs` dependencies change_: a child with one fixed module selection has no matrix. Milestone and plan edits (`docs/milestones/`, `docs/plan.md`) are base-only too.

### Option A: selective merge (default)

Bring single commits across. The child has its own history, so cherry-pick from a remote:

```bash
git remote add base https://github.com/andres97n/multirepo-final.git
git fetch base --tags
git log --oneline v0.13.2..v0.13.3            # what changed between two base releases
git cherry-pick -x 966f83c                    # one commit, recorded with its base sha
```

- A conflict on a file the child pruned (for example `apps/api/src/modules/auth/**` in a child without auth) means the change is not needed there: `git rm` the file and continue.
- Changes inside `@module:<name>` regions apply only if the child kept that module. The child has no marker lines, so expect conflicts there: take the content without the markers.
- Skip the ADR, CHANGELOG and milestone files of the commit: the child does not have them. If the change needs a decision record, write one with the child's own number.
- For a large change, apply only some paths: `git diff v0.13.2 v0.13.3 -- scripts/perf | git apply -3`.
- After the batch: run the gates, set `boilerplate.version` to the release you reached, and add an entry to the child's CHANGELOG.

### Option B: re-scaffold

When the child is far behind, or an Architecture change touches many files:

1. Clone the new base, run `/scaffold` with the child's original selection (its scaffold ADR has it).
2. Copy the child's own code across: its modules, pages, contracts, env and branding.
3. Run the gates, diff against the old child, and record the move in an ADR.

This costs more up front but leaves no drift. Use it rather than cherry-picking dozens of commits.

## Found a base bug or improvement in a child

The fix starts in the base and reaches children from there. It is a base matter when the code exists in the base and the problem does not depend on the child's own code.

### In the child

1. **Stop.** Explain the problem to the user and wait. Don't edit base code on your own.
2. **Open an issue in the base**, always ([ADR-0022](./adr/0022-report-base-bugs-as-issues.md)): [new issue](https://github.com/andres97n/multirepo-final/issues/new). Give the base version (`boilerplate.version`), the module selection, the affected files, how to reproduce it and the proposed fix. The issue is public: leave out the child's name, code, data and URLs, show the user the draft, and open it once they approve.
3. **Temporary patch, only if it blocks work and the user approves.** Keep it minimal, in its own commit, and note it in the child's CHANGELOG with the issue number.

**Security vulnerability.** Don't open an issue. Send the details and reproduction only through the base's [private report](../SECURITY.md#reporting-a-vulnerability), and add an entry to the child's `.security/exceptions.json` so it is reviewed later (see [SECURITY.md](../SECURITY.md#exceptions)); CI fails once it expires. The exception names the affected area and nothing that helps exploit it, in case the repository is public.

### In the base

1. Branch from `develop` for the incident: `fix/<incident>` or `feature/<improvement>`.
2. Make the change with its docs (and an ADR if it is a decision), keep the gates green and add the CHANGELOG entry. Link the issue.
3. Open a PR, merge it into `develop` and make sure `develop` is pushed. Commit and push only when the user asks (AGENTS.md rule 11).

### Back in the child

Once the base releases it, bring it across with [Option A](#option-a-selective-merge-default). Revert the temporary patch first and remove the exception if there is one.

## CI and dependency policy in a child

A child keeps two thin files. All shared policy lives in [`andres97n/platform-config`](https://github.com/andres97n/platform-config) (ADR-0013).

### `.github/workflows/ci.yml`

Keep the base's file; `apply` already removed the matrix jobs. It calls the reusable workflows pinned by commit SHA, with the release as a comment:

```yaml
quality:
  uses: andres97n/platform-config/.github/workflows/quality.yml@<sha> # v1.0.0
```

What the child owns:

- The `commands` list of each job (add or remove gates).
- `image-budgets-mb` (from `perf-budgets.json`, M14).

Keep the scripts the workflows call: `scripts/ci-prepare.mjs`, `scripts/audit-gate.mjs` and `scripts/combos.mjs`.

### `renovate.json`

```json
{
  "$schema": "https://docs.renovatebot.com/renovate-schema.json",
  "extends": ["github>andres97n/platform-config#v1"],
  "packageRules": []
}
```

Put project-only exceptions in `packageRules`, for example holding back a package. Don't copy the preset's rules into the child.

Install the [Renovate GitHub app](https://github.com/apps/renovate) on the child repository. The onboarding PR and the "Dependency Dashboard" issue confirm that the preset resolved.

### Upgrading platform-config

- Renovate's `github-actions` manager proposes a PR that bumps the SHA in `ci.yml`. Merge it once the child's CI passes, which makes every upgrade a reviewed change.
- The preset follows the floating `v1` tag, so policy fixes arrive without a PR.
- A new major (`v2`) means breaking input changes. Read the platform-config `CHANGELOG.md` and update `ci.yml` and `renovate.json` together.

### Repository settings

Enable the **Dependency graph** (Settings → Code security). Without it, the `dependency review` job fails with `Forbidden`.

### Branch protection (recommended)

On `main`, and on `develop` if you use it:

- Require a pull request before merging.
- Require the status check **`ci-ok`** to pass. It requires every job to succeed; only the matrix jobs may be skipped.
- Require branches to be up to date before merging.
- Block force pushes and deletions.

### Security exceptions

Accepted findings go in `.security/exceptions.json` with an expiry date. CI fails once an entry expires. See `SECURITY.md#exceptions`.
