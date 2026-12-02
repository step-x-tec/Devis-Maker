import { expect, test } from '@playwright/test';

for (const path of ['/dashboard', '/tenants', '/licences', '/support', '/audit', '/mfa']) {
  test(`${path} : inaccessible sans session`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
  });
}

test('le back-office n’est jamais indexé ni mis en cache', async ({ request }) => {
  const res = await request.get('/login');
  expect(res.headers()['x-robots-tag']).toContain('noindex');
  expect(res.headers()['cache-control']).toContain('no-store');
  expect(res.headers()['x-frame-options']).toBe('DENY');
});

test('CSP à nonce sur le back-office et page de connexion hydratée sans violation', async ({ request, page }) => {
  const csp = (await request.get('/login')).headers()['content-security-policy'] ?? '';
  const script = csp.split('; ').find((d) => d.startsWith('script-src')) ?? '';
  expect(script).toMatch(/'nonce-[A-Za-z0-9+/=]+'/);
  expect(script).not.toContain("'unsafe-inline'");
  expect(csp).toContain("frame-ancestors 'none'");

  const violations: string[] = [];
  page.on('console', (m) => {
    if (/Content Security Policy|Refused to/i.test(m.text())) violations.push(m.text());
  });
  await page.goto('/login');
  expect(await page.locator('script:not([nonce]):not([src])').count()).toBe(0);
  expect(violations).toEqual([]);
});
