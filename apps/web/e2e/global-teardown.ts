// @module:db-postgres
// import { execFileSync } from 'node:child_process';
// import { fileURLToPath } from 'node:url';

// import { apiEnv } from './env';
// @end-module:db-postgres

/**
 * Removes the Postgres E2E container; a no-op on the other engines (the call
 * sits in the db-postgres region, which `apply --db=postgres` uncomments;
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
