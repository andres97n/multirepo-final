#!/usr/bin/env node

/**
 * scripts/perf/api-latency.mjs — Optional, not in CI. Load-tests an already-running api.
 *
 * Usage: pnpm perf:api [--url http://localhost:3001] [--duration 10] [--connections 10]
 * Endpoints: GET /api/v1/health/live, and POST /api/v1/auth/login when PERF_LOGIN_EMAIL and
 * PERF_LOGIN_PASSWORD are set (otherwise the login run is skipped).
 *
 * Node stdlib only (global fetch).
 */

import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import process from 'node:process';
import { performance } from 'node:perf_hooks';

const __filename = fileURLToPath(import.meta.url);

/**
 * Nearest-rank percentile. `sortedMs` must be sorted ascending. Empty input gives NaN.
 * @param {number[]} sortedMs
 * @param {number} p percentile in (0, 100]
 */
export function percentile(sortedMs, p) {
  if (sortedMs.length === 0) return Number.NaN;
  const rank = Math.min(sortedMs.length, Math.max(1, Math.ceil((p / 100) * sortedMs.length)));
  return sortedMs[rank - 1];
}

/**
 * Parses a CLI value that must be a positive integer. Throws before any request is made.
 * @param {string} value
 * @param {string} name flag name used in the error message
 * @returns {number}
 */
export function parsePositiveInt(value, name) {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) {
    throw new Error(`api-latency: ${name} must be a positive integer, got "${value}"`);
  }
  return n;
}

/**
 * Runs `connections` concurrent loops of fetch for `durationSec` seconds.
 * Failed requests (network error or non-2xx) are counted, not timed.
 * @param {{ url: string, method?: string, body?: unknown, durationSec: number, connections: number }} options
 */
export async function runEndpoint({ url, method = 'GET', body, durationSec, connections }) {
  const end = performance.now() + durationSec * 1000;
  const latencies = [];
  let requests = 0;
  let failures = 0;
  const loop = async () => {
    while (performance.now() < end) {
      const started = performance.now();
      requests++;
      try {
        const res = await globalThis.fetch(url, {
          method,
          headers: body === undefined ? undefined : { 'content-type': 'application/json' },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
        await res.arrayBuffer();
        if (res.ok) latencies.push(performance.now() - started);
        else failures++;
      } catch {
        failures++;
      }
    }
  };
  await Promise.all(Array.from({ length: connections }, loop));
  latencies.sort((a, b) => a - b);
  return { requests, failures, latencies };
}

/** @param {number} ms */
const fmt = (ms) => (Number.isNaN(ms) ? 'n/a' : ms.toFixed(1));

/**
 * Prints one summary line and sets a failing exit code when any request failed.
 * @param {string} label
 * @param {Awaited<ReturnType<typeof runEndpoint>>} result
 */
function report(label, result) {
  process.stdout.write(
    `${label}: requests=${String(result.requests)} failed=${String(result.failures)} ` +
      `p50=${fmt(percentile(result.latencies, 50))}ms p95=${fmt(percentile(result.latencies, 95))}ms ` +
      `p99=${fmt(percentile(result.latencies, 99))}ms` +
      '\n',
  );
  if (result.failures > 0) process.exitCode = 1;
}

/**
 * @param {string[]} argv
 */
async function cli(argv) {
  const arg = (/** @type {string} */ name, /** @type {string} */ fallback) => {
    const i = argv.indexOf(name);
    return i === -1 ? fallback : (argv[i + 1] ?? fallback);
  };
  const base = arg('--url', 'http://localhost:3001');
  const durationSec = parsePositiveInt(arg('--duration', '10'), '--duration');
  const connections = parsePositiveInt(arg('--connections', '10'), '--connections');
  const common = { durationSec, connections };

  report(
    'GET /api/v1/health/live',
    await runEndpoint({ ...common, url: `${base}/api/v1/health/live` }),
  );

  const email = process.env.PERF_LOGIN_EMAIL;
  const password = process.env.PERF_LOGIN_PASSWORD;
  if (email && password) {
    report(
      'POST /api/v1/auth/login',
      await runEndpoint({
        ...common,
        url: `${base}/api/v1/auth/login`,
        method: 'POST',
        body: { email, password },
      }),
    );
  } else {
    process.stdout.write(
      'POST /api/v1/auth/login: login skipped (set PERF_LOGIN_EMAIL and PERF_LOGIN_PASSWORD)\n',
    );
  }
}

if (process.argv[1] && resolve(process.argv[1]) === __filename) {
  cli(process.argv.slice(2)).catch((err) => {
    process.stderr.write(/** @type {Error} */ (err).message + '\n');
    process.exitCode = 1;
  });
}
