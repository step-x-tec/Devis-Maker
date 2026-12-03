import { describe, expect, it } from 'vitest';
import { BUILTIN_TEMPLATES, TEMPLATE_TRADES, findBuiltinTemplate, linesFromTemplate, templatesByTrade } from './templates';
import { translateUnit } from './translation/units';

describe('modèles intégrés', () => {
  it('chaque métier a au moins 4 modèles', () => {
    for (const t of TEMPLATE_TRADES) expect(templatesByTrade(t).length).toBeGreaterThanOrEqual(4);
  });

  it('identifiants uniques et recherche par identifiant', () => {
    const ids = BUILTIN_TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(findBuiltinTemplate('el-maison-3ch')?.trade).toBe('electricite');
    expect(findBuiltinTemplate('inconnu')).toBeUndefined();
  });

  it('respecte les limites de la base (désignation ≤ 300, unité ≤ 20, qty ≥ 0, notes ≤ 4000)', () => {
    for (const t of BUILTIN_TEMPLATES) {
      expect(t.notes.length).toBeLessThanOrEqual(4000);
      expect(t.name.length).toBeLessThanOrEqual(120);
      expect(t.lines.length).toBeGreaterThan(0);
      for (const line of t.lines) {
        expect(line.label.length).toBeGreaterThan(0);
        expect(line.label.length).toBeLessThanOrEqual(300);
        expect(line.unit.length).toBeLessThanOrEqual(20);
        expect(line.qty).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('aucune désignation en double dans un même modèle', () => {
    for (const t of BUILTIN_TEMPLATES) {
      const labels = t.lines.map((x) => x.label.toLowerCase());
      expect(new Set(labels).size, t.id).toBe(labels.length);
    }
  });

  it("toutes les unités des modèles sont traduites par le code (jamais laissées en français à l'impression anglaise)", () => {
    const untranslated = new Set<string>();
    for (const t of BUILTIN_TEMPLATES) for (const line of t.lines) if (translateUnit(line.unit) === line.unit && !['m', 'kg', 't', 'l', 'lot'].includes(line.unit)) untranslated.add(line.unit);
    expect([...untranslated]).toEqual([]);
  });
});

describe('linesFromTemplate', () => {
  const tpl = findBuiltinTemplate('go-cloture')!;

  it('sans bibliothèque : prix à 0, non renseignés', () => {
    const lines = linesFromTemplate(tpl, []);
    expect(lines).toHaveLength(tpl.lines.length);
    expect(lines.every((x) => x.unit_price === 0 && !x.priced)).toBe(true);
  });

  it("reprend le prix de la bibliothèque (désignation + unité, casse et accents ignorés)", () => {
    const lines = linesFromTemplate(tpl, [{ label: 'FOUILLES EN RIGOLE', unit: 'M3', unit_price: 4500 }]);
    const fouilles = lines.find((x) => x.label === 'Fouilles en rigole')!;
    expect(fouilles).toMatchObject({ unit_price: 4500, priced: true });
    expect(lines.filter((x) => x.priced)).toHaveLength(1);
  });

  it("une unité différente n'est pas confondue", () => {
    const lines = linesFromTemplate(tpl, [{ label: 'Fouilles en rigole', unit: 'ml', unit_price: 999 }]);
    expect(lines.some((x) => x.priced)).toBe(false);
  });
});
