import { AMENDMENT, expect, IDS, seedAcceptedAmendment, test, waitHydrated } from './fixtures';

/**
 * Avenants avec un FAUX Supabase : écrans réels dans Chromium (liste, marché, création, suivi sur la fiche chantier, impression).
 * Numéros, montants et transitions sont posés par les triggers SQL : ici les lignes sont semées telles que la base les aurait écrites
 * (règles vérifiées par `supabase/tests/amendments.sql` et les tests Vitest du cœur).
 */
const MARKET = /4[\s\u202f\u00a0]012[\s\u202f\u00a0]000/; // 3 540 000 + 472 000

test('la page Avenants affiche l\'avenant accepté et le marché (devis + avenants)', async ({ signedIn: page, request }) => {
  await seedAcceptedAmendment(request);
  await page.goto(`/devis/${IDS.quote}/avenants`);
  await expect(page.getByRole('heading', { name: /Avenants · DEV-2026-0001/ })).toBeVisible();
  await expect(page.getByText('AV-2026-0001')).toBeVisible();
  await expect(page.getByText('Terrasse en plus, peinture en moins')).toBeVisible();
  await expect(page.getByText('Avenants acceptés (1)')).toBeVisible();
  await expect(page.getByText(MARKET).first()).toBeVisible();
});

test('nouvel avenant : le brouillon est créé avec le titre saisi (la base lui donne son numéro)', async ({ signedIn: page, rows }) => {
  await page.goto(`/devis/${IDS.quote}/avenants`);
  await expect(page.getByText('Aucun avenant sur ce devis')).toBeVisible();
  await waitHydrated(page, 'button');
  await page.getByRole('button', { name: 'Nouvel avenant' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Titre').fill('Mur de clôture supplémentaire');
  await dialog.getByRole('button', { name: /Créer/ }).click();
  await expect.poll(async () => (await rows('amendments')).length).toBe(1);
  const saved = (await rows('amendments'))[0]!;
  expect(saved.title).toBe('Mur de clôture supplémentaire');
  expect(saved.quote_id).toBe(IDS.quote);
  // Ni le statut, ni le numéro, ni les montants ne sont envoyés par le client
  expect(saved.status).toBeUndefined();
  expect(saved.number).toBeUndefined();
  expect(saved.total).toBeUndefined();
  await expect(page.getByText('Mur de clôture supplémentaire').first()).toBeVisible();
});

test('fiche chantier : la plus-value se suit en %, la moins-value est seulement déduite', async ({ signedIn: page, request, rows }) => {
  await seedAcceptedAmendment(request);
  await page.goto(`/chantiers/${IDS.project}`);
  await expect(page.getByRole('heading', { name: 'Avenants acceptés' })).toBeVisible();
  await waitHydrated(page, '[role="tab"]');
  const section = page.getByRole('region', { name: 'Avenants du chantier' });
  await expect(section.getByText('Dalle de terrasse')).toBeVisible();
  await expect(section.getByText('Moins-value : déduite du marché')).toBeVisible();
  // Une seule ligne a des boutons de pourcentage : la moins-value n'a pas d'avancement
  await section.getByRole('button', { name: '50 %' }).click();
  await expect.poll(async () => Number((await rows('amendment_items')).find((r) => r.id === AMENDMENT.plus)?.pct)).toBe(50);
  expect(Number((await rows('amendment_items')).find((r) => r.id === AMENDMENT.minus)?.pct)).toBe(0);
  await expect(section.getByRole('progressbar', { name: /Dalle de terrasse/ })).toHaveAttribute('aria-valuenow', '50');
});

test('impression : titre « Avenant », moins-value en négatif et rappel du marché', async ({ signedIn: page, request }) => {
  await seedAcceptedAmendment(request);
  await page.goto(`/devis/${IDS.quote}/avenants/${AMENDMENT.id}/print`);
  await expect(page.getByText('AV-2026-0001').first()).toBeVisible();
  await expect(page.getByText(/Avenant/).first()).toBeVisible();
  await expect(page.getByText('Dalle de terrasse').first()).toBeVisible();
  await expect(page.getByText('Peinture des chambres').first()).toBeVisible();
  // La moins-value apparaît avec un signe moins (−), jamais en positif
  await expect(page.getByText(/[−-]\s?100[\s\u202f\u00a0]000/).first()).toBeVisible();
  await expect(page.getByText(MARKET).first()).toBeVisible();
});
