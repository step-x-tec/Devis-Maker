import { describe, expect, it } from 'vitest';
import { buildPrintDoc } from './print/model';
import { parseProformaSnapshot, proformaToPrintSource, type ProformaRowInput } from './proforma';

const snapshot = {
  quote: { number: 'DEV-2026-0007', title: 'Villa', currency: 'XOF', tva_rate: '18', discount_pct: '0', numbering: 'lot', notes: 'Note du devis', subtotal: '1000000', discount_amount: '0', tax_amount: '180000', total: '1180000' },
  items: [
    { id: 'a', label: 'Maçonnerie', unit: 'forfait', qty: '1', unit_price: '600000', breakdown: null, kind: 'article', pct: null, position: 1, section_id: 's1' },
    { id: 'b', label: 'Peinture', unit: 'forfait', qty: '1', unit_price: '400000', breakdown: null, kind: 'article', pct: null, position: 2, section_id: 's2' },
  ],
  sections: [{ id: 's1', title: 'Gros œuvre', position: 1 }, { id: 's2', title: 'Finitions', position: 2 }],
};
const row = (over: Partial<ProformaRowInput> = {}): ProformaRowInput => ({
  number: 'PF-2026-0003', status: 'issued', valid_until: '2027-01-15', issued_on: '2026-12-11', notes: null, snapshot,
  issuer: { name: 'Alice BTP', legal_name: 'Alice BTP SARL', payment_info: 'MM 90' }, recipient: { name: 'M. Koné', address: null, phone: null, email: null, tax_id: null }, ...over,
});
const opts = { lang: 'fr' as const, tenantName: 'Courant', style: { legal_name: 'Autre', tagline: null, address: null, phone: null, email: null, website: null, tax_id: null, registration_no: null, payment_info: null, footer_text: null, logo: null, accent: '#cf4a0a', template: 'bordereau', show_signature: true, show_amount_words: true, show_breakdown: false } };

describe('pro forma', () => {
  it('un brouillon (sans instantané) ne s’imprime pas', () => {
    expect(proformaToPrintSource(row({ number: null, snapshot: null, status: 'draft' }), opts)).toBeNull();
    expect(parseProformaSnapshot({ nimporte: 'quoi' })).toBeNull();
  });

  it('le document porte le numéro PF, le titre « Facture pro forma » et la mention sans valeur de facture', () => {
    const doc = buildPrintDoc(proformaToPrintSource(row(), opts)!);
    expect(doc.kind).toBe('proforma');
    expect(doc.quote.number).toBe('PF-2026-0003');
    expect(doc.L.quote).toBe('Facture pro forma');
    expect(doc.notice).toContain('sans valeur de facture');
    expect(doc.notice).toContain('DEV-2026-0007');
  });

  it('montants et lots viennent de l’instantané, identité de l’émetteur figée, style du profil actuel', () => {
    const doc = buildPrintDoc(proformaToPrintSource(row(), opts)!);
    expect(doc.totals.total).toBe(1180000);
    expect(doc.groups!.map((g) => g.title)).toEqual(['Gros œuvre', 'Finitions']);
    expect(doc.company.name).toBe('Alice BTP SARL');
    expect(doc.client?.name).toBe('M. Koné');
    expect(doc.options.template).toBe('bordereau');
  });

  it('les notes propres à la pro forma priment, la validité est celle de la pro forma', () => {
    const src = proformaToPrintSource(row({ notes: 'Valable 15 jours' }), opts)!;
    expect(src.quote.notes).toBe('Valable 15 jours');
    expect(src.quote.valid_until).toBe('2027-01-15');
  });

  it('un devis ordinaire garde son titre et n’a pas de mention', () => {
    const src = { ...proformaToPrintSource(row(), opts)!, kind: undefined, reference: undefined };
    const doc = buildPrintDoc(src);
    expect(doc.kind).toBe('quote');
    expect(doc.notice).toBeNull();
    expect(doc.L.quote).not.toBe('Facture pro forma');
    expect(doc.L.amountWordsLead).toContain('devis');
  });

  it('le montant en lettres parle de la pro forma, pas du devis', () => {
    const doc = buildPrintDoc(proformaToPrintSource(row(), opts)!);
    expect(doc.L.amountWordsLead).toContain('pro forma');
    expect(doc.L.amountWordsLead).not.toContain('devis');
  });

  it('version anglaise', () => {
    const doc = buildPrintDoc(proformaToPrintSource(row(), { ...opts, lang: 'en' })!);
    expect(doc.L.quote).toBe('Proforma invoice');
    expect(doc.notice).toContain('not a tax invoice');
  });
});
