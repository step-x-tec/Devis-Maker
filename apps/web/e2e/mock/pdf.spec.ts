import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { AMENDMENT, expect, IDS, MOCK_URL, seedAcceptedAmendment, test, waitHydrated } from './fixtures';

/**
 * PDF à envoyer (WhatsApp) avec un FAUX Supabase : le fichier est dessiné dans Chromium au clic, puis relu avec `pdftotext`
 * (contenu réel du PDF, pas seulement son en-tête). Les montants viennent des lignes semées : la base n'est pas rejouée ici.
 */
const PNG_1PX = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==';

async function seedProfile(request: import('@playwright/test').APIRequestContext) {
  await request.post(`${MOCK_URL}/__seed/company_profiles`, {
    data: [
      {
        tenant_id: IDS.tenant, legal_name: 'Bâti Lomé SARL', tagline: 'Construction et rénovation', address: '12 rue des Artisans, Lomé', phone: '+228 90 00 00 00', email: 'contact@bati.test', website: null,
        tax_id: 'NIF 1000123', registration_no: 'RCCM TG-LOM-2020', payment_info: 'Mobile Money : 90 00 00 00', footer_text: 'Merci de votre confiance.',
        logo: PNG_1PX, accent: '#0b6e4f', template: 'classique', show_signature: true, show_amount_words: true, show_breakdown: false, updated_at: '2026-12-20T08:00:00.000Z', created_at: '2026-12-20T08:00:00.000Z',
      },
    ],
  });
}

/** Clique « Télécharger le PDF », récupère le fichier et renvoie son texte (pdftotext) avec la taille. */
async function downloadText(page: Page): Promise<{ text: string; bytes: Buffer }> {
  const button = page.getByRole('button', { name: 'Télécharger le PDF' });
  await expect(button).toBeVisible();
  await waitHydrated(page, 'button');
  const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
  const dir = await mkdtemp(join(tmpdir(), 'pdf-'));
  const file = join(dir, download.suggestedFilename());
  await download.saveAs(file);
  const bytes = await readFile(file);
  const text = execFileSync('pdftotext', ['-layout', file, '-'], { encoding: 'utf8' });
  await writeFile(join(dir, 'out.txt'), text);
  return { text, bytes };
}

const MONEY = (s: string) => s.replace(/\s+/g, ' ');

test('devis : PDF valide avec identité, lignes, totaux et logo', async ({ signedIn: page, request }) => {
  await seedProfile(request);
  await page.goto(`/devis/${IDS.quote}/print`);
  const { text, bytes } = await downloadText(page);
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
  expect(bytes.length).toBeGreaterThan(1500);
  const t = MONEY(text);
  expect(t).toContain('Bâti Lomé SARL');
  expect(t).toContain('DEVIS');
  expect(t).toContain('DEV-2026-0001');
  expect(t).toContain('Fondations');
  expect(t).toContain('Élévation des murs');
  expect(t).toMatch(/Total TTC\s+3 540 000/);
  expect(t).toContain('Mobile Money : 90 00 00 00');
  expect(t).toContain('Merci de votre confiance.');
  expect(t).toMatch(/Page 1\/1/);
  // Le logo est bien embarqué (une image dans le PDF)
  expect(bytes.toString('latin1')).toContain('/Subtype /Image');
  // Jamais le détail des coûts
  expect(t).not.toMatch(/Déboursé|Frais généraux/);
});

test('avenant : PDF « AVENANT », moins-value avec son signe et rappel du marché', async ({ signedIn: page, request }) => {
  await seedAcceptedAmendment(request);
  await page.goto(`/devis/${IDS.quote}/avenants/${AMENDMENT.id}/print`);
  const { text, bytes } = await downloadText(page);
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
  const t = MONEY(text);
  expect(t).toContain('AVENANT');
  expect(t).toContain('AV-2026-0001');
  expect(t).toContain('Dalle de terrasse');
  expect(t).toContain('Peinture des chambres');
  expect(t).toMatch(/-\s?100 000/); // la moins-value, en négatif
  expect(t).toMatch(/4 012 000/); // le marché
});

test('long devis : le tableau passe sur plusieurs pages, en-tête répété et pagination', async ({ signedIn: page, request }) => {
  const lines = Array.from({ length: 70 }, (_, i) => ({
    id: `aaaaaaaa-aaaa-4aaa-8aaa-${String(i).padStart(12, '0')}`, tenant_id: IDS.tenant, quote_id: IDS.quote, position: 10 + i, label: `Poste de travaux numéro ${i + 1} avec une désignation assez longue pour passer à la ligne dans la colonne`,
    unit: 'u', qty: 1, unit_price: 1000, breakdown: null, kind: 'article', pct: null, client_supplied: false, metre: null, section_id: null, created_at: '2026-12-20T08:00:00.000Z',
  }));
  await request.post(`${MOCK_URL}/__seed/quote_items`, { data: lines });
  await page.goto(`/devis/${IDS.quote}/print`);
  const { text } = await downloadText(page);
  const pages = text.split('\f').filter((p) => p.trim());
  expect(pages.length).toBeGreaterThan(1);
  expect(text).toContain('Poste de travaux numéro 70');
  // L'en-tête du tableau est répétée sur chaque page
  for (const p of pages) expect(p).toMatch(/Désignation/);
  expect(MONEY(text)).toMatch(new RegExp(`Page ${pages.length}/${pages.length}`));
});

test('facture : PDF à deux colonnes avec désignation, totaux et situation du devis', async ({ signedIn: page, request }) => {
  const invoice = { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', tenant_id: IDS.tenant, quote_id: IDS.quote, position: 1, number: 'FAC-2026-0001', label: 'Acompte à la commande', mode: 'percent', pct: 30, total: 1062000, net: 900000, tax: 162000, paid: 0, status: 'issued', issued_on: '2026-12-05', due_on: '2026-12-20', notes: 'Règlement avant démarrage', issuer: null, recipient: null, created_at: '2026-12-05T08:00:00.000Z', updated_at: '2026-12-05T08:00:00.000Z' };
  await request.post(`${MOCK_URL}/__seed/invoices`, { data: [invoice] });
  await page.goto(`/factures/${invoice.id}/print`);
  const { text, bytes } = await downloadText(page);
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
  const t = MONEY(text);
  expect(t).toContain('FACTURE');
  expect(t).toContain('FAC-2026-0001');
  expect(t).toContain('Acompte à la commande');
  expect(t).toMatch(/Total HT\s+900 000/);
  expect(t).toMatch(/Total TTC\s+1 062 000/);
  expect(t).toMatch(/SITUATION DU DEVIS/);
  expect(t).toContain('Règlement avant démarrage');
});
