import { describe, expect, it } from 'vitest';
import { DEFAULT_QUICK_PCTS, effectiveQuickPcts, parseQuickPcts, pctFromQuantity, progressMode, stepsPct, stockStatus, summarizePhases } from './progress';

const s = (...d: boolean[]) => d.map((done) => ({ done }));

describe('stepsPct (identique à private.progress_steps_sync)', () => {
  it('null sans étape : le % saisi à la main est conservé', () => {
    expect(stepsPct([])).toBeNull();
  });
  it('mêmes cas que supabase/tests/progress_custom.sql', () => {
    expect(stepsPct(s(false, false, false))).toBe(0);
    expect(stepsPct(s(true, false, false))).toBe(33.33);
    expect(stepsPct(s(true, true, false))).toBe(66.67);
    expect(stepsPct(s(true, true, true))).toBe(100);
    expect(stepsPct(s(true, true, true, false))).toBe(75);
  });
  it('arrondit à 2 décimales, la moitié vers le haut', () => {
    const only = (n: number, total: number) => stepsPct(Array.from({ length: total }, (_, i) => ({ done: i < n })));
    expect(only(1, 8)).toBe(12.5);
    expect(only(1, 16)).toBe(6.25);
    expect(only(1, 30)).toBe(3.33);
    expect(only(2, 7)).toBe(28.57);
    expect(only(6, 7)).toBe(85.71);
    expect(only(1, 200)).toBe(0.5);
  });
});

describe('parseQuickPcts', () => {
  it('lit une saisie libre : séparateurs variés, % et point décimal', () => {
    expect(parseQuickPcts('10, 30 60 ; 90 %')).toEqual({ ok: true, value: [10, 30, 60, 90] });
    expect(parseQuickPcts('12.5')).toEqual({ ok: true, value: [12.5] });
    expect(parseQuickPcts('10,30,60')).toEqual({ ok: true, value: [10, 30, 60] }); // la virgule sépare ; la décimale s'écrit avec un point
  });
  it('trie et dédoublonne', () => {
    expect(parseQuickPcts('50 10 50 100 0')).toEqual({ ok: true, value: [0, 10, 50, 100] });
  });
  it('refuse le vide, le non-numérique, les valeurs hors 0–100 et plus de 8 valeurs', () => {
    expect(parseQuickPcts('  ').ok).toBe(false);
    expect(parseQuickPcts('dix').ok).toBe(false);
    expect(parseQuickPcts('50 101').ok).toBe(false);
    expect(parseQuickPcts('-5').ok).toBe(false);
    expect(parseQuickPcts('1 2 3 4 5 6 7 8 9').ok).toBe(false);
    expect(parseQuickPcts('1 2 3 4 5 6 7 8').ok).toBe(true);
  });
});

describe('effectiveQuickPcts', () => {
  it('défaut 0/25/50/75/100 sans personnalisation', () => {
    expect(effectiveQuickPcts(null)).toEqual([0, 25, 50, 75, 100]);
    expect(effectiveQuickPcts([])).toEqual([...DEFAULT_QUICK_PCTS]);
  });
  it('reprend ceux du chantier', () => {
    expect(effectiveQuickPcts([10, 40])).toEqual([10, 40]);
  });
});

describe('stockStatus', () => {
  it('calcule le reste en stock et ce qu’il reste à acheter', () => {
    expect(stockStatus(100, 60, 25)).toMatchObject({ inStock: 35, toBuy: 40, overUsed: false, overBought: false, usedPct: 25 });
  });
  it('signale un utilisé supérieur à l’acheté', () => {
    expect(stockStatus(100, 20, 30)).toMatchObject({ inStock: -10, overUsed: true });
  });
  it('signale un surplus acheté, sans « à acheter » négatif', () => {
    expect(stockStatus(10, 12, 0)).toMatchObject({ toBuy: 0, overBought: true });
  });
  it('plafonne la part utilisée à 100 % et gère un prévu nul', () => {
    expect(stockStatus(10, 20, 15).usedPct).toBe(100);
    expect(stockStatus(0, 5, 2)).toMatchObject({ usedPct: 0, overBought: false });
  });
  it('évite le bruit des flottants (0,1 + 0,2)', () => {
    expect(stockStatus(1, 0.3, 0.1).inStock).toBe(0.2);
  });
});

describe('summarizePhases', () => {
  const phases = [
    { id: 'f', name: 'Fondations' },
    { id: 'e', name: 'Élévation' },
  ];
  it('pondère par la valeur des lignes', () => {
    const r = summarizePhases(phases, [
      { phaseId: 'f', amount: 900, pct: 100 },
      { phaseId: 'f', amount: 100, pct: 0 },
      { phaseId: 'e', amount: 500, pct: 50 },
    ]);
    expect(r.map((p) => [p.name, p.pct, p.lines, p.finished])).toEqual([
      ['Fondations', 90, 2, 1],
      ['Élévation', 50, 1, 0],
    ]);
  });
  it('ajoute « Sans phase » seulement s’il y a des lignes libres', () => {
    expect(summarizePhases(phases, [{ phaseId: 'f', amount: 10, pct: 10 }]).some((p) => p.id === null)).toBe(false);
    const r = summarizePhases(phases, [{ phaseId: null, amount: 10, pct: 40 }]);
    expect(r.find((p) => p.id === null)).toMatchObject({ name: 'Sans phase', pct: 40, lines: 1 });
  });
  it('une phase vide vaut 0 et une phase à valeur nulle fait la moyenne simple', () => {
    const r = summarizePhases(phases, [
      { phaseId: 'e', amount: 0, pct: 20 },
      { phaseId: 'e', amount: 0, pct: 60 },
    ]);
    expect(r[0]).toMatchObject({ id: 'f', pct: 0, lines: 0 });
    expect(r[1]).toMatchObject({ id: 'e', pct: 40 });
  });
  it('une ligne vers une phase inconnue (supprimée) tombe dans « Sans phase »', () => {
    expect(summarizePhases(phases, [{ phaseId: 'zz', amount: 10, pct: 10 }]).find((p) => p.id === null)?.lines).toBe(1);
  });
});


describe('avancement calculé depuis les quantités', () => {
  it('mode : étapes > main d\'œuvre en % ou quantité ≤ 1 (manuel) > quantité', () => {
    expect(progressMode({ hasSteps: true, isPctLabor: false, plannedQty: 10 })).toBe('steps');
    expect(progressMode({ hasSteps: false, isPctLabor: true, plannedQty: 1 })).toBe('manual');
    expect(progressMode({ hasSteps: false, isPctLabor: false, plannedQty: 1 })).toBe('manual');
    expect(progressMode({ hasSteps: false, isPctLabor: false, plannedQty: 0 })).toBe('manual');
    expect(progressMode({ hasSteps: false, isPctLabor: false, plannedQty: 10 })).toBe('quantity');
    expect(progressMode({ hasSteps: false, isPctLabor: false, plannedQty: 1.5 })).toBe('quantity');
  });

  it('% = utilisé ÷ prévu, plafonné à 100, arrondi à 2 décimales', () => {
    expect(pctFromQuantity(10, 4)).toBe(40);
    expect(pctFromQuantity(3, 1)).toBe(33.33);
    expect(pctFromQuantity(10, 10)).toBe(100);
    expect(pctFromQuantity(10, 12)).toBe(100);
    expect(pctFromQuantity(10, 0)).toBe(0);
    expect(pctFromQuantity(0, 5)).toBe(0);
    expect(pctFromQuantity(10, Number.NaN)).toBe(0);
  });
});
