import { describe, expect, it } from 'vitest';
import {
  breakdownSchema,
  computeBreakdown,
  emptyBreakdown,
  laborComponent,
  MAX_COMPONENTS,
  parseBreakdown,
  type Breakdown,
} from './pricing';

const wall: Breakdown = {
  v: 1,
  fg_pct: 10,
  margin_pct: 15,
  components: [
    { kind: 'material', label: 'Agglos de 15', unit: 'u', qty: 12, cost: 250 },
    { kind: 'material', label: 'Ciment', unit: 'sac', qty: 0.3, cost: 5500 },
    { kind: 'labor', label: 'Maçon', unit: 'j', qty: 0.25, cost: 7500 },
    { kind: 'equipment', label: 'Bétonnière', unit: 'j', qty: 0.05, cost: 10000 },
  ],
};

describe('computeBreakdown', () => {
  it('vide : tout à zéro', () => {
    const r = computeBreakdown(emptyBreakdown());
    expect(r).toMatchObject({ direct: 0, overhead: 0, costPrice: 0, margin: 0, unitPrice: 0, coefficient: 0 });
  });

  it('déboursé, frais généraux, marge et prix unitaire', () => {
    const r = computeBreakdown(wall);
    // 3000 + 1650 + 1875 + 500 = 7025
    expect(r.byKind).toEqual({ material: 4650, labor: 1875, equipment: 500, other: 0 });
    expect(r.direct).toBe(7025);
    expect(r.overhead).toBe(702.5); // 10 %
    expect(r.costPrice).toBe(7727.5);
    expect(r.margin).toBe(1159.13); // 15 % de 7727,50 = 1159,125 → arrondi moitié vers le haut
    expect(r.unitPrice).toBe(8886.63);
    expect(r.coefficient).toBe(1.265);
  });

  it('sans frais généraux ni marge, le prix = le déboursé', () => {
    const r = computeBreakdown({ ...wall, fg_pct: 0, margin_pct: 0 });
    expect(r.unitPrice).toBe(r.direct);
    expect(r.coefficient).toBe(1);
  });

  it('pas d\'erreur de virgule flottante (0,1 + 0,2)', () => {
    const r = computeBreakdown({
      v: 1, fg_pct: 0, margin_pct: 0,
      components: [
        { kind: 'other', label: 'a', unit: 'u', qty: 1, cost: 0.1 },
        { kind: 'other', label: 'b', unit: 'u', qty: 1, cost: 0.2 },
      ],
    });
    expect(r.unitPrice).toBe(0.3);
  });

  it('quantité à 3 décimales × coût à 2 décimales', () => {
    const r = computeBreakdown({ v: 1, fg_pct: 0, margin_pct: 0, components: [{ kind: 'material', label: 'x', unit: 'kg', qty: 2.345, cost: 1.99 }] });
    expect(r.unitPrice).toBe(4.67); // 4,66655 → 4,67
  });

  it('pourcentages à 2 décimales', () => {
    const r = computeBreakdown({ v: 1, fg_pct: 12.5, margin_pct: 7.25, components: [{ kind: 'labor', label: 'x', unit: 'j', qty: 1, cost: 10000 }] });
    expect(r.overhead).toBe(1250);
    expect(r.margin).toBe(815.63); // 7,25 % de 11250 = 815,625
    expect(r.unitPrice).toBe(12065.63);
  });
});

describe('parseBreakdown / schéma', () => {
  it('accepte un sous-détail valide, refuse le reste sans exception', () => {
    expect(parseBreakdown(wall)).toEqual(wall);
    expect(parseBreakdown(null)).toBeNull();
    expect(parseBreakdown(undefined)).toBeNull();
    expect(parseBreakdown([])).toBeNull();
    expect(parseBreakdown('x')).toBeNull();
    expect(parseBreakdown({ v: 2, fg_pct: 0, margin_pct: 0, components: [] })).toBeNull();
    expect(parseBreakdown({ ...wall, fg_pct: -1 })).toBeNull();
    expect(parseBreakdown({ ...wall, margin_pct: 101 })).toBeNull();
    expect(parseBreakdown({ ...wall, components: [{ ...wall.components[0], qty: -1 }] })).toBeNull();
    expect(parseBreakdown({ ...wall, components: [{ ...wall.components[0], kind: 'magic' }] })).toBeNull();
  });

  it(`au plus ${MAX_COMPONENTS} composants (comme la base)`, () => {
    const many = Array.from({ length: MAX_COMPONENTS + 1 }, () => wall.components[0]!);
    expect(breakdownSchema.safeParse({ ...wall, components: many }).success).toBe(false);
    expect(breakdownSchema.safeParse({ ...wall, components: many.slice(0, MAX_COMPONENTS) }).success).toBe(true);
  });
});

describe('laborComponent', () => {
  it('copie le taux (métier, unité, coût)', () => {
    expect(laborComponent({ trade: 'Électricien', unit: 'h', rate: 1500 }, 3)).toEqual({
      kind: 'labor', label: 'Électricien', unit: 'h', qty: 3, cost: 1500,
    });
  });
});
