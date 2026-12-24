import { test as base, expect, type APIRequestContext, type Page } from '@playwright/test';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { session, HOST, PORT, IDS } = require('./supabase-mock.cjs') as { session: () => unknown; HOST: string; PORT: number; IDS: Record<string, string> };

export { expect, IDS };
export const MOCK_URL = `http://localhost:${PORT}`;
export type Rows = (table: string) => Promise<Array<Record<string, unknown>>>;

export const test = base.extend<{ rows: Rows; signedIn: Page }>({
  // Les données du faux Supabase sont remises à zéro avant chaque test ; `rows` lit le contenu d'une table (ce que la « base » a reçu).
  rows: async ({ request }, use) => {
    await request.post(`${MOCK_URL}/__reset`);
    await use(async (table) => (await request.get(`${MOCK_URL}/__db/${table}`)).json());
  },
  // La CSP (volontairement stricte) n'autorise que https://<hôte Supabase> : ce faux serveur est en HTTP local, d'où `bypassCSP`
  // dans la configuration. La CSP elle-même est vérifiée par les tests de fumée (smoke.spec.ts).
  signedIn: async ({ page, context, rows }, use) => {
    void rows;
    const value = 'base64-' + Buffer.from(JSON.stringify(session())).toString('base64url');
    await context.addCookies([{ name: `sb-${HOST}-auth-token`, value, url: 'http://localhost:3000' }]);
    await use(page);
  },
});

/** Photo de téléphone simulée : 4000×3000, très détaillée (donc lourde), encodée presque sans perte. */
export async function bigPhoto(page: Page, mime: 'image/jpeg' | 'image/png' = 'image/jpeg'): Promise<{ name: string; mimeType: string; buffer: Buffer }> {
  const b64 = await page.evaluate(async (type) => {
    const c = document.createElement('canvas');
    c.width = 4000;
    c.height = 3000;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#7a8b99';
    ctx.fillRect(0, 0, c.width, c.height);
    let seed = 12345;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 30000; i++) {
      ctx.fillStyle = `rgb(${(rnd() * 255) | 0},${(rnd() * 255) | 0},${(rnd() * 255) | 0})`;
      ctx.fillRect(rnd() * c.width, rnd() * c.height, 8 + rnd() * 60, 8 + rnd() * 60);
    }
    const blob: Blob = await new Promise((res) => c.toBlob((b) => res(b!), type, 0.95));
    const buf = new Uint8Array(await blob.arrayBuffer());
    let s = '';
    for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return btoa(s);
  }, mime);
  return { name: mime === 'image/png' ? 'chantier.png' : 'chantier.jpg', mimeType: mime, buffer: Buffer.from(b64, 'base64') };
}

/** Vrai quand React a « hydraté » l'élément (il y pose `__reactProps$…`) : avant, un clic serait perdu. */
export async function waitHydrated(page: Page, selector: string) {
  await page.waitForFunction((sel) => {
    const el = document.querySelector(sel);
    return !!el && Object.keys(el).some((k) => k.startsWith('__reactProps'));
  }, selector);
}

const NOW = '2026-12-20T08:00:00.000Z';
export const AMENDMENT = { id: '88888888-8888-4888-8888-888888888888', plus: '99999999-9999-4999-8999-999999999991', minus: '99999999-9999-4999-8999-999999999992' };

/**
 * Avenant ACCEPTÉ du devis de départ : une plus-value (10 m² × 50 000) et une moins-value (1 × 100 000) → HT +400 000, TTC +472 000
 * (les montants sont posés tels que la base les aurait calculés : le faux serveur ne rejoue pas les triggers). Marché = 3 540 000 + 472 000.
 */
export async function seedAcceptedAmendment(request: APIRequestContext) {
  const post = (table: string, rows: unknown[]) => request.post(`${MOCK_URL}/__seed/${table}`, { data: rows });
  await post('amendments', [
    { id: AMENDMENT.id, tenant_id: IDS.tenant, quote_id: IDS.quote, number: 'AV-2026-0001', title: 'Terrasse en plus, peinture en moins', reason: 'Demande du client', status: 'accepted', currency: 'XOF', tva_rate: 18, issued_on: '2026-12-10', accepted_on: '2026-12-12', subtotal: 400000, tax_amount: 72000, total: 472000, created_by: IDS.user, created_at: NOW, updated_at: NOW },
  ]);
  const line = (id: string, position: number, label: string, unit: string, qty: number, unit_price: number, sign: 1 | -1) => ({
    id, tenant_id: IDS.tenant, amendment_id: AMENDMENT.id, position, label, unit, qty, unit_price, sign, base_item_id: null, pct: 0, note: null, done_on: null, qty_purchased: 0, qty_used: 0, created_at: NOW,
  });
  await post('amendment_items', [line(AMENDMENT.plus, 1, 'Dalle de terrasse', 'm²', 10, 50000, 1), line(AMENDMENT.minus, 2, 'Peinture des chambres', 'u', 1, 100000, -1)]);
}
