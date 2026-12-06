/**
 * Document imprimable d'une FACTURE (acompte, situation ou solde d'un devis accepté).
 *
 * Les montants viennent de la base (`invoices.total/net/tax/paid`, calculés par les triggers) : rien n'est recalculé
 * ici, sauf des totaux de situation (somme de centimes). Le document est en français ; l'entreprise, le logo et la
 * couleur viennent du même profil que les devis. Fonction pure : testable sans navigateur.
 */
import { z } from 'zod';
import { PAYMENT_METHOD_LABEL, invoiceState, summarizeBilling, type InvoiceMode, type InvoiceState, type PaymentMethod } from '../billing';
import { formatDate, formatMoney } from '../money';
import { amountInWords } from './amount-words';

export interface InvoiceDocInput {
  invoice: { id: string; number: string | null; label: string; mode: InvoiceMode; pct: number | null; total: number; net: number; tax: number; paid: number; status: 'planned' | 'issued' | 'void'; issued_on: string | null; due_on: string | null; notes: string | null };
  /** Toutes les tranches du devis (la facture imprimée comprise). */
  siblings: ReadonlyArray<{ id: string; number: string | null; label: string; total: number; paid: number; status: 'planned' | 'issued' | 'void'; due_on: string | null }>;
  payments: ReadonlyArray<{ paid_on: string; method: string; amount: number; provider: string | null; reference: string | null }>;
  quote: { number: string; title: string; total: number; tva_rate: number; currency: string };
  today: string;
}

export interface InvoiceDoc {
  number: string;
  label: string;
  /** Ligne de désignation : « Acompte à la commande — Devis DEV-2026-0001 : titre ». */
  designation: string;
  basis: string;
  issuedOn: string;
  dueOn: string | null;
  currency: string;
  tvaRate: number;
  net: number;
  tax: number;
  total: number;
  paid: number;
  remaining: number;
  state: InvoiceState;
  amountWords: string;
  notes: string | null;
  payments: Array<{ date: string; method: string; amount: number }>;
  situation: {
    quoteTotal: number;
    rows: Array<{ number: string; label: string; total: number; current: boolean }>;
    invoiced: number;
    toInvoice: number;
  };
}

const cents = (n: number) => Math.round(n * 100);

/** Renvoie `null` si la facture n'est pas émise (une tranche planifiée ou annulée ne s'imprime pas). */
export function buildInvoiceDoc(src: InvoiceDocInput): InvoiceDoc | null {
  const { invoice: inv, quote } = src;
  if (inv.status !== 'issued' || !inv.number || !inv.issued_on) return null;

  const basis =
    inv.mode === 'percent' && inv.pct !== null
      ? `${inv.pct.toLocaleString('fr-FR')} % du devis`
      : inv.mode === 'balance'
        ? 'Solde du devis'
        : 'Montant convenu';

  const issued = src.siblings.filter((s) => s.status === 'issued');
  const summary = summarizeBilling(quote.total, src.siblings.map((s) => ({ status: s.status, total: s.total, paid: s.paid, due_on: s.due_on })), src.today);
  const remaining = Math.max(0, (cents(inv.total) - cents(inv.paid)) / 100);

  return {
    number: inv.number,
    label: inv.label,
    designation: `${inv.label} — Devis ${quote.number} : ${quote.title}`,
    basis,
    issuedOn: inv.issued_on,
    dueOn: inv.due_on,
    currency: quote.currency,
    tvaRate: quote.tva_rate,
    net: inv.net,
    tax: inv.tax,
    total: inv.total,
    paid: inv.paid,
    remaining,
    state: invoiceState(inv, src.today),
    amountWords: amountInWords(inv.total, quote.currency, 'fr'),
    notes: inv.notes?.trim() || null,
    payments: src.payments.map((p) => ({
      date: p.paid_on,
      method: `${PAYMENT_METHOD_LABEL[p.method as PaymentMethod] ?? p.method}${p.provider ? ` (${p.provider})` : ''}${p.reference ? ` · ${p.reference}` : ''}`,
      amount: p.amount,
    })),
    situation: {
      quoteTotal: quote.total,
      rows: issued.map((s) => ({ number: s.number ?? s.label, label: s.label, total: s.total, current: s.id === inv.id })),
      invoiced: summary.invoiced,
      toInvoice: summary.toInvoice,
    },
  };
}

export const invoiceFormat = (currency: string) => ({
  money: (n: number) => formatMoney(n, currency, 'fr-FR'),
  date: (s: string | null) => formatDate(s, 'fr-FR'),
});

/* ───────────── Instantané de l'émetteur et du client (figé à l'émission par le trigger SQL) ───────────── */
const text = z.string().nullable().optional().transform((v) => v ?? null);
const issuerSchema = z.object({
  name: text,
  legal_name: text,
  tagline: text,
  address: text,
  phone: text,
  email: text,
  website: text,
  tax_id: text,
  registration_no: text,
  payment_info: text,
  footer_text: text,
});
const recipientSchema = z.object({ name: z.string().min(1), address: text, phone: text, email: text, tax_id: text });

export type IssuerSnapshot = z.output<typeof issuerSchema>;
export type RecipientSnapshot = z.output<typeof recipientSchema>;

/** Lit l'instantané enregistré à l'émission ; `null` s'il est absent ou illisible (on retombe alors sur les données actuelles). */
export function parseIssuer(v: unknown): IssuerSnapshot | null {
  const r = issuerSchema.safeParse(v);
  return r.success ? r.data : null;
}
export function parseRecipient(v: unknown): RecipientSnapshot | null {
  const r = recipientSchema.safeParse(v);
  return r.success ? r.data : null;
}
