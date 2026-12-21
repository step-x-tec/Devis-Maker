import { describe, expect, it } from 'vitest';
import { computeMetre, formatQuantity, METRE_MAX_ROWS, metreSchema, metreUnit, parseMeasure, parseMetre, type MetreRow } from './metre';

const row = (p: Partial<MetreRow> = {}): MetreRow => ({ label: '', sign: 1, n: null, l: null, w: null, h: null, ...p });

describe('computeMetre', () => {
  it('mur de 12 m × 3 m moins une porte 0,9 × 2,1 et deux fenêtres 1,2 × 1,2', () => {
    const r = computeMetre([
      row({ label: 'Mur façade', l: 12, h: 3 }),
      row({ label: 'Porte', sign: -1, n: 1, l: 0.9, h: 2.1 }),
      row({ label: 'Fenêtres', sign: -1, n: 2, l: 1.2, h: 1.2 }),
    ]);
    expect(r.rows).toEqual([36, -1.89, -2.88]);
    expect(r.added).toBe(36);
    expect(r.deducted).toBe(4.77);
    expect(r.total).toBe(31.23);
    expect(r.applicable).toBe(true);
  });
  it('les cases vides ne comptent pas : nombre × longueur, ou une longueur seule', () => {
    expect(computeMetre([row({ n: 4, l: 2.5 })]).total).toBe(10);
    expect(computeMetre([row({ l: 7.25 })]).total).toBe(7.25);
    expect(computeMetre([row({ n: 6 })]).total).toBe(6);
  });
  it('volume : nombre × L × l × h', () => {
    expect(computeMetre([row({ n: 4, l: 0.5, w: 0.5, h: 1.2 })]).total).toBe(1.2);
  });
  it('une ligne sans aucune case vaut 0 (jamais 1)', () => {
    const r = computeMetre([row(), row({ l: 3 })]);
    expect(r.rows).toEqual([0, 3]);
    expect(r.total).toBe(3);
  });
  it('arrondit chaque ligne au millième, moitié vers le haut, sans dérive des flottants', () => {
    // 0,001 × 0,5 = 0,0005 → 0,001 (les flottants donneraient 0,0004999…)
    expect(computeMetre([row({ l: 0.001, w: 0.5 })]).rows).toEqual([0.001]);
    // 1,005 × 1,005 = 1,010025 → 1,01
    expect(computeMetre([row({ l: 1.005, w: 1.005 })]).rows).toEqual([1.01]);
    // la déduction est symétrique : −0,0005 → −0,001
    expect(computeMetre([row({ sign: -1, l: 0.001, w: 0.5 })]).rows).toEqual([-0.001]);
    // 0,1 + 0,2 doit faire 0,3 exactement
    expect(computeMetre([row({ l: 0.1 }), row({ l: 0.2 })]).total).toBe(0.3);
  });
  it("n'applique pas une quantité nulle, négative ou qui déborde la colonne", () => {
    expect(computeMetre([]).applicable).toBe(false);
    const neg = computeMetre([row({ l: 2 }), row({ sign: -1, l: 5 })]);
    expect(neg.total).toBe(-3);
    expect(neg.applicable).toBe(false);
    const equal = computeMetre([row({ l: 2 }), row({ sign: -1, l: 2 })]);
    expect(equal.total).toBe(0);
    expect(equal.applicable).toBe(false);
    const huge = computeMetre([row({ n: 9_999_999.999, l: 9_999_999.999 })]);
    expect(huge.applicable).toBe(false);
  });
});

describe('metreUnit', () => {
  it('une dimension = ml, deux = m², trois = m³, aucune = u', () => {
    expect(metreUnit([row({ l: 3 })])).toBe('ml');
    expect(metreUnit([row({ n: 2, l: 3 })])).toBe('ml');
    expect(metreUnit([row({ l: 3, h: 2 })])).toBe('m²');
    expect(metreUnit([row({ l: 3, w: 2, h: 1 })])).toBe('m³');
    expect(metreUnit([row({ n: 5 })])).toBe('u');
  });
  it('ignore les lignes vides et renonce quand les types sont mélangés', () => {
    expect(metreUnit([row(), row({ l: 3, h: 2 }), row({ sign: -1, l: 1, h: 1 })])).toBe('m²');
    expect(metreUnit([row({ l: 3, h: 2 }), row({ l: 3 })])).toBeNull();
    expect(metreUnit([])).toBeNull();
  });
});

describe('parseMeasure', () => {
  it('lit les virgules, les espaces et les vides', () => {
    expect(parseMeasure('3,5')).toBe(3.5);
    expect(parseMeasure(' 12.250 ')).toBe(12.25);
    expect(parseMeasure('1 200')).toBe(1200);
    expect(parseMeasure('')).toBeNull();
    expect(parseMeasure('   ')).toBeNull();
  });
  it('refuse le négatif, le texte, plus de 3 décimales et le trop grand', () => {
    expect(parseMeasure('-2')).toBe('invalid');
    expect(parseMeasure('abc')).toBe('invalid');
    expect(parseMeasure('1,2345')).toBe('invalid');
    expect(parseMeasure('1,,2')).toBe('invalid');
    expect(parseMeasure('10000000')).toBe('invalid');
  });
});

describe('schéma et lecture', () => {
  it('accepte un métré valide et rejette le reste (jamais d’exception à la lecture)', () => {
    const ok = { v: 1, rows: [row({ label: 'Mur', l: 3, h: 2 })] };
    expect(parseMetre(ok)).toEqual(ok);
    expect(parseMetre(null)).toBeNull();
    expect(parseMetre({ v: 2, rows: [] })).toBeNull();
    expect(parseMetre({ v: 1, rows: [{ ...row(), sign: 0 }] })).toBeNull();
    expect(parseMetre('nimporte')).toBeNull();
  });
  it('plafonne le nombre de lignes et les décimales', () => {
    expect(metreSchema.safeParse({ v: 1, rows: Array.from({ length: METRE_MAX_ROWS + 1 }, () => row()) }).success).toBe(false);
    expect(metreSchema.safeParse({ v: 1, rows: [row({ l: 1.2345 })] }).success).toBe(false);
  });
});

describe('formatQuantity', () => {
  it('écrit à la française, sans zéros inutiles', () => {
    expect(formatQuantity(31.23)).toMatch(/^31,23$/);
    expect(formatQuantity(1200)).toMatch(/^1[\s  ]200$/);
    expect(formatQuantity(5)).toBe('5');
  });
});
