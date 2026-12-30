import { expect, test } from './fixtures';

/** Le back-office est une autre application : sur le domaine des clients, `/admin` n'ouvre rien et ne renvoie pas vers /login. */
for (const path of ['/admin', '/admin/dashboard', '/admin/tenants/abc?x=1']) {
  test(`${path} répond 404 sans session`, async ({ request }) => {
    const res = await request.get(path, { maxRedirects: 0 });
    expect(res.status()).toBe(404);
  });
}

test('/admin répond 404 même connecté, et /administration n\'est pas touché', async ({ signedIn: page }) => {
  const res = await page.goto('/admin/dashboard');
  expect(res?.status()).toBe(404);
  const other = await page.goto('/administration');
  expect(other?.status()).toBe(404); // page inconnue de l'application, pas le garde /admin
  expect(page.url()).toContain('/administration');
});

test('/admin/ (barre finale) mène aussi à un 404 : Next le ramène d\'abord à /admin', async ({ request }) => {
  const res = await request.get('/admin/');
  expect(res.status()).toBe(404);
});
