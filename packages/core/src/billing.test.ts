import { describe, expect, it } from 'vitest';
import { invoiceInputSchema, invoiceState, paymentInputSchema, previewInvoice, summarizeBilling } from './index';

// Mêmes cas que supabase/tests/invoices.sql : devis 1 000 000 HT + TVA 18 % = 1 180 000 TTC (TVA 180 000).
const Q = { quoteTotal: 1_180_000, quoteTax: 180_000 };

describe('previewInvoice (miroir du trigger SQL)', () => {
  it('30 % du devis TTC', () => {
    expect(previewInvoice({ ...Q, mode: 'percent', pct: 30, others: [] })).toEqual({ total: 354_000, net: 300_000, tax: 54_000 });
  });
  it('montant fixe : HT/TVA au prorata', () => {
    expect(previewInvoice({ ...Q, mode: 'fixed', requested: 200_000, others: [] })).toEqual({ total: 200_000, net: 169_491.53, tax: 30_508.47 });
  });
  it('solde = reste exact, et la somme retombe sur le devis (TTC, HT, TVA)', () => {
    const a = previewInvoice({ ...Q, mode: 'percent', pct: 30, others: [] })!;
    const b = previewInvoice({ ...Q, mode: 'fixed', requested: 200_000, others: [a] })!;
    const s = previewInvoice({ ...Q, mode: 'balance', others: [a, b] })!;
    expect(s.total).toBe(626_000);
    expect(a.total + b.total + s.total).toBe(1_180_000);
    expect(Math.round((a.net + b.net + s.net) * 100)).toBe(100_000_000);
    expect(Math.round((a.tax + b.tax + s.tax) * 100)).toBe(18_000_000);
  });
  it('33,33 + 33,33 + 33,34 % d\'un devis à centimes : le dernier est ramené au reste (comme le trigger SQL)', () => {
    const C = { quoteTotal: 145_679.26, quoteTax: 22_222.26 };
    const a = previewInvoice({ ...C, mode: 'percent', pct: 33.33, others: [] })!;
    const b = previewInvoice({ ...C, mode: 'percent', pct: 33.33, others: [a] })!;
    const c = previewInvoice({ ...C, mode: 'percent', pct: 33.34, others: [a, b] })!;
    expect(a.total).toBe(48_554.9);
    expect(Math.round((a.total + b.total + c.total) * 100)).toBe(14_567_926);
    // un vrai dépassement (2 centimes) reste refusé
    expect(previewInvoice({ ...C, mode: 'fixed', requested: 0.02, others: [a, b, c] })).toBeNull();
  });
  it('refus : dépassement, rien à facturer, valeurs invalides', () => {
    expect(previewInvoice({ ...Q, mode: 'fixed', requested: 1_180_000.01, others: [] })).toBeNull();
    expect(previewInvoice({ ...Q, mode: 'balance', others: [{ total: 1_180_000, net: 1_000_000 }] })).toBeNull();
    expect(previewInvoice({ ...Q, mode: 'percent', pct: 0, others: [] })).toBeNull();
    expect(previewInvoice({ ...Q, mode: 'percent', pct: 100.5, others: [] })).toBeNull();
    expect(previewInvoice({ ...Q, mode: 'fixed', requested: -5, others: [] })).toBeNull();
    expect(previewInvoice({ quoteTotal: 0, quoteTax: 0, mode: 'percent', pct: 10, others: [] })).toBeNull();
  });
  it('sans TVA : tout est HT', () => {
    expect(previewInvoice({ quoteTotal: 500_000, quoteTax: 0, mode: 'percent', pct: 40, others: [] })).toEqual({ total: 200_000, net: 200_000, tax: 0 });
  });
});

describe('état et totaux', () => {
  const today = '2026-12-05';
  it('invoiceState', () => {
    expect(invoiceState({ status: 'planned', total: 10, paid: 0, due_on: null }, today)).toBe('planned');
    expect(invoiceState({ status: 'void', total: 10, paid: 0, due_on: null }, today)).toBe('void');
    expect(invoiceState({ status: 'issued', total: 10, paid: 10, due_on: '2026-01-01' }, today)).toBe('paid');
    expect(invoiceState({ status: 'issued', total: 10, paid: 4, due_on: '2026-12-04' }, today)).toBe('overdue');
    expect(invoiceState({ status: 'issued', total: 10, paid: 4, due_on: '2026-12-05' }, today)).toBe('partial');
    expect(invoiceState({ status: 'issued', total: 10, paid: 0, due_on: null }, today)).toBe('unpaid');
  });
  it('summarizeBilling', () => {
    const s = summarizeBilling(1_180_000, [
      { status: 'issued', total: 236_000, paid: 100_000, due_on: '2026-12-01' },
      { status: 'issued', total: 200_000, paid: 200_000, due_on: null },
      { status: 'void', total: 50_000, paid: 0, due_on: null },
      { status: 'planned', total: 744_000, paid: 0, due_on: null },
    ], today);
    expect(s).toEqual({ invoiced: 436_000, paid: 300_000, toCollect: 136_000, toInvoice: 744_000, planned: 744_000, overdue: 136_000 });
  });
});

describe('validation des saisies', () => {
  it('tranche : champs inutiles ignorés, messages en français', () => {
    expect(invoiceInputSchema.parse({ label: ' Acompte ', mode: 'percent', pct: '30', requested: '5' })).toMatchObject({ label: 'Acompte', mode: 'percent', pct: 30, requested: null });
    const bad = invoiceInputSchema.safeParse({ label: '', mode: 'fixed', requested: null });
    expect(bad.success).toBe(false);
    expect(invoiceInputSchema.safeParse({ label: 'x', mode: 'percent', pct: 120 }).success).toBe(false);
    expect(invoiceInputSchema.safeParse({ label: 'x', mode: 'balance' }).success).toBe(true);
  });
  it('paiement', () => {
    expect(paymentInputSchema.safeParse({ paid_on: '2026-12-05', method: 'carte', amount: 10 }).success).toBe(false);
    expect(paymentInputSchema.safeParse({ paid_on: '2026-12-05', method: 'cash', amount: 0 }).success).toBe(false);
    expect(paymentInputSchema.parse({ paid_on: '2026-12-05', method: 'mobile_money', amount: '25000', provider: 'Wave' })).toMatchObject({ amount: 25000, provider: 'Wave', reference: null });
  });
});

describe('saisies : messages français et deux décimales', () => {
  const msg = (r: { success: boolean; error?: { issues: Array<{ message: string }> } }) => (r.success ? null : r.error!.issues[0]!.message);
  it('« 30% » ou « 12 000 F » : message clair, pas de « Invalid input »', () => {
    expect(msg(invoiceInputSchema.safeParse({ label: 'A', mode: 'percent', pct: Number('30%') }))).toBe('Saisissez un nombre (ex. 30 ou 12 500).');
    expect(msg(paymentInputSchema.safeParse({ paid_on: '2026-12-01', method: 'cash', amount: Number('12 000 F') }))).toBe('Saisissez un nombre (ex. 30 ou 12 500).');
  });
  it('refuse plus de deux décimales (la base arrondit au centime)', () => {
    expect(msg(invoiceInputSchema.safeParse({ label: 'A', mode: 'fixed', requested: 1.005 }))).toBe('Deux décimales au maximum.');
    expect(msg(invoiceInputSchema.safeParse({ label: 'A', mode: 'percent', pct: 33.333 }))).toBe('Deux décimales au maximum.');
    expect(msg(paymentInputSchema.safeParse({ paid_on: '2026-12-01', method: 'cash', amount: 0.004 }))).toBe('Deux décimales au maximum.');
    expect(invoiceInputSchema.safeParse({ label: 'A', mode: 'fixed', requested: 12_500.5 }).success).toBe(true);
    expect(paymentInputSchema.safeParse({ paid_on: '2026-12-01', method: 'cash', amount: 1234.56 }).success).toBe(true);
  });
});
