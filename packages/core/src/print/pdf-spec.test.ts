import { describe, expect, it } from 'vitest';
import { buildInvoiceDoc, buildPrintDoc, invoiceToPdfSpec, pdfFilename, printDocToPdfSpec, toWinAnsi, type PrintSource } from '../index';

const base = (over: Partial<PrintSource> = {}): PrintSource => ({
  lang: 'fr',
  tenantName: 'Bâti Lomé',
  profile: null,
  client: { name: 'M. Koffi', address: 'Lomé', phone: '90 00 00 00', email: null, tax_id: null },
  quote: { number: 'DEV-2026-0001', title: 'Villa R+1', status: 'accepted', currency: 'XOF', issued_on: '2026-12-01', valid_until: null, notes: 'Paiement à 30 jours', discount_pct: 0, tva_rate: 18, subtotal: 3000000, discount_amount: 0, tax_amount: 540000, total: 3540000, numbering: 'flat' },
  items: [
    { id: 'a', position: 1, label: 'Fondations', unit: 'm³', qty: 12.5, unit_price: 95000, kind: 'article', pct: null, client_supplied: false, breakdown: null, section_id: null },
    { id: 'b', position: 2, label: 'Béton fourni par le client', unit: 'm³', qty: 3, unit_price: 80000, kind: 'article', pct: null, client_supplied: true, breakdown: null, section_id: null },
    { id: 'c', position: 3, label: 'Main d’œuvre', unit: 'u', qty: 1, unit_price: 100000, kind: 'labor', pct: null, client_supplied: false, breakdown: null, section_id: null },
  ],
  translation: null,
  ...over,
} as PrintSource);

describe('toWinAnsi', () => {
  it('garde les accents français et remplace les espaces insécables et le signe moins', () => {
    expect(toWinAnsi('Fondations en béton armé — 3\u202f540\u00a0000 FCFA')).toBe('Fondations en béton armé — 3 540 000 FCFA');
    expect(toWinAnsi('− 100 000')).toBe('- 100 000');
    expect(toWinAnsi('œuvre « test » ’ … €')).toBe('œuvre « test » ’ … €');
  });
  it('remplace par « ? » ce que la police standard ne sait pas dessiner (jamais d\'erreur de génération)', () => {
    expect(toWinAnsi('Ω 漢字 😀')).toBe('? ?? ?');
    expect(toWinAnsi('a\u0000b\tc')).toBe('ab c');
  });
});

describe('pdfFilename', () => {
  it('est sûr : pas d\'espace, d\'accent ni de séparateur', () => {
    expect(pdfFilename('Devis', 'DEV-2026-0001')).toBe('Devis-DEV-2026-0001.pdf');
    expect(pdfFilename('Facture', '../etc/FAC 1')).toBe('Facture-etc-FAC-1.pdf');
    expect(pdfFilename('Écrit', '')).toBe('Ecrit.pdf');
  });
});

describe('printDocToPdfSpec', () => {
  const doc = buildPrintDoc(base());
  const spec = printDocToPdfSpec(doc, '/api/company-logo?t=x');
  it('reprend les montants du document, sans rien recalculer', () => {
    expect(spec.title).toBe('DEVIS');
    expect(spec.filename).toBe('Devis-DEV-2026-0001.pdf');
    expect(spec.totals.at(-1)).toEqual({ label: 'Total TTC', value: doc.totals.total.toLocaleString('fr-FR', { style: 'currency', currency: 'XOF', maximumFractionDigits: 0 }).replace('XOF', 'FCFA'), strong: true });
  });
  it('affiche « fourni par le client » à la place du montant, et la main d\'œuvre dans sa section', () => {
    const lines = spec.rows.filter((r) => r.kind === 'line');
    expect(lines).toHaveLength(3);
    expect(lines[1]!.kind === 'line' && lines[1]!.cells.slice(4)).toEqual(['—', doc.L.clientSupplied]);
    expect(spec.rows.some((r) => r.kind === 'group' && r.text === doc.L.laborTitle)).toBe(true);
    expect(spec.rows.filter((r) => r.kind === 'subtotal')).toHaveLength(2);
  });
  it('n\'emporte jamais le détail des prix (coûts, marge)', () => {
    expect(JSON.stringify(spec)).not.toMatch(/Déboursé|Frais généraux|Annexe/i);
  });
  it('sans logo dans le profil, aucune adresse de logo n\'est posée', () => {
    expect(spec.logoUrl).toBeNull();
  });
  it('pro forma et avenant : titre et mention propres', () => {
    const pf = printDocToPdfSpec(buildPrintDoc(base({ kind: 'proforma', reference: 'DEV-2026-0001' })));
    expect(pf.title).toBe('FACTURE PRO FORMA');
    expect(pf.filename.startsWith('Pro-forma-')).toBe(true);
    expect(pf.blocks.some((b) => /sans valeur de facture/i.test(b.text))).toBe(true);
    const av = printDocToPdfSpec(buildPrintDoc(base({ kind: 'amendment' })));
    expect(av.title).toBe('AVENANT');
  });
  it('lots : titre, lignes et total par lot', () => {
    const withLots = buildPrintDoc(
      base({
        sections: [{ id: 's1', title: 'Gros œuvre', position: 1 }],
        items: [{ id: 'a', position: 1, label: 'Fondations', unit: 'm³', qty: 2, unit_price: 1000, kind: 'article', pct: null, client_supplied: false, breakdown: null, section_id: 's1' }],
      } as Partial<PrintSource>),
    );
    const s = printDocToPdfSpec(withLots);
    expect(s.rows.map((r) => r.kind)).toEqual(['group', 'line', 'subtotal']);
  });
});

describe('invoiceToPdfSpec', () => {
  const doc = buildPrintDoc(base());
  const inv = buildInvoiceDoc({
    invoice: { id: 'i1', number: 'FAC-2026-0001', label: 'Acompte', mode: 'percent', pct: 30, total: 1062000, net: 900000, tax: 162000, paid: 500000, status: 'issued', issued_on: '2026-12-05', due_on: '2026-12-20', notes: null },
    siblings: [{ id: 'i1', number: 'FAC-2026-0001', label: 'Acompte', total: 1062000, paid: 500000, status: 'issued', due_on: '2026-12-20' }],
    payments: [{ paid_on: '2026-12-06', method: 'cash', amount: 500000, provider: null, reference: null }],
    quote: { number: 'DEV-2026-0001', title: 'Villa R+1', total: 3540000, tva_rate: 18, currency: 'XOF' },
    today: '2026-12-10',
  })!;
  const spec = invoiceToPdfSpec(doc, inv);
  it('titre, numéro, totaux et reste à payer viennent de la facture', () => {
    expect(spec.title).toBe('FACTURE');
    expect(spec.filename).toBe('Facture-FAC-2026-0001.pdf');
    expect(spec.totals.map((t) => t.label)).toEqual(['Total HT', 'TVA (18 %)', 'Total TTC', 'Déjà réglé', 'Reste à payer']);
    expect(spec.blocks.map((b) => b.heading)).toContain('Paiements reçus');
  });
});
