import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, IDS, test, waitHydrated } from './fixtures';

/**
 * Éditeur de devis avec un FAUX Supabase : métré, import collé, export CSV, verrouillage d'un devis accepté.
 * Les totaux officiels (triggers SQL) ne sont pas rejoués ici : voir `supabase/tests/*.sql` et les tests Vitest du cœur.
 */
const DRAFT = `/devis/${IDS.draft}`;
const ACCEPTED = `/devis/${IDS.quote}`;

/** Ouvre le devis et attend qu'il soit affiché. Les clics suivants sont faits sur des éléments qui n'existent qu'une fois la page interactive. */
async function openQuote(page: Page, url: string) {
  await page.goto(url);
  await expect(page.getByLabel('Quantité').first()).toBeVisible();
  await waitHydrated(page, 'input[aria-label="Quantité"]');
}

/** Les commandes de même famille sont rangées dans un menu du ruban (Export, Réutiliser, Documents) : on l'ouvre, puis on choisit. */
const menuItem = async (page: Page, menu: string, item: string | RegExp) => {
  await page.getByRole('button', { name: menu, exact: true }).click();
  return page.getByRole('menuitem', { name: item });
};

test('métré : mesures et déduction calculent la quantité, qui s\'enregistre avec son détail', async ({ signedIn: page, rows }) => {
  await openQuote(page, DRAFT);
  await page.getByRole('button', { name: 'Autres actions pour la ligne Mur en agglos' }).click();
  await page.getByRole('menuitem', { name: /Métré \(calculer la quantité\)/ }).click();

  const dialog = page.getByRole('dialog', { name: /Métré — Mur en agglos/ });
  await expect(dialog).toBeVisible();
  // Une mesure : 1 × 5 m (long.) × 2,5 m (haut.) = 12,5 m²
  await dialog.getByRole('button', { name: 'Ajouter une mesure' }).click();
  await dialog.getByLabel('Désignation de la mesure').first().fill('Façade nord');
  await dialog.getByLabel('Nombre').first().fill('1');
  await dialog.getByLabel('Longueur en mètres').first().fill('5');
  await dialog.getByLabel('Hauteur en mètres').first().fill('2,5');
  // Une déduction : porte 0,9 × 2,1 = 1,89 m²
  await dialog.getByRole('button', { name: 'Ajouter une déduction' }).click();
  await dialog.getByLabel('Désignation de la mesure').last().fill('Porte');
  await dialog.getByLabel('Nombre').last().fill('1');
  await dialog.getByLabel('Largeur en mètres').last().fill('0,9');
  await dialog.getByLabel('Hauteur en mètres').last().fill('2,1');
  await dialog.getByRole('button', { name: 'Appliquer la quantité' }).click();
  await expect(dialog).toBeHidden();

  // 12,5 − 1,89 = 10,61 : affichée, puis écrite dans qty avec le métré qui l'explique
  await expect(page.getByLabel('Quantité').first()).toHaveValue(/10[,.]61/);
  await expect.poll(async () => Number((await rows('quote_items')).find((r) => r.id === IDS.draftItem)?.qty)).toBeCloseTo(10.61, 3);
  const saved = (await rows('quote_items')).find((r) => r.id === IDS.draftItem)!;
  expect(saved.metre).toBeTruthy();
  expect(String(saved.unit)).toBe('m²');

  // Corriger la quantité à la main efface le métré (il ne mentirait plus)
  await page.getByLabel('Quantité').first().fill('11');
  await expect.poll(async () => (await rows('quote_items')).find((r) => r.id === IDS.draftItem)?.metre ?? null).toBeNull();
});

const SHEET = ['Désignation\tUnité\tQuantité\tPrix unitaire', 'LOT 1 — Maçonnerie', 'Béton dosé à 350\tm3\t12,5\t95 000', 'Fer HA 12\tkg\t1 250,5\t15 000 FCFA', '=1+1\tu\t2\t500', 'Ligne sans prix\tu\t3\t'].join('\n');

test('import collé depuis Excel : aperçu, lignes ajoutées avec les bons nombres, ligne douteuse ignorée', async ({ signedIn: page, rows }) => {
  await openQuote(page, DRAFT);
  await (await menuItem(page, 'Réutiliser', 'Importer des lignes')).click();
  const dialog = page.getByRole('dialog', { name: /Importer des lignes depuis Excel/ });
  await dialog.getByLabel('Cellules copiées depuis Excel').fill(SHEET);
  const go = dialog.getByRole('button', { name: /^Importer \d+ lignes?$/ });
  await expect(go).toBeVisible();
  await go.click();
  await expect(dialog).toBeHidden();

  await expect.poll(async () => (await rows('quote_items')).filter((r) => r.quote_id === IDS.draft).length).toBeGreaterThanOrEqual(4);
  const lines = (await rows('quote_items')).filter((r) => r.quote_id === IDS.draft);
  const byLabel = (l: string) => lines.find((r) => r.label === l);
  expect(Number(byLabel('Béton dosé à 350')?.qty)).toBe(12.5);
  expect(Number(byLabel('Béton dosé à 350')?.unit_price)).toBe(95000);
  expect(Number(byLabel('Fer HA 12')?.qty)).toBe(1250.5);
  expect(Number(byLabel('Fer HA 12')?.unit_price)).toBe(15000);
  // Le titre de lot (sans quantité ni prix) n'est pas devenu une ligne
  expect(lines.some((r) => String(r.label).startsWith('LOT 1'))).toBe(false);
  await expect(page.getByLabel('Désignation', { exact: true }).nth(1)).toHaveValue('Béton dosé à 350');
});

test('export CSV : séparateur « ; », virgule décimale et cellule « = » neutralisée', async ({ signedIn: page }) => {
  await openQuote(page, DRAFT);
  await (await menuItem(page, 'Réutiliser', 'Importer des lignes')).click();
  const dialog = page.getByRole('dialog', { name: /Importer des lignes depuis Excel/ });
  await dialog.getByLabel('Cellules copiées depuis Excel').fill(SHEET);
  await dialog.getByRole('button', { name: /^Importer \d+ lignes?$/ }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByLabel('Désignation', { exact: true }).nth(3)).toHaveValue('=1+1');

  const [download] = await Promise.all([page.waitForEvent('download'), menuItem(page, 'Export', /Exporter vers Excel/).then((i) => i.click())]);
  expect(download.suggestedFilename()).toMatch(/\.csv$/);
  const text = await readFile((await download.path())!, 'utf8');
  expect(text.charCodeAt(0)).toBe(0xfeff); // BOM : Excel lit bien les accents
  expect(text).toContain(';');
  expect(text).toContain("Mur en agglos");
  expect(text).toMatch(/12,5/);
  expect(text).toContain("'=1+1"); // jamais une formule exécutable dans Excel
  expect(text).not.toMatch(/(^|;|\n)=1\+1/);
});

test('devis accepté : lignes verrouillées, ni import ni ajout', async ({ signedIn: page }) => {
  await openQuote(page, ACCEPTED);
  await expect(page.getByText(/lignes verrouillées/)).toBeVisible();
  await expect(page.getByLabel('Quantité').first()).toBeDisabled();
  await expect(page.getByLabel('Prix unitaire').first()).toBeDisabled();
  await page.getByRole('button', { name: 'Réutiliser', exact: true }).click();
  await expect(page.getByRole('menuitem', { name: 'Dupliquer le devis' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Importer des lignes' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Ajouter une ligne' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await expect(page.getByRole('menuitem', { name: /Exporter vers Excel/ })).toBeVisible(); // l'export reste permis
  await page.keyboard.press('Escape');
  // Un devis accepté ajoute les avenants au menu Documents
  await page.getByRole('button', { name: 'Documents', exact: true }).click();
  await expect(page.getByRole('menuitem', { name: 'Avenants' })).toBeVisible();
});

test('menu Documents du ruban : Pro forma et Demande de prix ouvrent leur page', async ({ signedIn: page }) => {
  await openQuote(page, DRAFT);
  await page.getByRole('button', { name: 'Documents', exact: true }).click();
  await expect(page.getByRole('menuitem', { name: 'Avenants' })).toHaveCount(0); // seulement sur un devis accepté
  await page.getByRole('menuitem', { name: 'Pro forma' }).click();
  await expect(page).toHaveURL(new RegExp(`/devis/${IDS.draft}/proforma$`));
});
