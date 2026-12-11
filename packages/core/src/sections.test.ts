import { describe, expect, it } from 'vitest';
import { computeLineAmounts } from './totals';
import { moveWithinGroup } from './quote-lines';
import { buildLotGroups, nextSectionPosition, orderSections, partitionBySection, resolveNumbering, toRoman, type GroupableLine, type SectionLike } from './sections';

const line = (id: string, position: number, section_id: string | null, qty = 1, unit_price = 100, extra: Partial<GroupableLine> = {}): GroupableLine => ({ id, position, section_id, qty, unit_price, ...extra });
const sec = (id: string, title: string, position: number): SectionLike => ({ id, title, position });

describe('toRoman', () => {
  it('convertit', () => {
    expect([1, 4, 9, 14, 40, 90, 400, 1994, 2026, 3999].map(toRoman)).toEqual(['I', 'IV', 'IX', 'XIV', 'XL', 'XC', 'CD', 'MCMXCIV', 'MMXXVI', 'MMMCMXCIX']);
  });
  it('hors bornes : chiffres arabes', () => {
    expect(toRoman(0)).toBe('0');
    expect(toRoman(4000)).toBe('4000');
    expect(toRoman(1.5)).toBe('1.5');
  });
});

describe('resolveNumbering', () => {
  it('valeur inconnue → continue', () => {
    expect(resolveNumbering('abc')).toBe('flat');
    expect(resolveNumbering(null)).toBe('flat');
    expect(resolveNumbering('roman')).toBe('roman');
  });
});

describe('orderSections / nextSectionPosition', () => {
  it('trie par position puis ordre reçu', () => {
    const s = [sec('b', 'B', 2), sec('a', 'A', 1), sec('c', 'C', 2)];
    expect(orderSections(s).map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });
  it('position suivante', () => {
    expect(nextSectionPosition([])).toBe(1);
    expect(nextSectionPosition([{ position: 3 }, { position: 7 }])).toBe(8);
  });
});

describe('buildLotGroups', () => {
  const sections = [sec('s2', 'Fondations', 2), sec('s1', 'Terrassements', 1)];
  const lines = [line('a', 1, 's1', 2, 100), line('b', 2, 's2', 1, 500), line('c', 3, 's1', 1, 50), line('d', 4, null, 1, 10)];

  it('un groupe par lot dans l’ordre, puis les lignes sans lot', () => {
    const g = buildLotGroups(sections, lines, 'flat');
    expect(g.map((x) => x.section?.id ?? null)).toEqual(['s1', 's2', null]);
    expect(g[0]!.lines.map((l) => l.line.id)).toEqual(['a', 'c']);
    expect(g.map((x) => x.subtotal)).toEqual([250, 500, 10]);
  });

  it('numérotation continue : 1..n sur tout le devis, pas de numéro de lot', () => {
    const g = buildLotGroups(sections, lines, 'flat');
    expect(g.flatMap((x) => x.lines.map((l) => l.no))).toEqual(['1', '2', '3', '4']);
    expect(g.map((x) => x.code)).toEqual(['', '', '']);
  });

  it('style lot : 1, 1.1, 1.2 ; les lignes sans lot reprennent une numérotation continue', () => {
    const g = buildLotGroups(sections, lines, 'lot');
    expect(g.map((x) => x.code)).toEqual(['1', '2', '']);
    expect(g[0]!.lines.map((l) => l.no)).toEqual(['1.1', '1.2']);
    expect(g[1]!.lines.map((l) => l.no)).toEqual(['2.1']);
    expect(g[2]!.lines.map((l) => l.no)).toEqual(['4']);
  });

  it('style romain', () => {
    const g = buildLotGroups(sections, lines, 'roman');
    expect(g.map((x) => x.code)).toEqual(['I', 'II', '']);
    expect(g[1]!.lines[0]!.no).toBe('II.1');
  });

  it('style centaines : 100 → 101, 102 ; 200 → 201', () => {
    const g = buildLotGroups(sections, lines, 'hundreds');
    expect(g.map((x) => x.code)).toEqual(['100', '200', '']);
    expect(g[0]!.lines.map((l) => l.no)).toEqual(['101', '102']);
    expect(g[1]!.lines[0]!.no).toBe('201');
  });

  it('centaines : au-delà de 99 lignes, on bascule sur « 100.100 » plutôt que de heurter le lot suivant', () => {
    const many = Array.from({ length: 100 }, (_, i) => line(`x${i}`, i + 1, 's1'));
    const g = buildLotGroups([sec('s1', 'Gros', 1)], many, 'hundreds');
    expect(g[0]!.lines[98]!.no).toBe('199');
    expect(g[0]!.lines[99]!.no).toBe('100.100');
  });

  it('sans numéro', () => {
    const g = buildLotGroups(sections, lines, 'none');
    expect(g.flatMap((x) => x.lines.map((l) => l.no))).toEqual(['', '', '', '']);
    expect(g.map((x) => x.code)).toEqual(['', '', '']);
  });

  it('sans aucun lot : un seul groupe, tous les styles (sauf « sans numéro ») deviennent 1, 2, 3', () => {
    for (const style of ['flat', 'lot', 'roman', 'hundreds'] as const) {
      const g = buildLotGroups([], lines, style);
      expect(g).toHaveLength(1);
      expect(g[0]!.section).toBeNull();
      expect(g[0]!.lines.map((l) => l.no)).toEqual(['1', '2', '3', '4']);
    }
    expect(buildLotGroups([], lines, 'none')[0]!.lines.map((l) => l.no)).toEqual(['', '', '', '']);
  });

  it('un lot vide est conservé avec un sous-total nul', () => {
    const g = buildLotGroups([sec('v', 'Vide', 1)], [], 'lot');
    expect(g).toHaveLength(1);
    expect(g[0]!.subtotal).toBe(0);
    expect(g[0]!.lines).toEqual([]);
  });

  it('une ligne vers un lot inconnu est traitée comme sans lot', () => {
    const g = buildLotGroups([sec('s1', 'A', 1)], [line('z', 1, 'inconnu')], 'flat');
    expect(g.map((x) => x.section?.id ?? null)).toEqual(['s1', null]);
    expect(g[1]!.lines[0]!.line.id).toBe('z');
  });

  it('dans un lot, les articles précèdent la main d’œuvre', () => {
    const l = [line('m', 1, 's1', 1, 100, { kind: 'labor' }), line('a', 2, 's1', 1, 200)];
    const g = buildLotGroups([sec('s1', 'A', 1)], l, 'lot');
    expect(g[0]!.lines.map((x) => x.line.id)).toEqual(['a', 'm']);
    expect(g[0]!.lines.map((x) => x.no)).toEqual(['1.1', '1.2']);
  });

  it('la main d’œuvre en % porte sur TOUS les articles du devis, pas ceux de son lot', () => {
    const l = [line('a', 1, 's1', 1, 1000), line('b', 2, 's2', 1, 1000), line('m', 3, 's1', 1, 0, { kind: 'labor', pct: 10 })];
    const g = buildLotGroups([sec('s1', 'A', 1), sec('s2', 'B', 2)], l, 'flat');
    expect(g[0]!.subtotal).toBe(1200); // 1000 + 10 % de 2000
    expect(g[1]!.subtotal).toBe(1000);
  });

  it('la somme des sous-totaux égale le sous-total du devis (aucun écart d’arrondi)', () => {
    const l = [line('a', 1, 's1', 3, 33.33), line('b', 2, 's2', 7, 0.07), line('c', 3, null, 1.5, 10.1), line('m', 4, 's2', 1, 0, { kind: 'labor', pct: 12.5 })];
    const g = buildLotGroups([sec('s1', 'A', 1), sec('s2', 'B', 2)], l, 'flat');
    const sum = Math.round(g.reduce((acc, x) => acc + x.subtotal * 100, 0));
    const all = computeLineAmounts(l);
    expect(sum).toBe(Math.round((all.articles + all.labor) * 100));
  });
});

describe('partitionBySection', () => {
  const items = [line('a', 3, 's1'), line('b', 1, 's2'), line('c', 2, null), line('d', 4, 's1')];
  it('un bloc par lot (même vide) puis les lignes sans lot, triées par position', () => {
    const p = partitionBySection([sec('s1', 'A', 1), sec('s2', 'B', 2), sec('s3', 'Vide', 3)], items);
    expect(p.map((x) => [x.section?.id ?? null, x.items.map((i) => i.id)])).toEqual([['s1', ['a', 'd']], ['s2', ['b']], ['s3', []], [null, ['c']]]);
  });
  it('sans lot : un seul bloc, même vide', () => {
    expect(partitionBySection([], items)).toHaveLength(1);
    expect(partitionBySection([], [])).toEqual([{ section: null, items: [] }]);
  });
});

describe('moveWithinGroup', () => {
  const l = [line('a', 1, 's1'), line('b', 2, 's2'), line('c', 3, 's1'), line('m', 4, 's1', 1, 0, { kind: 'labor' })];
  it('échange avec la voisine du même lot et du même type, en sautant les autres lots', () => {
    const r = moveWithinGroup(l, 'c', -1)!;
    expect(r.find((x) => x.id === 'c')!.position).toBe(1);
    expect(r.find((x) => x.id === 'a')!.position).toBe(3);
    expect(r.find((x) => x.id === 'b')!.position).toBe(2);
  });
  it('null au bord du groupe, pour un id inconnu, ou pour une main d’œuvre seule dans son lot', () => {
    expect(moveWithinGroup(l, 'a', -1)).toBeNull();
    expect(moveWithinGroup(l, 'c', 1)).toBeNull();
    expect(moveWithinGroup(l, 'zz', 1)).toBeNull();
    expect(moveWithinGroup(l, 'm', -1)).toBeNull();
  });
});
