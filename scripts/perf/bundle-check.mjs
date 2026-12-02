#!/usr/bin/env node

/**
 * scripts/perf/bundle-check.mjs — First-load client JS per route, gzip, against perf-budgets.json.
 *
 * Reads apps/web/.next/diagnostics/route-bundle-stats.json (written by `next build`), sums the gzip size
 * of each route's first-load chunks (a chunk shared by several chunk paths of the same route counts once)
 * and compares it with routes[<route>].firstLoadJsKb.
 *
 * CLI:
 *   node scripts/perf/bundle-check.mjs [--budgets <file>] [--baseline] [--web-dir <dir>]
 *   --baseline   prints every route in the stats file without budgets and exits 0.
 *   --web-dir    apps/web-shaped folder holding .next/ (default apps/web; used by tests).
 *
 * Node stdlib only.
 */

import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import process from 'node:process';

import { loadBudgets, REPO_ROOT } from './budgets.mjs';

const __filename = fileURLToPath(import.meta.url);
const DEFAULT_WEB_DIR = join(REPO_ROOT, 'apps', 'web');

/**
 * @param {{ statsPath: string, webDir: string, routes: string[] }} options
 * @returns {Array<{ route: string, kb: number, chunks: number }>}
 */
export function measureRoutes({ statsPath, webDir, routes }) {
  const stats = JSON.parse(readFileSync(statsPath, 'utf8'));
  return routes.map((route) => {
    const entry = stats.find((/** @type {{ route: string }} */ e) => e.route === route);
    if (!entry) {
      throw new Error(`bundle-check: route "${route}" not in ${statsPath} (is it built?)`);
    }
    const chunks = new Set(
      entry.firstLoadChunkPaths.map((/** @type {string} */ p) => p.replaceAll('\\', '/')),
    );
    let bytes = 0;
    for (const chunk of chunks) {
      bytes += gzipSync(readFileSync(join(webDir, chunk))).length;
    }
    return { route, kb: Math.round((bytes / 1024) * 10) / 10, chunks: chunks.size };
  });
}

/**
 * @param {Array<{ route: string, kb: number }>} measured
 * @param {{ routes: Record<string, { firstLoadJsKb: number }> }} budgets
 * @returns {Array<{ route: string, actualKb: number, budgetKb: number, deltaKb: number, ok: boolean }>}
 */
export function compareBudgets(measured, budgets) {
  return measured.map(({ route, kb }) => {
    if (!Object.hasOwn(budgets.routes, route)) {
      throw new Error(`bundle-check: route "${route}" has no budget in perf-budgets.json`);
    }
    const budgetKb = budgets.routes[route].firstLoadJsKb;
    return {
      route,
      actualKb: kb,
      budgetKb,
      deltaKb: Math.round((kb - budgetKb) * 10) / 10,
      ok: kb <= budgetKb,
    };
  });
}

/**
 * Renders rows as a plain-text table. Rows without budget columns print "-".
 * @param {Array<{ route: string, actualKb: number, budgetKb?: number, deltaKb?: number, ok?: boolean }>} rows
 * @returns {string}
 */
export function formatTable(rows) {
  const header = ['route', 'actual KB', 'budget KB', 'delta KB', 'status'];
  const body = rows.map((row) => [
    row.route,
    String(row.actualKb),
    row.budgetKb === undefined ? '-' : String(row.budgetKb),
    row.deltaKb === undefined ? '-' : String(row.deltaKb),
    row.ok === undefined ? '-' : row.ok ? 'OK' : 'OVER',
  ]);
  const widths = header.map((h, i) => Math.max(h.length, ...body.map((r) => r[i].length)));
  const line = (/** @type {string[]} */ cells) =>
    cells.map((c, i) => c.padEnd(widths[i])).join(' | ');
  return [line(header), widths.map((w) => '-'.repeat(w)).join('-|-'), ...body.map(line)].join('\n');
}

/**
 * @param {string[]} argv
 * @returns {number} exit code
 */
function cli(argv) {
  const budgetsIndex = argv.indexOf('--budgets');
  const budgetsPath = budgetsIndex === -1 ? undefined : resolve(argv[budgetsIndex + 1] ?? '');
  const webIndex = argv.indexOf('--web-dir');
  const webDir = webIndex === -1 ? DEFAULT_WEB_DIR : resolve(argv[webIndex + 1] ?? '');
  const statsPath = join(webDir, '.next', 'diagnostics', 'route-bundle-stats.json');
  const baseline = argv.includes('--baseline');

  if (!existsSync(statsPath)) {
    throw new Error(
      `bundle-check: ${statsPath} not found; run pnpm turbo run build --filter=web... first`,
    );
  }

  if (baseline) {
    const stats = JSON.parse(readFileSync(statsPath, 'utf8'));
    const routes = stats.map((/** @type {{ route: string }} */ e) => e.route);
    const measured = measureRoutes({ statsPath, webDir, routes });
    process.stdout.write(
      formatTable(measured.map(({ route, kb }) => ({ route, actualKb: kb }))) + '\n',
    );
    return 0;
  }

  const budgets = loadBudgets(budgetsPath);
  const routes = Object.keys(budgets.routes);
  const measured = measureRoutes({ statsPath, webDir, routes });
  const rows = compareBudgets(measured, budgets);
  process.stdout.write(formatTable(rows) + '\n');
  const breaches = rows.filter((row) => !row.ok);
  for (const row of breaches) {
    process.stderr.write(
      `bundle-check: ${row.route} is ${String(row.actualKb)} KB, over its ${String(row.budgetKb)} KB budget by ${String(row.deltaKb)} KB` +
        '\n',
    );
  }
  return breaches.length > 0 ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === __filename) {
  try {
    process.exitCode = cli(process.argv.slice(2));
  } catch (err) {
    process.stderr.write(/** @type {Error} */ (err).message + '\n');
    process.exitCode = 1;
  }
}
