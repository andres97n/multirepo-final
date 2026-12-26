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

1. **Read context.** Load `modules.json`, `AGENTS.md` and `docs/FORKING.md`
   (step 4 deletes that one). Understand which modules are available and which
   are default. `base` is not a choice: a child never keeps it.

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
   - **Hosting:** where will it be hosted? (recorded in the ADR).

3. **Run `apply` (dry-run first):**

   ```bash
   node scripts/modules.mjs apply --db=<engine> --without=base[,<module>...] --dry-run
   ```

   Show the summary to the user. Ask for confirmation before the real run.

4. **Run `apply` for real:**

   ```bash
   node scripts/modules.mjs apply --db=<engine> --without=base[,<module>...]
   ```

   Then run `pnpm modules:check`; it must pass. `apply` prints `FORMAT PENDING`
   because Prettier is not installed yet; step 6 formats the files.

   This is the clean start: it also deletes the base's plan, ADRs, release notes,
   `docs/FORKING.md`, live checks and module matrix, empties the CHANGELOG and
   strips the docs of everything about the base and the pruned modules.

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

   On Postgres, also run `pnpm --filter api db:generate`. It rebuilds the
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
   - the JWT claims, when `auth` is kept: `multirepo-api` → `<app>-api` and
     `multirepo-web` → `<app>-web` in every file, tests and docs included
     (`JWT_ISSUER` / `JWT_AUDIENCE`), so tokens of two children are not
     interchangeable. Find them with
     `git grep --no-index --exclude-standard -nI -e multirepo-api -e multirepo-web`,
     and set the same values in `apps/api/.env` if it lists them;
   - `compose.yaml` top-level `name:` (`app-stack` → `<app>-stack`), so two child
     projects on one machine do not share containers or volumes.

   Leave the base's URL and the `multirepo-final` in rule 12 of `AGENTS.md` as
   they are: they name the base. Then run the api and scripts tests again.

8. **Trim Renovate and set up the repo** (see
   [CI and dependency policy in a child](https://github.com/andres97n/multirepo-final/blob/main/docs/FORKING.md#ci-and-dependency-policy-in-a-child)):
   - `renovate.json` has no comments, so `apply` cannot prune it: delete the
     `packageRules` of the engine that was removed (`mongo`, or `postgres` and
     `@electric-sql/pglite`). Keep the preset `extends`.
   - Remind the user to install the Renovate app, enable the Dependency graph and
     set branch protection (`ci-ok`). These are GitHub settings; the skill cannot set them.

9. **Describe the project.** Replace the first paragraph of "Purpose" in
   `AGENTS.md` and the intro of `README.md` with what this project is. The rest of
   the docs already match the selection. If a doc still mentions the base or a
   pruned module, that is a base bug: follow rule 12 of `AGENTS.md`.

10. **Write an ADR** (using the `adr` skill):
    - File: `docs/adr/0001-scaffold-<app-name>.md`, listed in `docs/adr/README.md`.
    - Record: the module selection, the dependency versions (from `pnpm-lock.yaml`
      or `package.json`), the base version (`package.json#boilerplate.version`), and any decisions made during the interview.
    - **Never** include secret values in the ADR.

11. **Clean up.** Add the first entry to `CHANGELOG.md` (scaffolded from the base
    version), delete `.claude/skills/scaffold/`, then run `pnpm format`,
    `pnpm modules:check` and `pnpm docs:check`; all must pass.

12. **Report** to the user:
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
