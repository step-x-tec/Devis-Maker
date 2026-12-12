import { describe, expect, it } from 'vitest';
import { formatMoney, splitMoney } from './money';

describe('splitMoney', () => {
  it('sépare le nombre et la devise (franc CFA : devise après)', () => {
    const r = splitMoney(18_500_000, 'XOF');
    expect(r.value.replace(/[\s  ]/g, '')).toBe('18500000');
    expect(r.unit).toBe('F CFA'.replace(' ', r.unit.includes(' ') ? ' ' : ' '));
    expect(r.unitFirst).toBe(false);
  });
  it('reste cohérent avec formatMoney : nombre + devise = montant complet', () => {
    for (const [n, c] of [[0, 'XOF'], [1234.5, 'EUR'], [1_000_000, 'XAF'], [99.9, 'USD'], [-250_000, 'XOF']] as const) {
      const r = splitMoney(n, c);
      const rebuilt = (r.unitFirst ? `${r.unit}${r.value}` : `${r.value} ${r.unit}`).replace(/[\s  ]/g, '');
      expect(rebuilt).toBe(formatMoney(n, c).replace(/[\s  ]/g, ''));
    }
  });
  it('ne perd jamais le nombre', () => {
    expect(splitMoney(0, 'XOF').value).toBe('0');
    expect(splitMoney(1234.5, 'EUR').value.replace(/[\s  ]/g, '')).toBe('1234,50');
  });
});
