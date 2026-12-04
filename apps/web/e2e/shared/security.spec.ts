import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { test, expect } from '../fixtures';

const PAGES = ['/', '/about', '/does-not-exist'];
// @module:auth
// /login is a public page only when the auth module is installed.
PAGES.push('/login');
// @end-module:auth

for (const path of PAGES) {
  // The auto `violations` fixture asserts no CSP violation once the page settles.
  test(`CSP header is set and no violations on ${path}`, async ({ page }) => {
    const response = await page.goto(path);

    expect(response?.headers()['content-security-policy']).toBeDefined();
  });
}

// NFR-SEC-3: the proxy excludes static routes, so they must stay prerendered
// and get the nonce-less (static) CSP from next.config.ts `headers()`.
test('/about is prerendered and served the static CSP', async ({ request }) => {
  // The e2e run serves the production build (playwright.config.ts webServer).
  const manifestPath = fileURLToPath(
    new URL('../../.next/prerender-manifest.json', import.meta.url),
  );
  const prerender = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
    routes?: Record<string, unknown>;
  };
  expect(prerender.routes?.['/about']).toBeDefined();

  const staticCsp = (await request.get('/about')).headers()['content-security-policy'];
  expect(staticCsp).toBeDefined();
  const scriptSrc = staticCsp
    ?.split(';')
    .find((directive) => directive.trim().startsWith('script-src'));
  expect(scriptSrc).toContain("'unsafe-inline'");
  expect(staticCsp).not.toContain('nonce-');

  // / is dynamic (it fetches the api health server-side) and runs through
  // src/proxy.ts, which sets the per-request nonce CSP.
  const dynamicCsp = (await request.get('/')).headers()['content-security-policy'];
  expect(dynamicCsp).toContain('nonce-');
});

test('the violation detector reports a blocked image', async ({ page, violations }) => {
  await page.goto('/');
  await page.evaluate(() => {
    const image = document.createElement('img');
    image.src = 'https://example.invalid/x.png';
    document.body.append(image);
  });

  // The event and the CSP console error both record the blocked URL.
  await expect
    .poll(() => violations.filter((entry) => entry.includes('example.invalid')).length)
    .toBeGreaterThanOrEqual(2);
  // Clear the self-check's own violations so the fixture teardown passes.
  violations.length = 0;
});

test('the 404 page has a document title', async ({ page }) => {
  await page.goto('/does-not-exist');

  await expect(page).toHaveTitle('404 — Page not found');
});
