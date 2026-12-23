import type { Page } from '@playwright/test';
import { bigPhoto, expect, IDS, test, waitHydrated } from './fixtures';

/**
 * Parcours de la fiche chantier avec un FAUX Supabase (voir `supabase-mock.cjs`) : vérifie l'interface réelle dans Chromium,
 * pas la base. Droits, RLS et contraintes sont couverts par `supabase/tests/*.sql`.
 */
const URL = `/chantiers/${IDS.project}`;
/** Ouvre la fiche et attend qu'elle soit interactive : le bloc photo ne s'affiche qu'après l'hydratation (un clic plus tôt serait perdu). */
async function openSite(page: Page, canWrite = true) {
  await page.goto(URL);
  if (canWrite) await expect(page.getByRole('button', { name: 'Ajouter une photo du chantier' })).toBeVisible();
  await waitHydrated(page, '[role="tab"]');
}
const PNG_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

test('la fiche chantier s\'ouvre avec une session valide', async ({ signedIn: page }) => {
  await openSite(page);
  await expect(page.getByRole('heading', { name: 'Villa R+1 — Lomé' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ajouter une photo du chantier' })).toBeVisible();
});

test('photo unique : ajout (réduite), remplacement sans doublon, retrait confirmé', async ({ signedIn: page, rows }) => {
  await openSite(page);
  const add = page.getByRole('button', { name: 'Ajouter une photo du chantier' });
  await expect(add).toBeVisible();

  // Ajout d'une photo 4000×3000 lourde : elle doit être réduite avant l'envoi
  const big = await bigPhoto(page);
  expect(big.buffer.length).toBeGreaterThan(1_000_000);
  await page.getByLabel('Choisir une photo du chantier').setInputFiles(big);
  await expect(page.getByText('Photo du chantier enregistrée.')).toBeVisible();
  const img = page.getByRole('img', { name: /Photo du chantier/ });
  await expect(img).toBeVisible();
  const saved = await rows('project_images');
  expect(saved).toHaveLength(1);
  const stored = String(saved[0]!.image);
  expect(stored).toMatch(PNG_RE);
  expect(stored.startsWith('data:image/jpeg;base64,')).toBe(true);
  expect(stored.length).toBeLessThanOrEqual(300_000);
  const edge = await img.evaluate((el: HTMLImageElement) => Math.max(el.naturalWidth, el.naturalHeight));
  expect(edge).toBeLessThanOrEqual(1280);
  expect(edge).toBeGreaterThan(300);

  // Remplacement : toujours UNE seule ligne
  await page.getByLabel('Choisir une photo du chantier').setInputFiles(await bigPhoto(page, 'image/png'));
  await expect(page.getByText('Photo du chantier enregistrée.').last()).toBeVisible();
  await expect.poll(async () => (await rows('project_images')).length).toBe(1);

  // Retrait : confirmation, puis plus d'image
  await page.getByRole('button', { name: 'Retirer la photo' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Retirer la photo du chantier ?')).toBeVisible();
  await dialog.getByRole('button', { name: 'Retirer la photo' }).click();
  await expect(page.getByRole('img', { name: /Photo du chantier/ })).toHaveCount(0);
  expect(await rows('project_images')).toHaveLength(0);
  await expect(add).toBeVisible();
});

test('photo : un fichier qui n\'est pas une image est refusé sans rien enregistrer', async ({ signedIn: page, rows }) => {
  await openSite(page);
  await page.getByLabel('Choisir une photo du chantier').setInputFiles({ name: 'dessin.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>') });
  await expect(page.getByText(/Format non accepté/)).toBeVisible();
  expect(await rows('project_images')).toHaveLength(0);
});

test('journal et réserves : une entrée et une réserve s\'ajoutent', async ({ signedIn: page, rows }) => {
  await openSite(page);
  await page.getByRole('tab', { name: 'Journal' }).click();
  await expect(page.getByText('Le journal est vide')).toBeVisible();
  await page.getByRole('button', { name: /Ajouter/ }).first().click();
  await page.getByLabel('Travaux du jour').fill('Coulage de la dalle du salon');
  await page.getByRole('dialog').getByRole('button', { name: 'Ajouter' }).click();
  await expect(page.getByText('Coulage de la dalle du salon')).toBeVisible();
  expect(await rows('site_logs')).toHaveLength(1);

  await page.getByRole('tab', { name: 'Réserves' }).click();
  await expect(page.getByText('Aucune réserve')).toBeVisible();
  await page.getByRole('button', { name: /Ajouter/ }).first().click();
  await page.getByLabel('Ce qui est à reprendre').fill('Fissure au plafond');
  await page.getByRole('dialog').getByRole('button', { name: 'Ajouter' }).click();
  await expect(page.getByText('Fissure au plafond')).toBeVisible();
  expect(await rows('site_snags')).toHaveLength(1);
});
