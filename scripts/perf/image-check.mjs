#!/usr/bin/env node

/**
 * scripts/perf/image-check.mjs — Docker image size against images.<key>.maxMb in perf-budgets.json.
 *
 * CLI: node scripts/perf/image-check.mjs [--images api=smoke-api,web=smoke-web]
 * Sizes come from `docker image inspect` on the classic store (blocking). On the
 * containerd image store (Docker Desktop) they come from the `docker history` sum
 * (unpacked layers) and an over-budget row is advisory (exit 0) only outside CI (when
 * `CI` is unset); in CI it stays blocking. MB = bytes / 1e6.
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

/**
 * @param {string} driverStatusJson output of `docker info -f '{{json .DriverStatus}}'`
 * @returns {boolean} true on the containerd image store
 */
export function isContainerdStore(driverStatusJson) {
  return driverStatusJson.includes('io.containerd.snapshotter');
}

/**
 * @param {string} historyOut output of `docker history --human=false --format '{{.Size}}' <image>`
 * @returns {number} sum of the byte sizes, ignoring blank lines
 */
export function sumHistoryBytes(historyOut) {
  return historyOut
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .reduce((sum, line) => {
      if (!/^\d+$/.test(line)) {
        throw new Error(`image-check: unexpected docker history size "${line}"`);
      }
      return sum + Number.parseInt(line, 10);
    }, 0);
}

/**
 * @param {boolean} containerd
 * @param {Record<string, string | undefined>} env
 * @returns {boolean} true when over-budget rows only warn (local containerd store, not CI)
 */
export function isAdvisory(containerd, env) {
  return containerd && !env.CI;
}

/** @param {string} name */
function dockerSize(name) {
  const out = execFileSync('docker', ['image', 'inspect', '-f', '{{.Size}}', name], {
    encoding: 'utf8',
  });
  return Number.parseInt(out.trim(), 10);
}

/** @returns {boolean} */
function dockerStore() {
  const out = execFileSync('docker', ['info', '-f', '{{json .DriverStatus}}'], {
    encoding: 'utf8',
  });
  return isContainerdStore(out);
}

/** @param {string} name */
function dockerHistorySize(name) {
  const out = execFileSync('docker', ['history', '--human=false', '--format', '{{.Size}}', name], {
    encoding: 'utf8',
  });
  return sumHistoryBytes(out);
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
  const containerd = dockerStore();
  const advisory = isAdvisory(containerd, process.env);
  const sizeOf = containerd ? dockerHistorySize : dockerSize;
  const rows = checkImages(budgets, images, sizeOf);
  if (advisory) {
    process.stderr.write(
      'image-check: containerd image store detected; sizes are unpacked layers and not comparable to the CI-derived budgets, so OVER is advisory here (CI is the gate). See docs/perf/baseline.md.\n',
    );
  } else if (containerd) {
    process.stderr.write(
      'image-check: containerd image store detected in CI; sizes are unpacked layers and may not match the CI-derived budgets. Re-derive the budgets (docs/perf/baseline.md) if this fails.\n',
    );
  }
  const overStatus = advisory ? 'OVER (advisory)' : 'OVER';
  process.stdout.write('| key | image | MB | max MB | status |\n');
  process.stdout.write('| --- | --- | ---: | ---: | --- |\n');
  for (const row of rows) {
    process.stdout.write(
      `| ${row.key} | ${row.image} | ${String(row.mb)} | ${String(row.maxMb)} | ${row.ok ? 'OK' : overStatus} |` +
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
  if (advisory) return 0;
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
