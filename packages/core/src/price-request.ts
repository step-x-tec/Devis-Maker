/**
 * Demande de prix à un fournisseur (migration 0015) : logique pure, sans accès aux données.
 * Le fournisseur répond sans compte, par un lien secret ; ses prix reviennent dans le devis (marge optionnelle).
 */
import { z } from 'zod';

export type PriceRequestStatus = 'open' | 'submitted' | 'applied' | 'revoked';
/** État affiché : « open » dont le lien a expiré devient « expired » (la base ne change pas toute seule). */
export type PriceRequestState = PriceRequestStatus | 'expired';

export const PRICE_REQUEST_STATE_LABEL: Record<PriceRequestState, string> = {
  open: 'En attente de réponse',
  expired: 'Lien expiré',
  submitted: 'Réponse reçue',
  applied: 'Prix appliqués au devis',
  revoked: 'Révoquée',
};

export function priceRequestState(r: { status: PriceRequestStatus; expires_at: string }, now: Date = new Date()): PriceRequestState {
  if (r.status === 'open' && new Date(r.expires_at).getTime() <= now.getTime()) return 'expired';
  return r.status;
}

/** Jeton : 64 caractères hexadécimaux (244 bits aléatoires, générés par la base). */
export const PRICE_TOKEN_RE = /^[0-9a-f]{64}$/;

export const MAX_REQUEST_LINES = 500;
export const MAX_MARKUP_PCT = 1000;

/** Lien à donner au fournisseur. Le jeton est dans le chemin ; la page ne le renvoie jamais ailleurs (Referrer-Policy). */
export function priceRequestLink(origin: string, token: string): string {
  return `${origin.replace(/\/+$/, '')}/prix/${token}`;
}

/** Message prêt à envoyer (WhatsApp, SMS, e-mail) : aucun prix, aucun nom de client. */
export function priceRequestMessage(opts: { company: string; supplier: string; title: string; link: string; expiresOn: string }): string {
  return [
    `Bonjour ${opts.supplier},`,
    '',
    `${opts.company} vous demande vos prix pour : ${opts.title}.`,
    'Ouvrez ce lien, indiquez votre prix unitaire pour chaque ligne puis validez (aucun compte à créer) :',
    opts.link,
    '',
    `Lien valable jusqu'au ${opts.expiresOn}.`,
  ].join('\n');
}

/**
 * Saisie d'un prix (« 12 500 », « 12500,5 »…). `null` = champ vide (ligne laissée sans prix),
 * `'invalid'` = à corriger (non numérique, nul, négatif ou plus de 2 décimales).
 */
export function parseSupplierPrice(input: string): number | null | 'invalid' {
  const s = input.replace(/[\s  ]/g, '').replace(',', '.');
  if (s === '') return null;
  if (!/^[0-9]{1,12}(\.[0-9]{1,2})?$/.test(s)) return 'invalid';
  const n = Number(s);
  return n > 0 ? n : 'invalid';
}

/**
 * Prix du fournisseur + marge, arrondi au centime. IDENTIQUE à `private.rfq_apply` (SQL : round(prix × (1 + marge / 100), 2),
 * arrondi « loin de zéro »). Calcul en entiers (BigInt) : aucune erreur de virgule flottante.
 */
export function applyMarkup(price: number, markupPct: number): number {
  const cents = BigInt(Math.round(price * 100));
  const pct100 = BigInt(Math.round(markupPct * 100)); // la marge a 2 décimales au plus
  const num = cents * (10000n + pct100);
  const q = (num + 5000n) / 10000n; // demi vers le haut (valeurs positives)
  return Number(q) / 100;
}

/** Marge saisie (« 10 », « 12,5 ») : `null` si invalide. */
export function parseMarkup(input: string): number | null {
  const s = input.replace(/\s/g, '').replace(',', '.');
  if (s === '') return 0;
  if (!/^[0-9]{1,4}(\.[0-9]{1,2})?$/.test(s)) return null;
  const n = Number(s);
  return n <= MAX_MARKUP_PCT ? n : null;
}

/** Lignes proposées d'office : les articles (pas la main d'œuvre) sans prix encore saisi. */
export function defaultRequestLineIds(items: ReadonlyArray<{ id: string; kind?: string | null; unit_price: number | string }>): string[] {
  const articles = items.filter((i) => (i.kind ?? 'article') === 'article');
  const unpriced = articles.filter((i) => Number(i.unit_price) === 0);
  return (unpriced.length > 0 ? unpriced : articles).map((i) => i.id);
}

// ---- Ce que voit le fournisseur (réponse de rfq_get) -------------------------------------------------------------
const num = z.union([z.number(), z.string()]).transform((v) => Number(v));
const company = z.object({ name: z.string().nullable(), phone: z.string().nullable().optional(), email: z.string().nullable().optional() });
export const rfqViewSchema = z.discriminatedUnion('state', [
  z.object({ state: z.literal('revoked'), company }),
  z.object({ state: z.literal('expired'), company }),
  z.object({
    state: z.enum(['open', 'submitted']),
    company,
    title: z.string(),
    supplier: z.string(),
    note: z.string().nullable(),
    currency: z.string(),
    expires_at: z.string(),
    responder_name: z.string().nullable().optional(),
    responder_comment: z.string().nullable().optional(),
    offer_valid_until: z.string().nullable().optional(),
    lines: z.array(
      z.object({
        id: z.string(),
        label: z.string(),
        unit: z.string(),
        qty: num,
        price: z.union([z.number(), z.string(), z.null()]).transform((v) => (v === null ? null : Number(v))),
        note: z.string().nullable(),
      }),
    ),
  }),
]);
export type RfqView = z.output<typeof rfqViewSchema>;
export type RfqOpenView = Extract<RfqView, { state: 'open' | 'submitted' }>;

export interface RfqAnswerInput {
  id: string;
  price: string;
  note: string;
}

/** Réponse à envoyer à `rfq_submit`, ou les erreurs par ligne. Au moins un prix est exigé. */
export function buildRfqAnswer(inputs: readonly RfqAnswerInput[]): { ok: true; prices: Array<{ id: string; price: number | null; note: string }> } | { ok: false; errors: Record<string, string>; form?: string } {
  const errors: Record<string, string> = {};
  const prices: Array<{ id: string; price: number | null; note: string }> = [];
  let count = 0;
  for (const i of inputs) {
    const p = parseSupplierPrice(i.price);
    if (p === 'invalid') {
      errors[i.id] = 'Prix invalide : chiffres seulement, 2 décimales au plus.';
      continue;
    }
    if (i.note.trim().length > 300) {
      errors[i.id] = 'Note trop longue (300 caractères au plus).';
      continue;
    }
    if (p !== null) count++;
    prices.push({ id: i.id, price: p, note: i.note.trim() });
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  if (count === 0) return { ok: false, errors: {}, form: 'Indiquez au moins un prix.' };
  return { ok: true, prices };
}
