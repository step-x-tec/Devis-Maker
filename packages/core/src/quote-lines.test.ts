import { describe, expect, it } from 'vitest';
import { duplicateLine, moveLine, moveWithinKind, nextPosition, orderLines, parseDecimal, renumber } from './quote-lines';

const L = (id: string, position: number) => ({ id, position, label: id });

describe('lignes de devis', () => {
  it('parseDecimal : virgule ou point, jamais négatif ni NaN', () => {
    expect(parseDecimal('12,5')).toBe(12.5);
    expect(parseDecimal('3.25')).toBe(3.25);
    expect(parseDecimal('')).toBe(0);
    expect(parseDecimal('abc')).toBe(0);
    expect(parseDecimal('-4')).toBe(0);
    expect(parseDecimal('Infinity')).toBe(0);
  });
  it('nextPosition : suit le maximum, même avec des trous', () => {
    expect(nextPosition([])).toBe(1);
    expect(nextPosition([L('a', 1), L('b', 7), L('c', 3)])).toBe(8);
  });
  it('renumber : 1..n dans l’ordre, sans muter la source', () => {
    const src = [L('a', 5), L('b', 2)];
    expect(renumber(src).map((l) => l.position)).toEqual([1, 2]);
    expect(src[0]!.position).toBe(5);
  });
  it('moveLine : échange avec la voisine, refuse les bords et les ids inconnus', () => {
    const src = [L('a', 1), L('b', 2), L('c', 3)];
    expect(moveLine(src, 'b', -1)!.map((l) => l.id)).toEqual(['b', 'a', 'c']);
    expect(moveLine(src, 'b', 1)!.map((l) => l.id)).toEqual(['a', 'c', 'b']);
    expect(moveLine(src, 'a', -1)).toBeNull();
    expect(moveLine(src, 'c', 1)).toBeNull();
    expect(moveLine(src, 'zzz', 1)).toBeNull();
    expect(src.map((l) => l.id)).toEqual(['a', 'b', 'c']);
  });
  it('duplicateLine : copie juste après l’original avec un nouvel id', () => {
    const src = [L('a', 1), L('b', 2)];
    const r = duplicateLine(src, 'a', 'x')!;
    expect(r.list.map((l) => l.id)).toEqual(['a', 'x', 'b']);
    expect(r.copy).toMatchObject({ id: 'x', label: 'a' });
    expect(duplicateLine(src, 'nope', 'y')).toBeNull();
    expect(src).toHaveLength(2);
  });
});

describe('articles puis main d\'œuvre', () => {
  const l = [
    { id: 'a', position: 1, kind: 'article' },
    { id: 'm', position: 2, kind: 'labor' },
    { id: 'b', position: 3, kind: 'article' },
    { id: 'n', position: 4, kind: 'labor' },
  ];
  it('orderLines : articles d\'abord, puis main d\'œuvre, chacun par position', () => {
    expect(orderLines(l).map((x) => x.id)).toEqual(['a', 'b', 'm', 'n']);
    expect(orderLines([{ id: 'x', position: 2 }, { id: 'y', position: 1 }]).map((x) => x.id)).toEqual(['y', 'x']);
  });
  it('moveWithinKind : échange avec la voisine du même type', () => {
    const r = moveWithinKind(l, 'b', -1)!;
    expect(orderLines(r).map((x) => x.id)).toEqual(['b', 'a', 'm', 'n']);
    const r2 = moveWithinKind(l, 'n', -1)!;
    expect(orderLines(r2).map((x) => x.id)).toEqual(['a', 'b', 'n', 'm']);
    expect(new Set(r2.map((x) => x.position)).size).toBe(4);
  });
  it('moveWithinKind : bord de groupe ou id inconnu → null', () => {
    expect(moveWithinKind(l, 'a', -1)).toBeNull();
    expect(moveWithinKind(l, 'n', 1)).toBeNull();
    expect(moveWithinKind(l, 'zz', 1)).toBeNull();
  });
});
