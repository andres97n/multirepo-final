// @module:db-postgres
// import { execFileSync } from 'node:child_process';
// import { fileURLToPath } from 'node:url';

// import { apiEnv } from './env';
// @end-module:db-postgres

/**
 * Removes the E2E database container; a no-op on the other engines (the call
 * sits in its engine's marked region, which `apply` uncomments for that engine;
 * see apps/api/scripts/e2e-server.mjs).
 */
export default function globalTeardown(): void {
  // @module:db-postgres
  // execFileSync(process.execPath, ['scripts/e2e-server.mjs', '--down'], {
  //   cwd: fileURLToPath(new URL('../../api/', import.meta.url)),
  //   env: { ...process.env, ...apiEnv },
  //   stdio: 'inherit',
  // });
  // @end-module:db-postgres
}
