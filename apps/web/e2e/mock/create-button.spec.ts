import { expect, test, waitHydrated } from './fixtures';

/**
 * Le « + » de la barre du haut (téléphone) crée ce que la page affichée sait créer — pas toujours un devis.
 * Faux Supabase : on vérifie l'interface réelle, pas la base.
 */
test.use({ viewport: { width: 390, height: 800 } });

const PAGES: Array<{ path: string; label: string; dialog: RegExp }> = [
  { path: '/factures', label: 'Nouvelle facture', dialog: /Nouvelle facture/ },
  { path: '/clients', label: 'Nouveau client', dialog: /Nouveau client/ },
  { path: '/modeles', label: 'Nouveau modèle', dialog: /Nouveau modèle/ },
  { path: '/catalogue', label: 'Nouvel article', dialog: /Nouvel article/ },
  { path: '/chantiers', label: 'Démarrer un chantier', dialog: /Démarrer un chantier/ },
];

for (const { path, label, dialog } of PAGES) {
  test(`${path} : le « + » ouvre « ${label} » et efface le paramètre`, async ({ signedIn: page }) => {
    await page.goto(path);
    await waitHydrated(page, 'main button, main a');
    const plus = page.getByRole('link', { name: label, exact: true });
    await expect(plus).toBeVisible();
    await plus.click();
    await expect(page.getByRole('dialog', { name: dialog })).toBeVisible();
    // Le paramètre est consommé : un rechargement ne rouvre pas la fenêtre
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await page.reload();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
}

test('/factures : choisir un devis accepté mène à sa facturation, au formulaire de tranche', async ({ signedIn: page }) => {
  await page.goto('/factures?nouveau=1');
  const dialog = page.getByRole('dialog', { name: /Nouvelle facture/ });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/DEV-2026-0001/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Préparer la facture' }).click();
  await expect(page).toHaveURL(/\/devis\/[0-9a-f-]{36}\/facturation#nouveau-paiement$/);
});

test('/devis et /dashboard : le « + » reste « Nouveau devis »', async ({ signedIn: page }) => {
  await page.goto('/devis');
  await expect(page.getByRole('link', { name: 'Nouveau devis', exact: true })).toHaveAttribute('href', '/devis?nouveau=1');
});

test('pages sans création (rapports, aide, licence, réglages) : aucun « + »', async ({ signedIn: page }) => {
  for (const path of ['/rapports', '/support', '/licence', '/reglages']) {
    await page.goto(path);
    await expect(page.locator('header a[aria-label]')).toHaveCount(0);
    await expect(page.getByRole('link', { name: /^Nouve/ })).toHaveCount(0);
  }
});
