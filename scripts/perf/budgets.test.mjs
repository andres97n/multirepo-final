/**
 * Tests for scripts/perf/budgets.mjs (AC-M14.6, AC-M14.7, AC-M14.8).
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';

import {
  buildLhciConfigs,
  loadBudgets,
  pruneRoutes,
  REPO_ROOT,
  validateBudgets,
  writeLhciConfigs,
} from './budgets.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(here, 'budgets.mjs');
const REPO_BUDGETS = join(REPO_ROOT, 'perf-budgets.json');
const REPO_SCHEMA = join(REPO_ROOT, 'perf-budgets.schema.json');

/**
 * Fixed values, not the committed file: a project tunes perf-budgets.json without touching tests.
 * @returns {Record<string, unknown>}
 */
function validBudgets() {
  return {
    routes: {
      '/': { firstLoadJsKb: 150 },
      '/about': { firstLoadJsKb: 150 },
      '/login': { firstLoadJsKb: 192 },
      '/dashboard': { firstLoadJsKb: 157 },
    },
    lighthouse: {
      runs: 3,
      mode: 'warn',
      urls: ['/', '/about', '/login'],
      minScores: { performance: 0.9, accessibility: 0.88, 'best-practices': 0.86 },
    },
    images: { api: { maxMb: 300 }, web: { maxMb: 300 } },
  };
}

describe('validateBudgets', () => {
  it('accepts the committed perf-budgets.json', () => {
    assert.doesNotThrow(() => loadBudgets(REPO_BUDGETS));
  });

  it('loadBudgets validates against the repo schema even without one next to the file', () => {
    const root = mkdtempSync(join(tmpdir(), 'perf-budgets-noschema-'));
    try {
      const path = join(root, 'perf-budgets.json');
      writeFileSync(path, JSON.stringify(validBudgets()));
      assert.equal(loadBudgets(path).routes['/login'].firstLoadJsKb, 192);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  /** @type {Array<[string, (b: Record<string, unknown>) => void, RegExp]>} */
  const cases = [
    ['missing images', (b) => delete b.images, /missing required property "images"/],
    ['missing lighthouse', (b) => delete b.lighthouse, /missing required property "lighthouse"/],
    ['empty routes', (b) => (b.routes = {}), /must have >= 1 properties/],
    ['firstLoadJsKb 0', (b) => (b.routes['/'].firstLoadJsKb = 0), /must be > 0/],
    [
      'firstLoadJsKb null',
      (b) => (b.routes['/'].firstLoadJsKb = null),
      /expected type number, got null/,
    ],
    ['maxMb negative', (b) => (b.images.api.maxMb = -1), /must be > 0/],
    ['performance score 0', (b) => (b.lighthouse.minScores.performance = 0), /must be > 0/],
    [
      'performance score above 1',
      (b) => (b.lighthouse.minScores.performance = 1.5),
      /must be <= 1/,
    ],
    ['unknown top-level key', (b) => (b.disabled = true), /unexpected property "disabled"/],
    ['mode off', (b) => (b.lighthouse.mode = 'off'), /must be one of warn, error/],
    ['runs 0', (b) => (b.lighthouse.runs = 0), /must be >= 1/],
    [
      'lighthouse url not in routes',
      (b) => b.lighthouse.urls.push('/nope'),
      /"\/nope" is not a key of routes/,
    ],
    [
      'route key without a leading slash',
      (b) => {
        b.routes.about = { firstLoadJsKb: 150 };
      },
      /routes key "about" must start with "\/"/,
    ],
  ];
  for (const [name, mutate, message] of cases) {
    it(`rejects ${name}`, () => {
      const budgets = validBudgets();
      mutate(budgets);
      assert.throws(() => validateBudgets(budgets, REPO_SCHEMA), message);
    });
  }
});

describe('buildLhciConfigs', () => {
  it('desktop follows lighthouse.mode, mobile is always warn', () => {
    const warn = buildLhciConfigs(validBudgets());
    assert.equal(warn.desktop.ci.assert.assertions['categories:performance'][0], 'warn');
    assert.equal(warn.mobile.ci.assert.assertions['categories:performance'][0], 'warn');

    const errorBudgets = validBudgets();
    errorBudgets.lighthouse.mode = 'error';
    const error = buildLhciConfigs(errorBudgets);
    assert.equal(error.desktop.ci.assert.assertions['categories:performance'][0], 'error');
    assert.equal(error.desktop.ci.assert.assertions['categories:accessibility'][0], 'error');
    assert.equal(error.mobile.ci.assert.assertions['categories:performance'][0], 'warn');
  });

  it('builds urls from lighthouse.urls and numberOfRuns from runs', () => {
    const { desktop, mobile } = buildLhciConfigs(validBudgets());
    assert.deepEqual(desktop.ci.collect.url, [
      'http://localhost:3000/',
      'http://localhost:3000/about',
      'http://localhost:3000/login',
    ]);
    assert.equal(desktop.ci.collect.numberOfRuns, 3);
    assert.deepEqual(desktop.ci.collect.settings, { preset: 'desktop' });
    assert.deepEqual(mobile.ci.collect.url, ['http://localhost:3000/']);
    assert.deepEqual(mobile.ci.collect.settings, {});
    assert.equal(desktop.ci.assert.assertions['categories:performance'][1].minScore, 0.9);
  });
});

describe('writeLhciConfigs', () => {
  it('writes only when content differs', () => {
    const root = mkdtempSync(join(tmpdir(), 'lhci-write-'));
    try {
      const budgets = validBudgets();
      assert.deepEqual(writeLhciConfigs(root, budgets), [
        'lighthouserc.json',
        'lighthouserc.mobile.json',
      ]);
      const mtime = statSync(join(root, 'lighthouserc.json')).mtimeMs;
      assert.deepEqual(writeLhciConfigs(root, budgets), []);
      assert.equal(statSync(join(root, 'lighthouserc.json')).mtimeMs, mtime);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('pruneRoutes', () => {
  it('removes the routes and their lighthouse urls without touching the input', () => {
    const budgets = validBudgets();
    const pruned = pruneRoutes(budgets, ['/login', '/dashboard']);
    assert.deepEqual(Object.keys(pruned.routes), ['/', '/about']);
    assert.deepEqual(pruned.lighthouse.urls, ['/', '/about']);
    assert.ok(budgets.routes['/login'], 'input is not mutated');
  });
});

describe('perf-budgets CLI', () => {
  /** @param {Record<string, unknown>} budgets */
  function tempRoot(budgets) {
    const root = mkdtempSync(join(tmpdir(), 'perf-budgets-'));
    writeFileSync(join(root, 'perf-budgets.json'), JSON.stringify(budgets));
    return root;
  }
  const run = (/** @type {string[]} */ args) =>
    spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });

  it('check fails when a lighthouserc file is out of sync, and write fixes it', () => {
    const root = tempRoot(validBudgets());
    try {
      assert.notEqual(run(['check', '--root', root]).status, 0, 'missing files are out of sync');
      assert.equal(run(['write', '--root', root]).status, 0);
      assert.equal(run(['check', '--root', root]).status, 0);

      const file = join(root, 'lighthouserc.json');
      writeFileSync(file, readFileSync(file, 'utf8').replace('"minScore": 0.9', '"minScore": 0.5'));
      const stale = run(['check', '--root', root]);
      assert.equal(stale.status, 1);
      assert.match(stale.stderr, /lighthouserc\.json out of sync.*pnpm perf:config write/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('check rejects an invalid budgets file with the path in the message', () => {
    const budgets = validBudgets();
    budgets.routes = {};
    const root = tempRoot(budgets);
    try {
      const result = run(['check', '--root', root]);
      assert.equal(result.status, 1);
      assert.match(result.stderr, /perf-budgets: .*perf-budgets\.json: .*>= 1 properties/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
