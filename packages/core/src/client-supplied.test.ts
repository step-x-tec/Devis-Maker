import { describe, expect, it } from 'vitest';
import { computeLineAmounts, computeTotals, summarizeProject, type QuoteLineInput } from './index';

// Le cas D est rejoué à l'identique dans supabase/tests/client_supplied.sql : TS et SQL doivent donner les mêmes montants.
const caseD: QuoteLineInput[] = [
  { qty: 10, unit_price: 4000, client_supplied: true },
  { qty: 5, unit_price: 90000 },
  { qty: 1, unit_price: 0, kind: 'labor', pct: 30 },
  { qty: 3, unit_price: 25000, kind: 'labor' },
];

describe('articles fournis par le client', () => {
  it('cas D : la ligne vaut 0, sort du total et de la base du % de main d\'œuvre', () => {
    const r = computeLineAmounts(caseD);
    expect(r.amounts).toEqual([0, 450000, 135000, 75000]);
    expect(r.articles).toBe(450000);
    expect(computeTotals(caseD, 18, 10)).toEqual({ subtotal: 660000, discount_amount: 66000, tax_amount: 106920, total: 700920 });
  });

  it('décochée, la ligne est comptée comme avant', () => {
    const lines = caseD.map((l, i) => (i === 0 ? { ...l, client_supplied: false } : l));
    expect(computeTotals(lines, 18, 10).subtotal).toBe(40000 + 450000 + 147000 + 75000);
  });

  it('une main d\'œuvre ne peut pas être fournie par le client (indicateur ignoré)', () => {
    expect(computeLineAmounts([{ qty: 2, unit_price: 100, kind: 'labor', client_supplied: true }]).amounts).toEqual([200]);
  });

  it('suivi de chantier : valeur nulle, pas de budget d\'achat, avancement conservé', () => {
    const breakdown = { components: [{ kind: 'material', label: 'Fers', qty: 1, unit: 'kg', cost: 3000 }], fg_pct: 0, margin_pct: 0 };
    const items = [
      { id: 'a', qty: 10, unit_price: 4000, client_supplied: true, breakdown },
      { id: 'b', qty: 1, unit_price: 100000 },
    ];
    const s = summarizeProject(items, [{ item_id: 'a', pct: 100 }, { item_id: 'b', pct: 50 }], [], 0);
    expect(s.contractHT).toBe(100000);
    expect(s.earnedHT).toBe(50000);
    expect(s.budgetTotal).toBe(0);
  });
});
