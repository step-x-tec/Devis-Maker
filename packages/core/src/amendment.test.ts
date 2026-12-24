import { describe, expect, it } from 'vitest';
import {
  amendmentLineAmount,
  amendmentLineSchema,
  amendmentSchema,
  canMoveAmendment,
  computeAmendmentTotals,
  friendlyError,
  invoicedTotal,
  marketStaysAboveInvoiced,
  marketTotals,
  previewInvoice,
} from './index';

// Mêmes cas que supabase/tests/amendments.sql (le trigger SQL et ce module doivent rester identiques)
describe('computeAmendmentTotals — miroir de private.amendments_guard', () => {
  it('une plus-value : 500 000 HT + 18 % = 590 000', () => {
    expect(computeAmendmentTotals([{ qty: 1, unit_price: 500000, sign: 1 }], 18)).toEqual({ subtotal: 500000, tax_amount: 90000, total: 590000 });
  });
  it('plus et moins-value : arrondi par ligne puis TVA', () => {
    const lines = [
      { qty: 1, unit_price: 500000, sign: 1 as const },
      { qty: 2.5, unit_price: 10000.01, sign: -1 as const }, // 25 000,025 → 25 000,03
    ];
    expect(amendmentLineAmount(lines[1]!)).toBe(-25000.03);
    expect(computeAmendmentTotals(lines, 18)).toEqual({ subtotal: 474999.97, tax_amount: 85499.99, total: 560499.96 });
  });
  it('ligne modifiée : 500 000 − 10 000,01', () => {
    expect(
      computeAmendmentTotals([{ qty: 1, unit_price: 500000, sign: 1 }, { qty: 1, unit_price: 10000.01, sign: -1 }], 18),
    ).toEqual({ subtotal: 489999.99, tax_amount: 88200, total: 578199.99 });
  });
  it('moins-value seule : TVA arrondie moitié vers l’extérieur (−18 000,045 → −18 000,05)', () => {
    expect(computeAmendmentTotals([{ qty: 1, unit_price: 100000.25, sign: -1 }], 18)).toEqual({
      subtotal: -100000.25,
      tax_amount: -18000.05,
      total: -118000.3,
    });
  });
  it('plus-value au demi-centime : 18 000,045 → 18 000,05', () => {
    expect(computeAmendmentTotals([{ qty: 1, unit_price: 100000.25, sign: 1 }], 18).tax_amount).toBe(18000.05);
  });
  it('aucune ligne ou TVA nulle', () => {
    expect(computeAmendmentTotals([], 18)).toEqual({ subtotal: 0, tax_amount: 0, total: 0 });
    expect(computeAmendmentTotals([{ qty: 3, unit_price: 100, sign: -1 }], 0)).toEqual({ subtotal: -300, tax_amount: 0, total: -300 });
  });
  it('valeurs invalides = 0 (jamais NaN)', () => {
    expect(computeAmendmentTotals([{ qty: Number.NaN, unit_price: 10, sign: 1 }], 18).total).toBe(0);
  });
});

describe('marketTotals — miroir de private.market_totals', () => {
  const quote = { total: 1180000, tax_amount: 180000 };
  it('devis + avenants acceptés seulement', () => {
    const m = marketTotals(quote, [
      { status: 'accepted', total: 560499.96, tax_amount: 85499.99 },
      { status: 'draft', total: 999999, tax_amount: 1 },
      { status: 'void', total: 5, tax_amount: 1 },
      { status: 'rejected', total: 7, tax_amount: 1 },
    ]);
    expect(m).toEqual({ total: 1740499.96, tax: 265499.99, net: 1474999.97 });
  });
  it('une moins-value acceptée réduit le marché', () => {
    expect(marketTotals(quote, [{ status: 'accepted', total: -118000.3, tax_amount: -18000.05 }]).total).toBe(1061999.7);
  });
  it('plafond de facturation : une tranche de 1 700 000 passe avec l’avenant, pas sans', () => {
    const base = { mode: 'fixed' as const, requested: 1700000, others: [] };
    expect(previewInvoice({ ...base, quoteTotal: quote.total, quoteTax: quote.tax_amount })).toBeNull();
    const m = marketTotals(quote, [{ status: 'accepted', total: 560499.96, tax_amount: 85499.99 }]);
    expect(previewInvoice({ ...base, quoteTotal: m.total, quoteTax: m.tax })?.total).toBe(1700000);
  });
  it('pourcentage sur le marché : 10 % de 1 622 499,66', () => {
    const m = marketTotals(quote, [
      { status: 'accepted', total: 560499.96, tax_amount: 85499.99 },
      { status: 'accepted', total: -118000.3, tax_amount: -18000.05 },
    ]);
    expect(m.total).toBe(1622499.66);
    expect(previewInvoice({ mode: 'percent', pct: 10, quoteTotal: m.total, quoteTax: m.tax, others: [] })?.total).toBe(162249.97);
  });
});

describe('garde « jamais sous le facturé »', () => {
  const quote = { total: 1180000, tax_amount: 180000 };
  const list = [
    { id: 'a1', status: 'accepted' as const, total: 560499.96, tax_amount: 85499.99 },
    { id: 'a2', status: 'draft' as const, total: -118000.3, tax_amount: -18000.05 },
  ];
  it('facturé = hors annulées et hors solde planifié', () => {
    expect(
      invoicedTotal([
        { total: 1000000, status: 'planned', mode: 'fixed' },
        { total: 640499.96, status: 'planned', mode: 'balance' },
        { total: 5, status: 'void', mode: 'fixed' },
        { total: 100000, status: 'issued', mode: 'percent' },
      ]),
    ).toBe(1100000);
  });
  it('accepter la moins-value sous 1 700 000 facturés est refusé, sous 1 000 000 non', () => {
    expect(marketStaysAboveInvoiced(quote, list, 'a2', 'accept', 1700000)).toBe(false);
    expect(marketStaysAboveInvoiced(quote, list, 'a2', 'accept', 1000000)).toBe(true);
  });
  it('annuler la plus-value sous 1 100 000 facturés est refusé', () => {
    const l = [{ ...list[0]! }, { ...list[1]!, status: 'accepted' as const }];
    expect(marketStaysAboveInvoiced(quote, l, 'a1', 'void', 1100000)).toBe(false);
    expect(marketStaysAboveInvoiced(quote, l, 'a2', 'void', 1100000)).toBe(true);
  });
});

describe('états et validation', () => {
  it('transitions identiques au trigger', () => {
    expect(canMoveAmendment('draft', 'accepted')).toBe(true);
    expect(canMoveAmendment('draft', 'rejected')).toBe(true);
    expect(canMoveAmendment('rejected', 'draft')).toBe(true);
    expect(canMoveAmendment('accepted', 'void')).toBe(true);
    expect(canMoveAmendment('draft', 'void')).toBe(false);
    expect(canMoveAmendment('rejected', 'accepted')).toBe(false);
    expect(canMoveAmendment('accepted', 'draft')).toBe(false);
    expect(canMoveAmendment('void', 'draft')).toBe(false);
  });
  it('schéma d’avenant : titre obligatoire, motif vide = null', () => {
    expect(amendmentSchema.safeParse({ title: ' ', issued_on: '2026-12-24' }).success).toBe(false);
    expect(amendmentSchema.parse({ title: ' Terrasse ', reason: '  ', issued_on: '2026-12-24' })).toEqual({ title: 'Terrasse', reason: null, issued_on: '2026-12-24' });
  });
  it('schéma de ligne : ligne du devis seulement pour une moins-value', () => {
    const id = '11111111-1111-4111-8111-111111111111';
    expect(amendmentLineSchema.safeParse({ label: 'x', qty: 1, unit_price: 1, sign: 1, base_item_id: id }).success).toBe(false);
    expect(amendmentLineSchema.safeParse({ label: 'x', qty: 1, unit_price: 1, sign: -1, base_item_id: id }).success).toBe(true);
    expect(amendmentLineSchema.safeParse({ label: 'x', qty: -1, unit_price: 1, sign: 1 }).success).toBe(false);
  });
  it('messages d’erreur en français', () => {
    expect(friendlyError(new Error('amendment_below_invoiced'))).toMatch(/déjà facturé/);
    expect(friendlyError(new Error('amendment_locked'))).toMatch(/brouillon/);
    expect(friendlyError(new Error('invoice_exceeds_quote'))).toMatch(/marché/);
  });
});

import { amendmentToPrintSource, buildPrintDoc } from './index';

describe('impression d’un avenant', () => {
  const base = {
    amendment: { number: 'AV-2026-0002', title: 'Suppression du carrelage', reason: 'Demande du client', issued_on: '2026-12-24', currency: 'XOF', tva_rate: 18, subtotal: -100000.25, tax_amount: -18000.05, total: -118000.3 },
    items: [{ id: 's3', label: 'Carrelage non posé', unit: 'm²', qty: 1, unit_price: 100000.25, sign: -1 as const, position: 1 }],
    quoteNumber: 'DEV-2026-0007',
    marketTotal: 1061999.7,
  };
  const src = amendmentToPrintSource(base, { lang: 'fr', tenantName: 'Alice BTP', style: null, client: null });
  const doc = buildPrintDoc(src);
  it('titre « Avenant », montants signés, lignes en moins-value', () => {
    expect(doc.kind).toBe('amendment');
    expect(doc.L.quote).toBe('Avenant');
    expect(doc.quote.number).toBe('AV-2026-0002');
    expect(doc.quote.title).toBe('Avenant au devis DEV-2026-0007 — Suppression du carrelage');
    expect(doc.lines[0]).toMatchObject({ label: 'Moins-value — Carrelage non posé', unitPrice: -100000.25, total: -100000.25 });
    expect(doc.totals).toMatchObject({ subtotal: -100000.25, tax: -18000.05, total: -118000.3, discount: 0 });
  });
  it('montant en lettres d’un total négatif : « Moins … »', () => {
    expect(doc.amountWords.startsWith('Moins ')).toBe(true);
    expect(doc.amountWords).toMatch(/cent dix-huit mille/);
  });
  it('rappel du marché sous le document', () => {
    expect(doc.notice).toMatch(/Montant du marché après cet avenant/);
    expect(doc.notice).toMatch(/DEV-2026-0007/);
  });
  it('plus-value et anglais', () => {
    const d = buildPrintDoc(
      amendmentToPrintSource(
        { ...base, amendment: { ...base.amendment, subtotal: 500000, tax_amount: 90000, total: 590000 }, items: [{ id: 's1', label: 'Slab', unit: 'u', qty: 1, unit_price: 500000, sign: 1, position: 1 }] },
        { lang: 'en', tenantName: 'Alice BTP', style: null, client: null },
      ),
    );
    expect(d.L.quote).toBe('Amendment');
    expect(d.lines[0]!.total).toBe(500000);
    expect(d.amountWords.startsWith('Minus')).toBe(false);
  });
});
