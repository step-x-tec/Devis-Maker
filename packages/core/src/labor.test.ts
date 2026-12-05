import { describe, expect, it } from 'vitest';
import { computeLineAmounts, computeTotals, type QuoteLineInput } from './index';

// Les cas A, B, C sont rejoués à l'identique dans supabase/tests/labor_lines.sql : TS et SQL doivent donner les mêmes montants.
const caseA: QuoteLineInput[] = [
  { qty: 10, unit_price: 4000 },
  { qty: 5, unit_price: 90000, kind: 'article' },
  { qty: 1, unit_price: 0, kind: 'labor', pct: 30 },
  { qty: 3, unit_price: 25000, kind: 'labor' },
];

describe('main d\'œuvre isolée des articles', () => {
  it('cas A : articles + main d\'œuvre en % (des articles) + main d\'œuvre fixe, puis remise et TVA', () => {
    const r = computeLineAmounts(caseA);
    expect(r.amounts).toEqual([40000, 450000, 147000, 75000]);
    expect(r.articles).toBe(490000);
    expect(r.labor).toBe(222000);
    expect(computeTotals(caseA, 18, 10)).toEqual({ subtotal: 712000, discount_amount: 71200, tax_amount: 115344, total: 756144 });
  });

  it('sans main d\'œuvre, le résultat est celui d\'avant (compatibilité des devis existants)', () => {
    const lines = [{ qty: 2, unit_price: 1250.25 }, { qty: 1, unit_price: 0.1 }];
    expect(computeTotals(lines, 18, 0)).toEqual(computeTotals(lines.map((l) => ({ ...l, kind: 'article' as const })), 18, 0));
  });

  it('cas B : arrondi au centime, moitié vers le haut', () => {
    expect(computeLineAmounts([{ qty: 1, unit_price: 333.33 }, { qty: 1, unit_price: 0, kind: 'labor', pct: 12.5 }]).amounts[1]).toBe(41.67);
    expect(computeLineAmounts([{ qty: 1, unit_price: 10 }, { qty: 1, unit_price: 0, kind: 'labor', pct: 0.05 }]).amounts[1]).toBe(0.01);
  });

  it('cas C : pourcentage sans article = 0 ; pourcentage invalide ou négatif = 0', () => {
    expect(computeLineAmounts([{ qty: 1, unit_price: 0, kind: 'labor', pct: 30 }]).amounts).toEqual([0]);
    expect(computeLineAmounts([{ qty: 1, unit_price: 100 }, { qty: 1, unit_price: 0, kind: 'labor', pct: -5 }]).amounts[1]).toBe(0);
    expect(computeLineAmounts([{ qty: 1, unit_price: 100 }, { qty: 1, unit_price: 0, kind: 'labor', pct: Number.NaN }]).amounts[1]).toBe(0);
  });

  it('un pourcentage ne s\'applique jamais à une autre main d\'œuvre', () => {
    const r = computeLineAmounts([
      { qty: 1, unit_price: 1000 },
      { qty: 1, unit_price: 500, kind: 'labor' },
      { qty: 1, unit_price: 0, kind: 'labor', pct: 10 },
    ]);
    expect(r.amounts).toEqual([1000, 500, 100]);
  });

  it('une ligne article avec un pct est ignorée côté pourcentage (la base l\'interdit de toute façon)', () => {
    expect(computeLineAmounts([{ qty: 2, unit_price: 50, pct: 30 }]).amounts).toEqual([100]);
  });
});
