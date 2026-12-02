import { expect, test } from '@playwright/test';

test('un visiteur non connecté est renvoyé vers /login avec retour prévu', async ({ page }) => {
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/login\?next=%2Fdashboard/);
  await expect(page.getByRole('heading', { name: 'Connexion' })).toBeVisible();
});

test('la racine redirige vers la connexion', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/login/);
});

test('connexion : validation immédiate côté client', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page.getByText('E-mail invalide')).toBeVisible();
});

test("inscription : refuse un mot de passe faible avant tout appel réseau", async ({ page }) => {
  await page.goto('/signup');
  await page.getByLabel('E-mail').fill('test@exemple.com');
  await page.getByLabel('Mot de passe').fill('court');
  await page.getByRole('button', { name: 'Créer mon compte' }).click();
  await expect(page.getByText('Au moins 10 caractères')).toBeVisible();
});

test("le bouton Google est masqué tant que NEXT_PUBLIC_GOOGLE_ENABLED n'est pas activé", async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByRole('button', { name: /Google/ })).toHaveCount(0);
});

test('en-têtes de sécurité présents', async ({ request }) => {
  const res = await request.get('/login');
  const h = res.headers();
  expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(h['x-frame-options']).toBe('DENY');
  expect(h['x-content-type-options']).toBe('nosniff');
  expect(h['strict-transport-security']).toContain('max-age=');
  expect(h['x-powered-by']).toBeUndefined();
});

test('callback : refuse une redirection vers un site externe (open redirect)', async ({ request }) => {
  const res = await request.get('/auth/callback?next=//evil.example', { maxRedirects: 0 });
  expect(res.status()).toBe(307);
  expect(res.headers()['location']).toContain('/login?error=lien_invalide');
});

test('la page /login est utilisable sur mobile sans défilement horizontal', async ({ page }) => {
  await page.goto('/login');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);
});

test('/api/translate refuse un appel non authentifié avec un JSON 401 (pas une redirection)', async ({ request }) => {
  const res = await request.post('/api/translate', {
    data: { quoteId: '00000000-0000-4000-8000-000000000000', lang: 'en' },
  });
  expect(res.status()).toBe(401);
  expect(res.headers()['content-type']).toContain('application/json');
  expect(await res.json()).toEqual({ error: 'unauthenticated' });
});

test('/api/translate refuse une requête mal formée avant tout accès aux données', async ({ request }) => {
  const res = await request.post('/api/translate', { data: { quoteId: 'pas-un-uuid', lang: 'en' } });
  expect([400, 401]).toContain(res.status());
});

test('/catalogue redirige un visiteur non connecté vers la connexion', async ({ page }) => {
  await page.goto('/catalogue');
  await expect(page).toHaveURL(/\/login\?next=%2Fcatalogue/);
});

test('CSP à nonce : aucun script inline autorisé, nonce différent à chaque requête, scripts du framework marqués', async ({ request, page }) => {
  const a = (await request.get('/login')).headers()['content-security-policy'] ?? '';
  const b = (await request.get('/login')).headers()['content-security-policy'] ?? '';
  const script = a.split('; ').find((d) => d.startsWith('script-src')) ?? '';
  expect(script).toMatch(/'nonce-[A-Za-z0-9+/=]+'/);
  expect(script).toContain("'strict-dynamic'");
  expect(script).not.toContain("'unsafe-inline'");
  expect(a).not.toBe(b);

  const violations: string[] = [];
  page.on('console', (m) => {
    if (/Content Security Policy|Refused to/i.test(m.text())) violations.push(m.text());
  });
  await page.goto('/login');
  await page.getByRole('button', { name: 'Se connecter' }).click(); // prouve que React s'est bien hydraté malgré la CSP
  await expect(page.getByText('E-mail invalide')).toBeVisible();
  expect(violations).toEqual([]);
  const withoutNonce = await page.locator('script:not([nonce]):not([src])').count();
  expect(withoutNonce).toBe(0);
});

test('callback : refuse aussi /\\hôte (interprété comme //hôte par les navigateurs)', async ({ request }) => {
  const res = await request.get('/auth/callback?code=x&next=/%5Cevil.example', { maxRedirects: 0 });
  expect(res.headers()['location'] ?? '').not.toContain('evil.example');
});

test('les cookies et en-têtes de sécurité renforcés sont présents', async ({ request }) => {
  const h = (await request.get('/login')).headers();
  expect(h['cross-origin-opener-policy']).toBe('same-origin');
  expect(h['cross-origin-resource-policy']).toBe('same-origin');
  expect(h['permissions-policy']).toContain('camera=()');
});
