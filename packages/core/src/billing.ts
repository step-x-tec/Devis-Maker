/**
 * Facturation : tranches d'échéancier (acomptes, solde) d'un devis accepté, et encaissements.
 *
 * L'AUTORITÉ des montants est la base (`private.invoices_guard`, migration 0010) : ce module ne sert qu'à
 * PRÉVISUALISER une tranche avant l'enregistrement, à dériver l'état d'une facture et à totaliser. Le calcul de
 * `previewInvoice` doit rester identique à celui du trigger SQL (mêmes cas dans supabase/tests/invoices.sql).
 *
 * Arithmétique en centimes (entiers), arrondi « moitié vers le haut », comme PostgreSQL.
 */
import { z } from 'zod';

export const INVOICE_MODES = ['percent', 'fixed', 'balance'] as const;
export type InvoiceMode = (typeof INVOICE_MODES)[number];
export const INVOICE_MODE_LABEL: Record<InvoiceMode, string> = {
  percent: '% du devis',
  fixed: 'Montant fixe',
  balance: 'Solde',
};

export const PAYMENT_METHODS = ['cash', 'mobile_money', 'bank_transfer', 'cheque'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: 'Espèces',
  mobile_money: 'Mobile Money',
  bank_transfer: 'Virement bancaire',
  cheque: 'Chèque',
};
/** Opérateurs proposés pour Mobile Money (saisie libre possible) : l'enregistrement est manuel, sans connexion à l'opérateur. */
export const MOBILE_MONEY_PROVIDERS = ['Orange Money', 'MTN MoMo', 'Moov Money', 'Wave', 'T-Money', 'Flooz', 'Airtel Money', 'Free Money'] as const;
/** Intitulé de la référence selon le moyen de paiement. */
export const PAYMENT_REFERENCE_LABEL: Record<PaymentMethod, string> = {
  cash: 'Reçu / note (facultatif)',
  mobile_money: 'N° de transaction',
  bank_transfer: 'Référence du virement',
  cheque: 'N° de chèque',
};

const cents = (n: number): bigint => BigInt(Math.round(n * 100));
const money = (c: bigint): number => Number(c) / 100;
function divRound(n: bigint, d: bigint): bigint {
  return (n + d / 2n) / d; // valeurs positives uniquement
}

export interface InvoiceAmounts {
  total: number; // TTC
  net: number; // HT
  tax: number; // TVA
}

export interface PreviewInput {
  quoteTotal: number; // TTC du devis
  quoteTax: number; // TVA du devis
  mode: InvoiceMode;
  pct?: number | null;
  requested?: number | null;
  /** Autres tranches NON ANNULÉES du devis (hors le solde planifié, qui flotte), avec leur HT. */
  others: ReadonlyArray<{ total: number; net: number }>;
}

/**
 * Montants d'une tranche : % du devis TTC, montant TTC fixe, ou solde = reste exact (HT et TVA compris, pour que la somme
 * des factures retombe toujours sur le devis). Renvoie `null` si la tranche est impossible (rien à facturer, dépassement).
 */
export function previewInvoice(p: PreviewInput): InvoiceAmounts | null {
  const Q = cents(p.quoteTotal);
  const HT = Q - cents(p.quoteTax);
  const othersTotal = p.others.reduce((s, o) => s + cents(o.total), 0n);
  const othersNet = p.others.reduce((s, o) => s + cents(o.net), 0n);
  const remaining = Q - othersTotal;

  let total: bigint;
  if (p.mode === 'percent') {
    if (p.pct == null || !(p.pct > 0) || p.pct > 100) return null;
    total = divRound(Q * cents(p.pct), 10000n);
    // Arrondi : le dernier pourcentage (33,33 + 33,33 + 33,34) peut dépasser le reste d'UN centime : il est ramené au reste (comme le trigger SQL)
    if (total > remaining && total - remaining <= 1n) total = remaining;
  } else if (p.mode === 'fixed') {
    if (p.requested == null || !(p.requested > 0)) return null;
    total = cents(p.requested);
  } else {
    total = remaining > 0n ? remaining : 0n;
  }
  if (total <= 0n || total > remaining) return null;

  let net: bigint;
  if (p.mode === 'balance') {
    const rest = HT - othersNet;
    net = rest < 0n ? 0n : rest > total ? total : rest;
  } else {
    net = Q > 0n ? divRound(total * HT, Q) : 0n;
  }
  return { total: money(total), net: money(net), tax: money(total - net) };
}

export type InvoiceState = 'planned' | 'void' | 'unpaid' | 'partial' | 'paid' | 'overdue';
export const INVOICE_STATE_LABEL: Record<InvoiceState, string> = {
  planned: 'À émettre',
  void: 'Annulée',
  unpaid: 'À encaisser',
  partial: 'Partiellement payée',
  paid: 'Payée',
  overdue: 'En retard',
};

export interface InvoiceLike {
  status: 'planned' | 'issued' | 'void';
  total: number;
  paid: number;
  due_on: string | null;
}

/** État affiché d'une facture (dérivé : rien n'est stocké). `today` au format AAAA-MM-JJ. */
export function invoiceState(inv: InvoiceLike, today: string): InvoiceState {
  if (inv.status === 'planned') return 'planned';
  if (inv.status === 'void') return 'void';
  if (cents(inv.paid) >= cents(inv.total)) return 'paid';
  if (inv.due_on && inv.due_on < today) return 'overdue';
  return cents(inv.paid) > 0n ? 'partial' : 'unpaid';
}

export interface BillingSummary {
  /** Facturé (factures émises). */
  invoiced: number;
  /** Encaissé. */
  paid: number;
  /** Reste à encaisser sur les factures émises. */
  toCollect: number;
  /** Reste à facturer = devis − factures ÉMISES (une tranche planifiée n'est pas encore une facture : voir `planned`). */
  toInvoice: number;
  /** Prévu mais pas encore émis (tranches planifiées, solde compris). */
  planned: number;
  /** Part en retard (échéance dépassée, non soldée). */
  overdue: number;
}

export function summarizeBilling(quoteTotal: number, invoices: readonly (InvoiceLike & { id?: string })[], today: string): BillingSummary {
  let invoiced = 0n;
  let paid = 0n;
  let planned = 0n;
  let overdue = 0n;
  for (const i of invoices) {
    if (i.status === 'void') continue;
    if (i.status === 'planned') planned += cents(i.total);
    else {
      invoiced += cents(i.total);
      paid += cents(i.paid);
      if (invoiceState(i, today) === 'overdue') overdue += cents(i.total) - cents(i.paid);
    }
  }
  const toInvoice = cents(quoteTotal) - invoiced;
  return {
    invoiced: money(invoiced),
    paid: money(paid),
    toCollect: money(invoiced - paid),
    toInvoice: money(toInvoice > 0n ? toInvoice : 0n),
    planned: money(planned),
    overdue: money(overdue),
  };
}

// ----- Validation des saisies (messages français) -----
/** Deux décimales au plus : la base arrondit au centime, l'écran ne doit jamais afficher un autre montant que celui enregistré. */
const twoDecimals = (n: number) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6;
const NOT_A_NUMBER = 'Saisissez un nombre (ex. 30 ou 12 500).';
export const invoiceInputSchema = z
  .object({
    label: z.string().trim().min(1, 'Donnez un libellé à ce paiement (ex. Acompte à la commande).').max(120, '120 caractères maximum.'),
    mode: z.enum(INVOICE_MODES),
    pct: z.coerce
      .number({ error: NOT_A_NUMBER })
      .gt(0, 'Le pourcentage doit être supérieur à 0.')
      .max(100, 'Le pourcentage ne peut pas dépasser 100.')
      .refine(twoDecimals, 'Deux décimales au maximum.')
      .nullable()
      .default(null),
    requested: z.coerce
      .number({ error: NOT_A_NUMBER })
      .gt(0, 'Le montant doit être supérieur à 0.')
      .max(99_999_999_999, 'Montant trop grand.')
      .refine(twoDecimals, 'Deux décimales au maximum.')
      .nullable()
      .default(null),
    due_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide.').nullable().default(null),
  })
  .superRefine((v, ctx) => {
    if (v.mode === 'percent' && v.pct === null) ctx.addIssue({ code: 'custom', path: ['pct'], message: 'Indiquez le pourcentage.' });
    if (v.mode === 'fixed' && v.requested === null) ctx.addIssue({ code: 'custom', path: ['requested'], message: 'Indiquez le montant.' });
  })
  .transform((v) => ({
    ...v,
    pct: v.mode === 'percent' ? v.pct : null,
    requested: v.mode === 'fixed' ? v.requested : null,
  }));
export type InvoiceInput = z.output<typeof invoiceInputSchema>;

export const paymentInputSchema = z.object({
  paid_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide.'),
  method: z.enum(PAYMENT_METHODS, { message: 'Choisissez le moyen de paiement.' }),
  amount: z.coerce.number({ error: NOT_A_NUMBER }).gt(0, 'Le montant doit être supérieur à 0.').max(99_999_999_999, 'Montant trop grand.').refine(twoDecimals, 'Deux décimales au maximum.'),
  provider: z.string().trim().max(40, '40 caractères maximum.').nullable().default(null),
  reference: z.string().trim().max(120, '120 caractères maximum.').nullable().default(null),
});
export type PaymentInput = z.output<typeof paymentInputSchema>;
