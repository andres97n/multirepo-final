#!/usr/bin/env node

/**
 * scripts/perf/image-check.mjs — Docker image size against images.<key>.maxMb in perf-budgets.json.
 *
 * CLI: node scripts/perf/image-check.mjs [--images api=smoke-api,web=smoke-web]
 * Sizes come from `docker image inspect`. MB = bytes / 1e6.
 *
 * Node stdlib only.
 */

import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';

import { loadBudgets } from './budgets.mjs';

const __filename = fileURLToPath(import.meta.url);
const DEFAULT_IMAGES = 'api=smoke-api,web=smoke-web';

/**
 * @param {{ images: Record<string, { maxMb: number }> }} budgets
 * @param {Record<string, string>} images key → image name
 * @param {(name: string) => number} sizeOf image name → bytes
 * @returns {Array<{ key: string, image: string, mb: number, maxMb: number, ok: boolean }>}
 */
export function checkImages(budgets, images, sizeOf) {
  return Object.entries(images).map(([key, image]) => {
    if (!Object.hasOwn(budgets.images, key)) {
      throw new Error(`image-check: no images.${key} budget in perf-budgets.json`);
    }
    const budget = budgets.images[key];
    const mb = Math.round((sizeOf(image) / 1e6) * 10) / 10;
    return { key, image, mb, maxMb: budget.maxMb, ok: mb <= budget.maxMb };
  });
}

/** @param {string} name */
function dockerSize(name) {
  const out = execFileSync('docker', ['image', 'inspect', '-f', '{{.Size}}', name], {
    encoding: 'utf8',
  });
  return Number.parseInt(out.trim(), 10);
}

/**
 * @param {string[]} argv
 * @returns {number} exit code
 */
function cli(argv) {
  const index = argv.indexOf('--images');
  const spec = index === -1 ? DEFAULT_IMAGES : (argv[index + 1] ?? '');
  const images = Object.fromEntries(
    spec.split(',').map((pair) => {
      const [key, ...rest] = pair.split('=');
      return [key, rest.join('=')];
    }),
  );
  const budgets = loadBudgets();
  const rows = checkImages(budgets, images, dockerSize);
  process.stdout.write('| key | image | MB | max MB | status |\n');
  process.stdout.write('| --- | --- | ---: | ---: | --- |\n');
  for (const row of rows) {
    process.stdout.write(
      `| ${row.key} | ${row.image} | ${String(row.mb)} | ${String(row.maxMb)} | ${row.ok ? 'OK' : 'OVER'} |` +
        '\n',
    );
  }
  const breaches = rows.filter((row) => !row.ok);
  for (const row of breaches) {
    process.stderr.write(
      `image-check: ${row.image} is ${String(row.mb)} MB, over its ${String(row.maxMb)} MB budget` +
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
