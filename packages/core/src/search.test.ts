import { describe, expect, it } from 'vitest';
import { makeMatcher } from './search';

describe('makeMatcher', () => {
  it('ignore casse et accents', () => {
    expect(makeMatcher('eloi')('Éloi 7')).toBe(true);
    expect(makeMatcher('ÉLOI')('eloi')).toBe(true);
  });
  it('exige tous les mots, dans n’importe quel champ', () => {
    const m = makeMatcher('kouassi villa');
    expect(m('Villa R+1', 'DEV-2026-0042', 'M. Kouassi')).toBe(true);
    expect(m('Villa R+1', null, 'M. Mensah')).toBe(false);
  });
  it('une saisie vide ou d’espaces correspond à tout', () => {
    expect(makeMatcher('')('x')).toBe(true);
    expect(makeMatcher('   ')()).toBe(true);
  });
  it('champs absents ignorés', () => {
    expect(makeMatcher('abc')(null, undefined, 'xxabcxx')).toBe(true);
    expect(makeMatcher('abc')(null, undefined)).toBe(false);
  });
});
