/**
 * Tests for scripts/perf/bundle-check.mjs (AC-M14.2, AC-M14.3, AC-M14.9).
 * Uses the fixture stats in scripts/__fixtures__/perf (a shared chunk listed twice in /a, shared by /a and /b).
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import process from 'node:process';

import { compareBudgets, formatTable, measureRoutes } from './bundle-check.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const FIXTURES = join(here, '..', '__fixtures__', 'perf');
const STATS = join(FIXTURES, 'route-bundle-stats.json');
const WEB = join(FIXTURES, 'web');
const SCRIPT = join(here, 'bundle-check.mjs');
const REPO_SCHEMA = join(here, '..', '..', 'perf-budgets.schema.json');

const kbOf = (/** @type {string[]} */ names) => {
  const bytes = names.reduce(
    (sum, name) => sum + gzipSync(readFileSync(join(WEB, 'chunks', name))).length,
    0,
  );
  return Math.round((bytes / 1024) * 10) / 10;
};

describe('measureRoutes', () => {
  it('counts a shared chunk once and sums the route chunks', () => {
    const [a] = measureRoutes({ statsPath: STATS, webDir: WEB, routes: ['/a'] });
    assert.equal(a.chunks, 2);
    assert.equal(a.kb, kbOf(['shared.js', 'a.js']));
    assert.notEqual(a.kb, kbOf(['shared.js', 'shared.js', 'a.js']));
  });

  it('measures a second route that shares a chunk with the first', () => {
    const [b] = measureRoutes({ statsPath: STATS, webDir: WEB, routes: ['/b'] });
    assert.equal(b.chunks, 2);
    assert.equal(b.kb, kbOf(['shared.js', 'b.js']));
  });

  it('throws for a route missing from the stats file', () => {
    assert.throws(
      () => measureRoutes({ statsPath: STATS, webDir: WEB, routes: ['/nope'] }),
      /bundle-check: route "\/nope" not in .* \(is it built\?\)/,
    );
  });
});

describe('compareBudgets', () => {
  const measured = measureRoutes({ statsPath: STATS, webDir: WEB, routes: ['/a'] });
  const actual = measured[0].kb;

  it('flags a breach with route, actual, budget and delta', () => {
    const [row] = compareBudgets(measured, { routes: { '/a': { firstLoadJsKb: 1 } } });
    assert.deepEqual(row, {
      route: '/a',
      actualKb: actual,
      budgetKb: 1,
      deltaKb: Math.round((actual - 1) * 10) / 10,
      ok: false,
    });
  });

  it('passes when the budget is raised above the actual size', () => {
    const [row] = compareBudgets(measured, { routes: { '/a': { firstLoadJsKb: actual + 5 } } });
    assert.equal(row.ok, true);
  });

  it('renders a table with a status column', () => {
    const table = formatTable(compareBudgets(measured, { routes: { '/a': { firstLoadJsKb: 1 } } }));
    assert.match(table, /route\s+\| actual KB \| budget KB \| delta KB \| status/);
    assert.match(table, /\/a\s+\|.*OVER/);
  });
});

describe('bundle-check CLI', () => {
  /** @param {Record<string, unknown>} budgets */
  function setup(budgets) {
    const root = mkdtempSync(join(tmpdir(), 'bundle-check-'));
    const webDir = join(root, 'web');
    mkdirSync(join(webDir, '.next', 'diagnostics'), { recursive: true });
    cpSync(STATS, join(webDir, '.next', 'diagnostics', 'route-bundle-stats.json'));
    cpSync(join(WEB, 'chunks'), join(webDir, 'chunks'), { recursive: true });
    writeFileSync(join(root, 'perf-budgets.schema.json'), readFileSync(REPO_SCHEMA));
    const budgetsPath = join(root, 'perf-budgets.json');
    writeFileSync(budgetsPath, JSON.stringify(budgets));
    return { root, webDir, budgetsPath };
  }
  const budgetsFor = (/** @type {number} */ aKb) => ({
    routes: { '/a': { firstLoadJsKb: aKb } },
    lighthouse: {
      runs: 3,
      mode: 'warn',
      urls: ['/a'],
      minScores: { performance: 0.9, accessibility: 0.88, 'best-practices': 0.86 },
    },
    images: { api: { maxMb: 340 }, web: { maxMb: 297 } },
  });

  it('exits 1 and names the route on a breach', () => {
    const { root, webDir, budgetsPath } = setup(budgetsFor(1));
    try {
      const run = spawnSync(
        process.execPath,
        [SCRIPT, '--budgets', budgetsPath, '--web-dir', webDir],
        {
          encoding: 'utf8',
        },
      );
      assert.equal(run.status, 1);
      assert.match(run.stderr, /bundle-check: \/a is \d+(\.\d)? KB, over its 1 KB budget by/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('exits 0 when the budget is raised', () => {
    const { root, webDir, budgetsPath } = setup(budgetsFor(10_000));
    try {
      const run = spawnSync(
        process.execPath,
        [SCRIPT, '--budgets', budgetsPath, '--web-dir', webDir],
        {
          encoding: 'utf8',
        },
      );
      assert.equal(run.status, 0, run.stderr);
      assert.match(run.stdout, /\/a\s+\|.*OK/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('--baseline prints every route in the stats file and exits 0', () => {
    const { root, webDir } = setup(budgetsFor(1));
    try {
      const run = spawnSync(process.execPath, [SCRIPT, '--baseline', '--web-dir', webDir], {
        encoding: 'utf8',
      });
      assert.equal(run.status, 0, run.stderr);
      assert.match(run.stdout, /\/a\s+\|/);
      assert.match(run.stdout, /\/b\s+\|/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
