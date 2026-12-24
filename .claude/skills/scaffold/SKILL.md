---
name: scaffold
description: >
  Scaffold a new project from the boilerplate. Interviews the user for the DB
  engine, optional modules, app name, origins, ports and secrets, then runs the
  module pruning script, generates .env files, installs deps and runs the gates.
  Writes an ADR recording the selection and pinned dependency versions.
---

# Scaffold skill

Use this skill when the user asks to scaffold a new project from the boilerplate,
or to customize the module selection (DB engine, optional modules).

## Workflow

0. **Check the working copy.** It must be a fresh clone of the base, not a fork
   (see [FORKING.md](../../../docs/FORKING.md#new-project)). Confirm the user
   wants `.git` deleted; then delete it and run `git init`. Do not commit
   anything here; commit only when the user asks.

1. **Read context.** Load `modules.json` and `AGENTS.md`. Understand which
   modules are available and which are default.

2. **Interview the user** (ask all questions before acting):
   - **DB engine:** `mongo` (default) or `postgres`?
   - **Optional modules:** for each optional module (e.g. `auth`), keep or remove?
   - **App name:** used for the root `package.json` `name`, the `README.md` title,
     the web page title and about page (step 7), the compose project `name:` and the ADR.
   - **Ports:** API port (default 3001), web port (default 3000).
   - **CORS origin(s):** comma-separated list (default `http://localhost:3000`).
     `CORS_ORIGIN` always applies; `APP_ORIGIN` exists only with `auth`.
   - **Secrets** (skip if `auth` was removed): confirm that `JWT_ACCESS_SECRET`
     and `SESSION_SECRET` are generated for them (step 5).
   - **Seed admin** (skip if `auth` was removed): the admin email. The password is
     never asked in chat; the api `seed:admin` script prompts for it later.
   - **CI and hosting:** does the child need the module matrix jobs, and where
     will it be hosted? (step 8).

3. **Run `apply` (dry-run first):**

   ```bash
   node scripts/modules.mjs apply --db=<engine> [--without=<module,...>] --dry-run
   ```

   Show the summary to the user. Ask for confirmation before the real run.

4. **Run `apply` for real:**

   ```bash
   node scripts/modules.mjs apply --db=<engine> [--without=<module,...>]
   ```

   Then run `pnpm modules:check`; it must pass. `apply` prints `FORMAT PENDING`
   because Prettier is not installed yet; step 6 formats the files.

5. **Generate `.env` files** (`apps/api/.env`, `apps/web/.env.local`):
   - First verify both are ignored: `git check-ignore apps/api/.env apps/web/.env.local`
     must print both paths. Stop if it does not.
   - Copy each `.env.example`, set ports, `CORS_ORIGIN` / `APP_ORIGIN`,
     `SEED_ADMIN_EMAIL` (skip if `auth` was removed; `APP_ORIGIN` exists only with
     `auth`, so set `CORS_ORIGIN` alone without it), and uncomment the `*_SECRET`
     lines. Replace the example `SESSION_SECRET` in `apps/web/.env.local`: a
     production build rejects values containing `example`.
   - Fill secrets **without printing them** (48 random bytes, base64url), e.g.:
     ```bash
     node -e "const fs=require('fs'),c=require('crypto');for(const[f,k]of[['apps/api/.env','JWT_ACCESS_SECRET'],['apps/web/.env.local','SESSION_SECRET']]){const s=fs.readFileSync(f,'utf8');fs.writeFileSync(f,s.replace(new RegExp('^#?\\\\s*'+k+'=.*$','m'),k+'='+c.randomBytes(48).toString('base64url')))}"
     ```
     Both secrets belong to `auth`: run it only when `auth` is kept.
     Never `cat`/`echo` the `.env` files, and never copy secret values into chat,
     docs, `.env.example` or the ADR.

6. **Install and gate:**

   ```bash
   pnpm install          # updates the lockfile for the pruned deps
   pnpm format           # formats the files apply rewrote (FORMAT PENDING)
   pnpm lint && pnpm typecheck && pnpm test && pnpm build
   pnpm test:e2e:web     # Playwright on the production build (Docker for Postgres)
   ```

   On Postgres, also run the api workspace's `db:generate` script (filtered
   `pnpm`, see [README](../../../README.md#choosing-modules)). It rebuilds the
   migration journal for the selection and writes an unformatted
   `migrations/meta/_journal.json`, so run `pnpm format` again after it, before
   the gates.

   All must pass with 0 warnings and no type errors. Fix failures before going on.

7. **Set the app name.** Replace `multirepo-final` with the app name in:
   - root `package.json` `name`;
   - `README.md` title and description;
   - the web page title: `metadata.title` in `apps/web/src/app/layout.tsx`
     (`default` and `template`), and the about page copy in
     `apps/web/src/app/(public)/about/page.tsx`;
   - the `title` in `.gitleaks.toml`;
   - `compose.yaml` top-level `name:` (`app-stack` → `<app>-stack`), so two child
     projects on one machine do not share containers or volumes.

8. **Trim CI, Renovate and repo settings** (see
   [CI and dependency policy in a child](../../../docs/FORKING.md#ci-and-dependency-policy-in-a-child)):
   - In `.github/workflows/ci.yml`, delete the `matrix-*` and `changes` jobs if the
     child has one fixed selection; otherwise keep only the combos that still exist.
     Keep the scripts the workflows call. Rewrite the header comment: it says every
     run uses the default selection (mongo + auth); state the child's selection instead.
   - `renovate.json`: keep the preset `extends`; put project exceptions in `packageRules`.
   - Remind the user to install the Renovate app, enable the Dependency graph and
     set branch protection (`ci-ok`). These are GitHub settings; the skill cannot set them.

9. **Update docs:**
   - `AGENTS.md`: adjust the "Modules" section to reflect the selected modules.
     Rewrite the "Purpose" and "Workflow" sections for the child: they describe the base.
     Keep rule 12 ("Base first") as written, `multirepo-final` included.
   - Delete the base's own material, as [FORKING.md](../../../docs/FORKING.md#what-a-child-keeps-or-deletes)
     lists: `docs/prd.md`, `docs/plan.md`, `docs/milestones/` and `scripts/live-check/`
     (the `modules:matrix` script and its CI jobs too, step 8). Then remove every link
     to them from `AGENTS.md`, `README.md` and `docs/` so `pnpm docs:check` passes.
     ADRs and `CHANGELOG.md` stay as written.
   - Remove references to pruned modules in `apps/*/AGENTS.md` (including their
     rows in the `## Environment` tables), `README.md` and `docs/`. Use these
     checks and delete or reword each hit. After step 0's `git init` the index is
     empty, so plain `git grep` finds nothing: scan the work tree with
     `--no-index --exclude-standard`:
     - postgres pick: `git grep --no-index --exclude-standard -nIi -e mongo -e mongoose -- '*.md'`
     - auth removed: `git grep --no-index --exclude-standard -nIi -e auth -e session -e seed -- '*.md'`
     - both: `git grep --no-index --exclude-standard -nIi -e 'db:' -e 'dev:db' -- '*.md'` (check the scripts still exist)
   - Leave history as written: `docs/adr/` and `CHANGELOG.md`.
   - Finish with `pnpm docs:check`, which must pass. It flags links, anchors and
     env rows that no longer match.

10. **Write an ADR** (using the `adr` skill):
    - File: `docs/adr/NNNN-scaffold-<app-name>.md`
    - Record: the module selection, the dependency versions (from `pnpm-lock.yaml`
      or `package.json`), the base ADRs that no longer apply (for example ADR-0006
      when `auth` is removed), and any decisions made during the interview.
    - **Never** include secret values in the ADR.

11. **Report** to the user:
    - Selected modules
    - Ports and origins
    - Gate results (pass/fail)
    - ADR number
    - Manual GitHub steps still open (Renovate app, Dependency graph, branch protection)

## Rules

- Secrets are ≥ 32 random bytes, written **only** to gitignored `.env` files,
  never echoed in chat, docs, or ADRs.
- The pruning script (`scripts/modules.mjs`) holds all mechanics; the skill only
  interviews and calls it.
- Never commit or push without the user's explicit request.
- Never hand-edit marker regions to prune; if `apply` gets something wrong, fix
  `modules.json` / the markers in the base repo instead.
