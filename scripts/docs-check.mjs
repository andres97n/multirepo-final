#!/usr/bin/env node
/**
 * pnpm docs:check — keeps the Markdown docs honest (M15).
 *
 *   1. Links: every relative link resolves to a tracked file, and every #anchor to a
 *      heading in the target. External http(s) links are skipped (flaky in CI).
 *   2. Scripts: every `pnpm <script>` / `pnpm --filter <ws> <script>` inside code
 *      exists in that package.json. History is skipped: CHANGELOG.md, ADRs and
 *      milestones (they may name scripts of pruned modules).
 *   3. Env: every key in the .env.example files is listed in the app's
 *      "Environment" table, and every key in that table is read by an env schema.
 *      Container-only keys (docker/{mongo,postgres}.env.example) must be in README.md.
 *   4. ADR index: docs/adr/README.md links every ADR.
 *
 * Prints `file:line message` per problem and exits 1 if there is any.
 * ponytail: after `modules:apply`, docs may still name a removed module's scripts or
 * env keys; this check then flags them, and the fix is to edit those docs.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

// pnpm commands and local bins that are not package.json scripts.
const PNPM_BUILTINS = new Set([
  'add',
  'audit',
  'config',
  'deploy',
  'dlx',
  'exec',
  'fetch',
  'i',
  'import',
  'install',
  'link',
  'list',
  'ls',
  'outdated',
  'prune',
  'rebuild',
  'remove',
  'setup',
  'store',
  'update',
  'why',
  'turbo',
  'eslint',
  'prettier',
  'tsc',
  'lhci',
  'playwright',
]);

const ENV_DOCS = [
  {
    doc: 'apps/api/AGENTS.md',
    examples: ['apps/api/.env.example', 'docker/api.env.example'],
    schemaDir: 'apps/api/src',
    schemaFile: (f) => f.endsWith('env.schema.ts') || f.endsWith('.env.ts'),
  },
  {
    doc: 'apps/web/AGENTS.md',
    examples: ['apps/web/.env.example', 'docker/web.env.example'],
    schemaDir: 'apps/web/src/lib',
    schemaFile: (f) => f.endsWith('env.schema.ts'),
  },
];
const CONTAINER_ENV = {
  doc: 'README.md',
  examples: ['docker/mongo.env.example', 'docker/postgres.env.example'],
};

/** GitHub-style heading slug. */
export function slug(heading) {
  return heading
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .trim()
    .replace(/\s/g, '-');
}

/** Splits a Markdown file into lines tagged with whether they sit in a fenced block. */
function scan(text) {
  let fence = null;
  return text.split(/\r?\n/).map((line) => {
    const m = /^\s*(```|~~~)/.exec(line);
    if (m && (!fence || m[1] === fence)) {
      fence = fence ? null : m[1];
      return { line, code: true };
    }
    return { line, code: fence !== null };
  });
}

function anchors(text) {
  const seen = new Map();
  const out = new Set();
  for (const { line, code } of scan(text)) {
    const h = !code && /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    if (!h) continue;
    const base = slug(h[1]);
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    out.add(n ? `${base}-${n}` : base);
  }
  for (const m of text.matchAll(/<a\s+(?:name|id)="([^"]+)"/g)) out.add(m[1]);
  return out;
}

function envKeys(text) {
  return [...text.matchAll(/^#?\s*([A-Z][A-Z0-9_]*)=/gm)].map((m) => m[1]);
}

function listFiles(dir) {
  return readdirSync(dir, { recursive: true })
    .map((f) => join(dir, String(f)))
    .filter((f) => statSync(f).isFile());
}

/**
 * @param {string} root repo root
 * @param {string[]} files tracked Markdown files, posix paths relative to root
 * @param {Set<string>} tracked all tracked paths (files and their folders)
 * @returns {string[]} problems
 */
export function checkDocs(root, files, tracked) {
  const problems = [];
  const read = (p) => readFileSync(join(root, p), 'utf8');
  const anchorCache = new Map();
  const anchorsOf = (p) => {
    if (!anchorCache.has(p)) anchorCache.set(p, anchors(read(p)));
    return anchorCache.get(p);
  };

  // Workspaces: package name and folder → scripts.
  const workspaces = new Map();
  for (const group of ['apps', 'packages']) {
    if (!existsSync(join(root, group))) continue;
    for (const d of readdirSync(join(root, group))) {
      const pkg = join(root, group, d, 'package.json');
      if (!existsSync(pkg)) continue;
      const { name, scripts = {} } = JSON.parse(readFileSync(pkg, 'utf8'));
      const set = new Set(Object.keys(scripts));
      workspaces.set(name, set);
      workspaces.set(`${group}/${d}`, set);
    }
  }
  const rootScripts = new Set(Object.keys(JSON.parse(read('package.json')).scripts ?? {}));

  for (const file of files) {
    const text = read(file);
    scan(text).forEach(({ line, code }, i) => {
      const at = `${file}:${i + 1}`;
      // Inline code spans, or the whole line inside a fenced block.
      // Shell comments in fenced blocks are prose (`pnpm x  # runs the pnpm scripts`).
      const codeParts = code
        ? [line.replace(/\s#\s.*$/, '')]
        : [...line.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
      const prose = code ? '' : line.replace(/`[^`]*`/g, '');

      for (const m of prose.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
        const target = m[1];
        if (/^[a-z]+:/i.test(target)) continue;
        const [path, anchor] = target.split('#');
        const resolved = path
          ? posix.normalize(posix.join(posix.dirname(file), decodeURI(path)))
          : file;
        if (path && !tracked.has(resolved.replace(/\/$/, ''))) {
          problems.push(`${at} broken link: ${target}`);
        } else if (anchor && resolved.endsWith('.md') && !anchorsOf(resolved).has(anchor)) {
          problems.push(`${at} missing anchor: ${target}`);
        }
      }

      if (file === 'CHANGELOG.md' || /^docs\/(adr\/\d{4}-|milestones\/)/.test(file)) return;
      for (const part of codeParts) {
        for (const m of part.matchAll(
          /\bpnpm\s+(?:(?:--filter[= ]|-F\s*)(\S+)\s+)?(?:run\s+)?([a-z][\w:.-]*)/g,
        )) {
          const [, filter, script] = m;
          if (PNPM_BUILTINS.has(script) || script.endsWith(':')) continue; // `pnpm perf:*` style globs
          if (filter) {
            const ws = workspaces.get(filter.replace(/^\.\//, '').replace(/\.\.\.|\^/g, ''));
            if (!ws) problems.push(`${at} unknown workspace: --filter ${filter}`);
            else if (!ws.has(script))
              problems.push(`${at} unknown script: pnpm --filter ${filter} ${script}`);
          } else if (!rootScripts.has(script)) {
            problems.push(`${at} unknown script: pnpm ${script}`);
          }
        }
      }
    });
  }

  // Env: .env.example keys ⊆ documented table ⊆ schema sources.
  const tableKeys = (doc) => {
    const text = existsSync(join(root, doc)) ? read(doc) : '';
    return new Set([...text.matchAll(/^\|\s*`([A-Z][A-Z0-9_]*)`/gm)].map((m) => m[1]));
  };
  for (const { doc, examples, schemaDir, schemaFile } of [...ENV_DOCS, { ...CONTAINER_ENV }]) {
    const documented = tableKeys(doc);
    for (const ex of examples.filter((e) => existsSync(join(root, e)))) {
      for (const key of new Set(envKeys(read(ex)))) {
        if (!documented.has(key)) problems.push(`${ex} ${key} is not in the env table of ${doc}`);
      }
    }
    if (!schemaDir || !existsSync(join(root, schemaDir))) continue;
    const schemas = listFiles(join(root, schemaDir))
      .filter(schemaFile)
      .map((f) => readFileSync(f, 'utf8'))
      .join('\n');
    for (const key of documented) {
      if (!new RegExp(`\\b${key}\\b`).test(schemas))
        problems.push(`${doc} ${key} is documented but no env schema reads it`);
    }
  }

  // ADR index.
  const adrDir = join(root, 'docs/adr');
  if (existsSync(adrDir)) {
    const index = existsSync(join(adrDir, 'README.md')) ? read('docs/adr/README.md') : '';
    for (const f of readdirSync(adrDir).filter(
      (f) => /^\d{4}-.+\.md$/.test(f) && !f.startsWith('0000'),
    )) {
      if (!index.includes(`(${f})`) && !index.includes(`(./${f})`))
        problems.push(`docs/adr/README.md does not list ${f}`);
    }
  }
  return problems;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const all = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
    cwd: root,
    encoding: 'utf8',
  })
    .split('\n')
    .filter((f) => f && existsSync(join(root, f)));
  const tracked = new Set(all);
  for (const f of all)
    for (let d = posix.dirname(f); d !== '.'; d = posix.dirname(d)) tracked.add(d);
  const problems = checkDocs(
    root,
    all.filter((f) => f.endsWith('.md') && !f.startsWith('scripts/__fixtures__/')),
    tracked,
  );
  for (const p of problems) process.stderr.write(`${p}\n`);
  process.stdout.write(`docs:check: ${problems.length ? `${problems.length} problem(s)` : 'ok'}\n`);
  process.exitCode = problems.length ? 1 : 0;
}
