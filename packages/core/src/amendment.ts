/**
 * Avenants au devis accepté (migration 0021) : document séparé, plus-values et moins-values.
 *
 * `computeAmendmentTotals` est le miroir EXACT du trigger SQL `private.amendments_guard` (mêmes cas dans
 * `supabase/tests/amendments.sql` et `amendment.test.ts`) : la base reste l'autorité, ce module sert à afficher
 * le total pendant la saisie. Arithmétique en centimes ; arrondi « moitié vers l'extérieur » comme `round(numeric, 2)`
 * de PostgreSQL (valeurs négatives comprises : −18 000,045 → −18 000,05).
 *
 * Marché = devis + avenants ACCEPTÉS (`marketTotals`, miroir de `private.market_totals`) : c'est le plafond de facturation.
 */
import { z } from 'zod';

export const AMENDMENT_STATUSES = ['draft', 'accepted', 'rejected', 'void'] as const;
export type AmendmentStatus = (typeof AMENDMENT_STATUSES)[number];
export const AMENDMENT_STATUS_LABEL: Record<AmendmentStatus, string> = {
  draft: 'Brouillon',
  accepted: 'Accepté',
  rejected: 'Refusé',
  void: 'Annulé',
};

/** Transitions permises (miroir de `private.amendments_guard`). */
const TRANSITIONS: Record<AmendmentStatus, readonly AmendmentStatus[]> = {
  draft: ['accepted', 'rejected'],
  rejected: ['draft'],
  accepted: ['void'],
  void: [],
};
export const canMoveAmendment = (from: AmendmentStatus, to: AmendmentStatus): boolean => from === to || TRANSITIONS[from].includes(to);

/** Seul un brouillon se modifie ; seuls un brouillon et un refusé se suppriment (policy `amendments_delete`). */
export const isAmendmentEditable = (s: AmendmentStatus): boolean => s === 'draft';
export const isAmendmentDeletable = (s: AmendmentStatus): boolean => s === 'draft' || s === 'rejected';

export type AmendmentSign = 1 | -1;
export interface AmendmentLineInput {
  qty: number; // numeric(12,3)
  unit_price: number; // numeric(14,2)
  sign: AmendmentSign; // 1 = plus-value, −1 = moins-value
}
export interface AmendmentTotals {
  subtotal: number; // HT signé
  tax_amount: number; // TVA signée
  total: number; // TTC signé
}

const toCents = (n: number): bigint => BigInt(Math.round(n * 100));
const toMilli = (n: number): bigint => BigInt(Math.round(n * 1000));
const fromCents = (c: bigint): number => Number(c) / 100;
const abs = (n: bigint): bigint => (n < 0n ? -n : n);
/** Division entière arrondie à l'unité la plus proche, moitié vers l'extérieur (`round` de PostgreSQL). */
function divRoundAway(n: bigint, d: bigint): bigint {
  const q = (abs(n) * 2n + d) / (d * 2n);
  return n < 0n ? -q : q;
}

const lineCents = (l: AmendmentLineInput): bigint => {
  const raw = divRoundAway(toMilli(Number.isFinite(l.qty) ? l.qty : 0) * toCents(Number.isFinite(l.unit_price) ? l.unit_price : 0), 1000n);
  return l.sign === -1 ? -raw : raw;
};

/** Montant HT signé d'une ligne (qté × prix, arrondi au centime, négatif pour une moins-value). */
export const amendmentLineAmount = (l: AmendmentLineInput): number => fromCents(lineCents(l));

export function computeAmendmentTotals(lines: readonly AmendmentLineInput[], tvaRate: number): AmendmentTotals {
  const sub = lines.reduce((s, l) => s + lineCents(l), 0n);
  const rate = Number.isFinite(tvaRate) && tvaRate > 0 ? toCents(tvaRate) : 0n; // centièmes de %
  const tax = divRoundAway(sub * rate, 10000n);
  return { subtotal: fromCents(sub), tax_amount: fromCents(tax), total: fromCents(sub + tax) };
}

export interface MarketAmendment {
  status: AmendmentStatus;
  total: number;
  tax_amount: number;
}
export interface MarketTotals {
  total: number; // TTC du marché
  tax: number; // TVA du marché
  net: number; // HT du marché
}

/** Marché = devis + avenants acceptés (plus-values et moins-values). Plafond de facturation. */
export function marketTotals(quote: { total: number; tax_amount: number }, amendments: readonly MarketAmendment[]): MarketTotals {
  let total = toCents(quote.total);
  let tax = toCents(quote.tax_amount);
  for (const a of amendments) {
    if (a.status !== 'accepted') continue;
    total += toCents(a.total);
    tax += toCents(a.tax_amount);
  }
  return { total: fromCents(total), tax: fromCents(tax), net: fromCents(total - tax) };
}

/** Faux si accepter/annuler cet avenant ferait passer le marché sous le déjà facturé (`amendment_below_invoiced`). */
export function marketStaysAboveInvoiced(
  quote: { total: number; tax_amount: number },
  amendments: ReadonlyArray<MarketAmendment & { id: string }>,
  id: string,
  action: 'accept' | 'void',
  invoiced: number,
): boolean {
  const others = amendments.filter((a) => a.id !== id);
  const self = amendments.find((a) => a.id === id);
  const withSelf = action === 'accept' && self ? [...others, { ...self, status: 'accepted' as const }] : others;
  return toCents(marketTotals(quote, withSelf).total) >= toCents(invoiced);
}

/** Total déjà réservé par les factures : non annulées, sans le solde PLANIFIÉ (reste flottant). */
export function invoicedTotal(invoices: ReadonlyArray<{ total: number; status: string; mode: string }>): number {
  let t = 0n;
  for (const i of invoices) {
    if (i.status === 'void' || (i.mode === 'balance' && i.status === 'planned')) continue;
    t += toCents(i.total);
  }
  return fromCents(t);
}

/** Numéro affiché d'une ligne « moins-value » ou « plus-value ». */
export const AMENDMENT_SIGN_LABEL: Record<'1' | '-1', string> = { '1': 'Plus-value', '-1': 'Moins-value' };

const emptyToNull = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v);
const validDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide')
  .refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && s >= '2000-01-01', 'Date invalide');

/** Mêmes bornes que les contraintes SQL de `amendments`. */
export const amendmentSchema = z.object({
  title: z.string().trim().min(1, 'Donnez un titre à l’avenant').max(200, 'Au plus 200 caractères'),
  reason: z.preprocess(emptyToNull, z.string().trim().max(2000, 'Au plus 2000 caractères').nullable()).default(null),
  issued_on: validDate,
});
export type AmendmentInput = z.output<typeof amendmentSchema>;

/** Mêmes bornes que les contraintes SQL de `amendment_items`. */
export const amendmentLineSchema = z
  .object({
    label: z.string().trim().min(1, 'Décrivez la ligne').max(300, 'Au plus 300 caractères'),
    unit: z.string().trim().max(20, 'Au plus 20 caractères').default('u'),
    qty: z.coerce.number({ error: 'Quantité invalide' }).min(0, 'Quantité ≥ 0').max(999_999_999, 'Quantité trop grande'),
    unit_price: z.coerce.number({ error: 'Prix invalide' }).min(0, 'Prix ≥ 0').max(99_999_999_999, 'Prix trop grand'),
    sign: z.union([z.literal(1), z.literal(-1)]),
    base_item_id: z.string().uuid().nullable().default(null),
  })
  .refine((l) => l.base_item_id == null || l.sign === -1, { message: 'Une ligne du devis ne se lie qu’à une moins-value', path: ['base_item_id'] });
export type AmendmentLineValues = z.output<typeof amendmentLineSchema>;
