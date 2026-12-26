/**
 * Clean-start check (issue #66): a child project made by `modules.mjs apply --without=base`
 * must come out clean. For each of the four selections (db mongo|postgres, with or without
 * auth) it copies the tracked files to a temp dir, applies the selection and asserts that the
 * Markdown docs pass `checkDocs`, the manifest passes `modules.mjs check`, docs/adr keeps only
 * the template and its index, no Markdown line names the pruned engine or base-only material,
 * and no base ADR is cited in a non-Markdown file. Failures show file:line and the text.
 *
 * Apply deletes this file with the `base` module (it is listed in its paths), and the test
 * removes .claude/skills/scaffold in the copy because the skill's last step does that.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';

import { checkDocs } from './docs-check.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = join(ROOT, 'scripts', 'modules.mjs');
const SELECTIONS = [
  { db: 'mongo', without: 'base' },
  { db: 'mongo', without: 'base,auth' },
  { db: 'postgres', without: 'base' },
  { db: 'postgres', without: 'base,auth' },
];
/** Names of the pruned engine must not survive in the child's Markdown. */
const PRUNED_ENGINE = { mongo: /postgres|drizzle|pglite/i, postgres: /mongo/i };
/** Base-only material and the citations of base ADRs. */
const BASE_ONLY = /modules:matrix|@(end-)?module:|\/scaffold|live-check|ADR-\d{4}/;

/** Runs the modules script in `root`. Returns the exit status and stderr. */
function runModules(root, args) {
  try {
    execFileSync('node', [SCRIPT, ...args], {
      cwd: root,
      env: { ...process.env, MODULES_ROOT: root },
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    return { code: 0, stderr: '' };
  } catch (err) {
    return { code: err.status ?? 1, stderr: String(err.stderr ?? '') };
  }
}

/** Copies the tracked and new files into a temp dir and applies the selection there. */
function scaffoldChild({ db, without }) {
  const root = mkdtempSync(join(tmpdir(), 'scaffold-docs-'));
  try {
    const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
      cwd: ROOT,
      encoding: 'utf8',
    })
      .split('\n')
      .filter((f) => f && existsSync(join(ROOT, f)));
    for (const f of files) {
      mkdirSync(dirname(join(root, f)), { recursive: true });
      cpSync(join(ROOT, f), join(root, f));
    }
    const { code, stderr } = runModules(root, ['apply', `--db=${db}`, `--without=${without}`]);
    assert.equal(code, 0, `modules.mjs apply failed:\n${stderr}`);
    rmSync(join(root, '.claude', 'skills', 'scaffold'), { recursive: true, force: true });
    return { root, files: files.filter((f) => existsSync(join(root, f))) };
  } catch (err) {
    rmSync(root, { recursive: true, force: true });
    throw err;
  }
}

/** `file:line: text` for every line of the given files that matches `pattern`. */
function matchingLines(root, files, pattern) {
  const found = [];
  for (const f of files) {
    readFileSync(join(root, f), 'utf8')
      .split(/\r?\n/)
      .forEach((line, i) => {
        if (pattern.test(line)) found.push(`${f}:${String(i + 1)}: ${line.trim()}`);
      });
  }
  return found;
}

for (const selection of SELECTIONS) {
  const label = `db=${selection.db} without=${selection.without}`;
  describe(`clean start: ${label}`, () => {
    it('checkDocs, modules:check and the ADR folder hold', () => {
      const { root, files } = scaffoldChild(selection);
      try {
        const tracked = new Set(files);
        for (const f of files) {
          for (let d = posix.dirname(f); d !== '.'; d = posix.dirname(d)) tracked.add(d);
        }
        const mdFiles = files.filter(
          (f) => f.endsWith('.md') && !f.startsWith('scripts/__fixtures__/'),
        );
        assert.deepEqual(checkDocs(root, mdFiles, tracked), [], 'docs:check problems');

        const check = runModules(root, ['check']);
        assert.equal(check.code, 0, `modules:check failed:\n${check.stderr}`);

        assert.deepEqual(
          readdirSync(join(root, 'docs', 'adr')).sort(),
          ['0000-template.md', 'README.md'],
          'docs/adr should hold only the template and its index',
        );
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    });

    it('no Markdown line names the pruned engine or base-only material', () => {
      const { root, files } = scaffoldChild(selection);
      try {
        const mdFiles = files.filter(
          (f) => f.endsWith('.md') && !f.startsWith('scripts/__fixtures__/'),
        );
        const problems = [
          ...matchingLines(root, mdFiles, PRUNED_ENGINE[selection.db]).map(
            (p) => `pruned engine: ${p}`,
          ),
          ...matchingLines(root, mdFiles, BASE_ONLY).map((p) => `base-only: ${p}`),
        ];
        assert.deepEqual(problems, [], 'Markdown still mentions pruned material');
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    });

    it('no base ADR is cited in non-Markdown text outside scripts/', () => {
      const { root, files } = scaffoldChild(selection);
      try {
        const textFiles = files.filter((f) => {
          if (f.endsWith('.md') || f.startsWith('scripts/')) return false;
          return !readFileSync(join(root, f)).includes(0); // skip binary files
        });
        const problems = matchingLines(root, textFiles, /ADR-\d{4}/);
        assert.deepEqual(problems, [], 'non-Markdown files still cite a base ADR');
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    });
  });
}
