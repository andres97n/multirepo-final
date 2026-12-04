import { cpSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const standalone = join(root, '.next', 'standalone', 'apps', 'web');
cpSync(join(root, '.next', 'static'), join(standalone, '.next', 'static'), { recursive: true });
const publicDir = join(root, 'public');
if (existsSync(publicDir)) {
  cpSync(publicDir, join(standalone, 'public'), { recursive: true });
}
await import('./../.next/standalone/apps/web/server.js');
