import { describe, expect, it } from 'vitest';
import { buildInvoiceDoc, parseIssuer, parseRecipient, type InvoiceDocInput } from './invoice';

// Devis 1 000 000 HT + 18 % = 1 180 000 TTC : acompte 30 % (354 000 TTC) payé 100 000, puis solde planifié
const base = (over: Partial<InvoiceDocInput['invoice']> = {}): InvoiceDocInput => ({
  invoice: { id: 'a', number: 'FAC-2026-0001', label: 'Acompte à la commande', mode: 'percent', pct: 30, total: 354000, net: 300000, tax: 54000, paid: 100000, status: 'issued', issued_on: '2026-12-01', due_on: '2026-12-10', notes: null, ...over },
  siblings: [
    { id: 'a', number: 'FAC-2026-0001', label: 'Acompte à la commande', total: 354000, paid: 100000, status: 'issued', due_on: '2026-12-10' },
    { id: 'b', number: null, label: 'Solde', total: 826000, paid: 0, status: 'planned', due_on: null },
  ],
  payments: [{ paid_on: '2026-12-02', method: 'mobile_money', amount: 100000, provider: 'Wave', reference: 'TX123' }],
  quote: { number: 'DEV-2026-0001', title: 'Rénovation villa', total: 1180000, tva_rate: 18, currency: 'XOF' },
  today: '2026-12-05',
});

describe('buildInvoiceDoc', () => {
  it('reprend les montants de la base et calcule le reste à payer', () => {
    const d = buildInvoiceDoc(base())!;
    expect([d.net, d.tax, d.total, d.paid, d.remaining]).toEqual([300000, 54000, 354000, 100000, 254000]);
    expect(d.basis).toBe('30 % du devis');
    expect(d.designation).toBe('Acompte à la commande — Devis DEV-2026-0001 : Rénovation villa');
    expect(d.state).toBe('partial');
    expect(d.amountWords).toMatch(/^trois cent cinquante-quatre mille/i);
  });

  it('la situation ne compte que les factures émises : le solde planifié reste à facturer', () => {
    const d = buildInvoiceDoc(base())!;
    expect(d.situation.rows).toEqual([{ number: 'FAC-2026-0001', label: 'Acompte à la commande', total: 354000, current: true }]);
    expect(d.situation.invoiced).toBe(354000);
    expect(d.situation.toInvoice).toBe(826000);
  });

  it('formate le paiement (moyen, opérateur, référence)', () => {
    expect(buildInvoiceDoc(base())!.payments).toEqual([{ date: '2026-12-02', method: 'Mobile Money (Wave) · TX123', amount: 100000 }]);
  });

  it('passe en retard après l’échéance', () => {
    expect(buildInvoiceDoc({ ...base(), today: '2026-12-11' })!.state).toBe('overdue');
  });

  it("n'imprime ni une tranche planifiée ni une facture annulée", () => {
    expect(buildInvoiceDoc(base({ status: 'planned', number: null, issued_on: null }))).toBeNull();
    expect(buildInvoiceDoc(base({ status: 'void' }))).toBeNull();
  });

  it('facture soldée : reste à payer nul', () => {
    const d = buildInvoiceDoc(base({ paid: 354000 }))!;
    expect(d.remaining).toBe(0);
    expect(d.state).toBe('paid');
  });
});

describe('instantané émetteur / client', () => {
  it("lit l'instantané enregistré à l'émission", () => {
    const issuer = parseIssuer({ name: 'Alice BTP', legal_name: 'Alice SARL', address: 'Rue 1', tax_id: 'NIF-1', phone: null });
    expect(issuer).toMatchObject({ name: 'Alice BTP', legal_name: 'Alice SARL', address: 'Rue 1', tax_id: 'NIF-1', phone: null, email: null });
    expect(parseRecipient({ name: 'M. Koné', address: null, phone: '07', email: null, tax_id: null })).toMatchObject({ name: 'M. Koné', phone: '07' });
  });
  it('instantané absent ou illisible : null (retour aux données actuelles)', () => {
    expect(parseIssuer(null)).toBeNull();
    expect(parseIssuer('x')).toBeNull();
    expect(parseRecipient({ address: 'sans nom' })).toBeNull();
    expect(parseRecipient({ name: '' })).toBeNull();
  });
});
