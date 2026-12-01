#!/usr/bin/env node

/**
 * scripts/perf/lhci.mjs — Runs Lighthouse CI for the desktop and the mobile config, then prints
 * one GitHub annotation per failed assertion.
 *
 * Both autoruns always execute. The exit code is non-zero if either autorun failed.
 * The assertion level (warn or error) comes from perf-budgets.json (lighthouse.mode; mobile is always warn).
 *
 * Node stdlib only. Requires `@lhci/cli` (pinned devDependency) and CHROME_PATH or a system Chrome.
 */

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';

import { REPO_ROOT } from './budgets.mjs';

const __filename = fileURLToPath(import.meta.url);
const CONFIGS = ['lighthouserc.json', 'lighthouserc.mobile.json'];
const ASSERTIONS_FILE = join('.lighthouseci', 'assertion-results.json');

/**
 * @typedef {{ url: string, auditId?: string, auditProperty?: string, level: string, actual: unknown, expected: unknown }} AssertionResult
 */

/**
 * @param {AssertionResult} entry
 * @returns {string} a GitHub workflow command line
 */
export function formatAnnotation(entry) {
  const command = entry.level === 'error' ? '::error::' : '::warning::';
  const name = entry.auditProperty ?? entry.auditId;
  return `${command}LHCI ${entry.url} ${String(name)}: ${String(entry.actual)} < expected ${String(entry.expected)}`;
}

/**
 * @param {AssertionResult[]} entries
 * @returns {string[]}
 */
export function formatAnnotations(entries) {
  return entries.map(formatAnnotation);
}

/**
 * @param {string} config
 * @param {string} root
 * @returns {number} exit status of the autorun (1 when it could not start)
 */
function runAutorun(config, root) {
  const assertionsPath = join(root, ASSERTIONS_FILE);
  rmSync(assertionsPath, { force: true });
  const result = spawnSync('pnpm', ['exec', 'lhci', 'autorun', `--config=${config}`], {
    cwd: root,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (existsSync(assertionsPath)) {
    /** @type {AssertionResult[]} */
    const entries = JSON.parse(readFileSync(assertionsPath, 'utf8'));
    for (const line of formatAnnotations(entries)) process.stdout.write(line + '\n');
  }
  return result.status ?? 1;
}

/**
 * @param {string} [root]
 * @returns {number} exit code
 */
export function runAll(root = REPO_ROOT) {
  let failed = 0;
  for (const config of CONFIGS) {
    if (runAutorun(config, resolve(root)) !== 0) failed = 1;
  }
  return failed;
}

if (process.argv[1] && resolve(process.argv[1]) === __filename) {
  process.exitCode = runAll();
}
