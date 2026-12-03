/**
 * Tests for scripts/docs-check.mjs on a copy of scripts/__fixtures__/docs.
 * package.json files are committed as package.fixture.json (see modules.test.mjs).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, cpSync, mkdtempSync, readdirSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkDocs, slug } from './docs-check.mjs';

const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), '__fixtures__', 'docs');

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'docs-check-'));
  cpSync(FIXTURE, dir, { recursive: true });
  const list = () =>
    readdirSync(dir, { recursive: true }).map((f) => String(f).replaceAll('\\', '/'));
  for (const f of list().filter((f) => f.endsWith('package.fixture.json'))) {
    renameSync(join(dir, f), join(dir, f.replace('package.fixture.json', 'package.json')));
  }
  const all = list();
  const tracked = new Set(all);
  for (const f of all)
    for (let d = posix.dirname(f); d !== '.'; d = posix.dirname(d)) tracked.add(d);
  const run = () =>
    checkDocs(
      dir,
      all.filter((f) => f.endsWith('.md')),
      tracked,
    );
  return { dir, run };
}

describe('docs-check', () => {
  it('passes on a consistent tree', () => {
    assert.deepEqual(fixture().run(), []);
  });

  it('reports broken links, anchors, scripts, env drift and unlisted ADRs', () => {
    const { dir, run } = fixture();
    appendFileSync(
      join(dir, 'README.md'),
      '\n[x](nope.md) [y](apps/api/AGENTS.md#nope)\n\n`pnpm nope` `pnpm --filter api nope` `pnpm --filter ghost test`\n',
    );
    appendFileSync(join(dir, 'apps/api/.env.example'), 'UNDOCUMENTED=1\n');
    appendFileSync(join(dir, 'apps/api/AGENTS.md'), '| `NOT_IN_SCHEMA` | x |\n');
    appendFileSync(join(dir, 'docs/adr/0002-second.md'), '# ADR-0002\n');
    const problems = run().join('\n');
    for (const expected of [
      'broken link: nope.md',
      'missing anchor: apps/api/AGENTS.md#nope',
      'unknown script: pnpm nope',
      'unknown script: pnpm --filter api nope',
      'unknown workspace: --filter ghost',
      'UNDOCUMENTED is not in the env table',
      'NOT_IN_SCHEMA is documented but no env schema reads it',
      'does not list 0002-second.md',
    ]) {
      assert.ok(problems.includes(expected), `missing "${expected}" in:\n${problems}`);
    }
  });

  it('skips unknown pnpm scripts in ADRs but not in normal docs', () => {
    const { dir, run } = fixture();
    appendFileSync(join(dir, 'docs/adr/0001-first.md'), '\n`pnpm nope`\n');
    appendFileSync(join(dir, 'README.md'), '\n`pnpm nope`\n');
    const problems = run().join('\n');
    assert.ok(!problems.includes('0001-first.md'), problems);
    assert.ok(problems.includes('README.md') && problems.includes('unknown script: pnpm nope'));
  });

  it('slugs headings like GitHub', () => {
    assert.equal(
      slug('Adding an optional module (checklist; `auth` is the reference)'),
      'adding-an-optional-module-checklist-auth-is-the-reference',
    );
    assert.equal(slug('M15 — AI and human docs'), 'm15--ai-and-human-docs');
  });
});
