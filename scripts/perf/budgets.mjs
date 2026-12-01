#!/usr/bin/env node

/**
 * scripts/perf/budgets.mjs — Loads, validates and derives the performance budgets.
 *
 * perf-budgets.json is the single source of truth. This module:
 *   - validates it against perf-budgets.schema.json plus two code checks,
 *   - generates lighthouserc.json (desktop) and lighthouserc.mobile.json from it,
 *   - prunes routes removed by `modules:apply`.
 *
 * CLI:
 *   node scripts/perf/budgets.mjs check [--root <dir>]   validate + fail if the lighthouserc files are out of sync
 *   node scripts/perf/budgets.mjs write [--root <dir>]   regenerate the lighthouserc files
 *
 * Node stdlib only.
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';

import { validateSchema } from '../lib/json-schema.mjs';

/**
 * @typedef {{
 *   routes: Record<string, { firstLoadJsKb: number }>,
 *   lighthouse: { runs: number, mode: 'warn'|'error', urls: string[], minScores: Record<string, number> },
 *   images: { api: { maxMb: number }, web: { maxMb: number } }
 * }} PerfBudgets
 */

const __filename = fileURLToPath(import.meta.url);
export const REPO_ROOT = resolve(dirname(__filename), '..', '..');

const LHCI_BASE_URL = 'http://localhost:3000';
const SCORE_CATEGORIES = ['performance', 'accessibility', 'best-practices'];

/**
 * Reads and validates perf-budgets.json. The schema is read from the same folder.
 * @param {string} [path]
 * @returns {PerfBudgets}
 */
export function loadBudgets(path = join(REPO_ROOT, 'perf-budgets.json')) {
  if (!existsSync(path)) {
    throw new Error(`perf-budgets: ${path}: file not found`);
  }
  let budgets;
  try {
    budgets = JSON.parse(readFileSync(path, 'utf8'));
  } catch (err) {
    throw new Error(`perf-budgets: ${path}: invalid JSON (${/** @type {Error} */ (err).message})`, {
      cause: err,
    });
  }
  try {
    validateBudgets(budgets, join(dirname(path), 'perf-budgets.schema.json'));
  } catch (err) {
    const reason = /** @type {Error} */ (err).message.replace(/^perf-budgets: /, '');
    throw new Error(`perf-budgets: ${path}: ${reason}`, { cause: err });
  }
  return /** @type {PerfBudgets} */ (budgets);
}

/**
 * Validates budgets against the schema, then the two checks the schema cannot express.
 * @param {unknown} budgets
 * @param {string} [schemaPath]
 */
export function validateBudgets(budgets, schemaPath = join(REPO_ROOT, 'perf-budgets.schema.json')) {
  if (!existsSync(schemaPath)) {
    throw new Error(`perf-budgets: schema not found at ${schemaPath}`);
  }
  const schema = JSON.parse(readFileSync(schemaPath, 'utf8'));
  try {
    validateSchema(budgets, schema);
  } catch (err) {
    throw new Error(
      `perf-budgets: ${/** @type {Error} */ (err).message.replace(/^schema: /, '')}`,
      {
        cause: err,
      },
    );
  }
  const typed = /** @type {PerfBudgets} */ (budgets);
  for (const route of Object.keys(typed.routes)) {
    if (!route.startsWith('/')) {
      throw new Error(`perf-budgets: routes key "${route}" must start with "/"`);
    }
  }
  for (const url of typed.lighthouse.urls) {
    if (!Object.hasOwn(typed.routes, url)) {
      throw new Error(`perf-budgets: lighthouse.urls entry "${url}" is not a key of routes`);
    }
  }
  return budgets;
}

/**
 * Builds the lighthouserc objects. The desktop level follows lighthouse.mode;
 * mobile is always "warn".
 * @param {PerfBudgets} budgets
 * @returns {{ desktop: object, mobile: object }}
 */
export function buildLhciConfigs(budgets) {
  const { runs, mode, urls, minScores } = budgets.lighthouse;
  const url = urls.map((route) => `${LHCI_BASE_URL}${route}`);
  const assertionsFor = (/** @type {string} */ level) =>
    Object.fromEntries(
      SCORE_CATEGORIES.map((category) => [
        `categories:${category}`,
        [level, { minScore: minScores[category], aggregationMethod: 'median-run' }],
      ]),
    );
  const collect = {
    numberOfRuns: runs,
    startServerCommand: 'pnpm --filter web start',
    startServerReadyPattern: 'Ready',
    startServerReadyTimeout: 90000,
  };
  const desktop = {
    ci: {
      collect: { ...collect, url, settings: { preset: 'desktop' } },
      assert: { assertions: assertionsFor(mode) },
      upload: { target: 'filesystem', outputDir: '.lhci-reports/desktop' },
    },
  };
  const mobile = {
    ci: {
      collect: { ...collect, url: [`${LHCI_BASE_URL}/`], settings: {} },
      assert: { assertions: assertionsFor('warn') },
      upload: { target: 'filesystem', outputDir: '.lhci-reports/mobile' },
    },
  };
  return { desktop, mobile };
}

/**
 * Returns a copy of budgets without the given routes (and their lighthouse.urls entries).
 * @param {PerfBudgets} budgets
 * @param {string[]} routes
 * @returns {PerfBudgets}
 */
export function pruneRoutes(budgets, routes) {
  const next = globalThis.structuredClone(budgets);
  next.routes = Object.fromEntries(
    Object.entries(next.routes).filter(([r]) => !routes.includes(r)),
  );
  next.lighthouse.urls = next.lighthouse.urls.filter((url) => !routes.includes(url));
  return next;
}

/** @returns {Array<[string, object]>} */
function lhciFiles(budgets) {
  const { desktop, mobile } = buildLhciConfigs(budgets);
  return [
    ['lighthouserc.json', desktop],
    ['lighthouserc.mobile.json', mobile],
  ];
}

/**
 * Writes lighthouserc.json and lighthouserc.mobile.json under root.
 * @param {string} root
 * @param {PerfBudgets} budgets
 * @returns {string[]} names of the files whose content changed
 */
export function writeLhciConfigs(root, budgets) {
  const changed = [];
  for (const [name, config] of lhciFiles(budgets)) {
    const path = join(root, name);
    const next = JSON.stringify(config, null, 2) + '\n';
    const current = existsSync(path) ? readFileSync(path, 'utf8') : null;
    writeFileSync(path, next);
    if (current !== next) changed.push(name);
  }
  return changed;
}

/**
 * Returns the names of lighthouserc files that are missing or differ from buildLhciConfigs.
 * @param {string} root
 * @param {PerfBudgets} budgets
 * @returns {string[]}
 */
export function findOutOfSyncLhciConfigs(root, budgets) {
  return lhciFiles(budgets)
    .filter(([name, config]) => {
      const path = join(root, name);
      return (
        !existsSync(path) || readFileSync(path, 'utf8') !== JSON.stringify(config, null, 2) + '\n'
      );
    })
    .map(([name]) => name);
}

/**
 * @param {string[]} argv
 * @returns {number} exit code
 */
function cli(argv) {
  const [command, ...rest] = argv;
  const rootIndex = rest.indexOf('--root');
  const root = rootIndex === -1 ? REPO_ROOT : resolve(rest[rootIndex + 1] ?? '');
  const budgetsPath = join(root, 'perf-budgets.json');

  if (command === 'check') {
    const budgets = loadBudgets(budgetsPath);
    const stale = findOutOfSyncLhciConfigs(root, budgets);
    if (stale.length > 0) {
      process.stderr.write(
        `perf:check: ${stale.join(', ')} out of sync with perf-budgets.json; run pnpm perf:config write` +
          '\n',
      );
      return 1;
    }
    process.stdout.write('perf:check: perf-budgets.json valid; lighthouserc files in sync\n');
    return 0;
  }
  if (command === 'write') {
    const budgets = loadBudgets(budgetsPath);
    const changed = writeLhciConfigs(root, budgets);
    process.stdout
      .write(`perf:config: wrote lighthouserc files; changed: ${changed.join(', ') || 'none'}
`);
    return 0;
  }
  process.stderr.write('usage: node scripts/perf/budgets.mjs <check|write> [--root <dir>]\n');
  return 2;
}

if (process.argv[1] && resolve(process.argv[1]) === __filename) {
  try {
    process.exitCode = cli(process.argv.slice(2));
  } catch (err) {
    process.stderr.write(/** @type {Error} */ (err).message + '\n');
    process.exitCode = 1;
  }
}
