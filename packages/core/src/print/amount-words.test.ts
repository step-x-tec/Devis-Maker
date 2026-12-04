import { describe, expect, it } from 'vitest';
import { amountInWords } from './amount-words';

const f = (n: number) => amountInWords(n, 'XOF', 'fr');
const e = (n: number) => amountInWords(n, 'XOF', 'en');

describe('amountInWords (français)', () => {
  it.each([
    [0, 'Zéro franc CFA'],
    [1, 'Un franc CFA'],
    [2, 'Deux francs CFA'],
    [16, 'Seize francs CFA'],
    [21, 'Vingt et un francs CFA'],
    [31, 'Trente et un francs CFA'],
    [70, 'Soixante-dix francs CFA'],
    [71, 'Soixante et onze francs CFA'],
    [72, 'Soixante-douze francs CFA'],
    [80, 'Quatre-vingts francs CFA'],
    [81, 'Quatre-vingt-un francs CFA'],
    [91, 'Quatre-vingt-onze francs CFA'],
    [99, 'Quatre-vingt-dix-neuf francs CFA'],
    [100, 'Cent francs CFA'],
    [101, 'Cent un francs CFA'],
    [180, 'Cent quatre-vingts francs CFA'],
    [200, 'Deux cents francs CFA'],
    [201, 'Deux cent un francs CFA'],
    [1000, 'Mille francs CFA'],
    [1001, 'Mille un francs CFA'],
    [1980, 'Mille neuf cent quatre-vingts francs CFA'],
    [2000, 'Deux mille francs CFA'],
    [80000, 'Quatre-vingt mille francs CFA'],
    [200000, 'Deux cent mille francs CFA'],
    [250500, 'Deux cent cinquante mille cinq cents francs CFA'],
    [1000000, 'Un million de francs CFA'],
    [2000000, 'Deux millions de francs CFA'],
    [1080000, 'Un million quatre-vingt mille francs CFA'],
    [200000000, 'Deux cents millions de francs CFA'],
    [80000000, 'Quatre-vingts millions de francs CFA'],
    [1500000000, 'Un milliard cinq cents millions de francs CFA'],
    [123456789, 'Cent vingt-trois millions quatre cent cinquante-six mille sept cent quatre-vingt-neuf francs CFA'],
  ])('%i → %s', (n, expected) => {
    expect(f(n)).toBe(expected);
  });

  it('arrondit comme l’affichage (XOF sans décimales) et refuse l’invalide', () => {
    expect(f(1234.5)).toBe('Mille deux cent trente-cinq francs CFA');
    expect(f(-1)).toBe('');
    expect(f(Number.NaN)).toBe('');
    expect(f(1e12)).toBe('');
    expect(f(999_999_999_999)).toContain('milliards');
  });

  it("« de » / « d' » après million et milliard, pas après un nombre qui continue", () => {
    expect(amountInWords(2_000_000, 'EUR', 'fr')).toBe("Deux millions d'euros");
    expect(amountInWords(1_000_000_000, 'XOF', 'fr')).toBe('Un milliard de francs CFA');
    expect(amountInWords(1_000_001, 'XOF', 'fr')).toBe('Un million un francs CFA');
    expect(amountInWords(1_000_000, 'XOF', 'en')).toBe('One million CFA francs');
  });
  it('anglais : « 1 cent » au singulier', () => {
    expect(amountInWords(1.01, 'EUR', 'en')).toBe('One euro and 1 cent');
    expect(amountInWords(1.02, 'EUR', 'en')).toBe('One euro and 2 cents');
  });
  it('autres devises : centimes pour les devises décimales, code ISO sinon', () => {
    expect(amountInWords(1250.5, 'EUR', 'fr')).toBe('Mille deux cent cinquante euros et 50 centimes');
    expect(amountInWords(5, 'GNF', 'fr')).toBe('Cinq GNF');
  });
});

describe('amountInWords (anglais)', () => {
  it.each([
    [0, 'Zero CFA francs'],
    [1, 'One CFA franc'],
    [21, 'Twenty-one CFA francs'],
    [100, 'One hundred CFA francs'],
    [101, 'One hundred and one CFA francs'],
    [1050, 'One thousand and fifty CFA francs'],
    [1234, 'One thousand two hundred and thirty-four CFA francs'],
    [2500000, 'Two million five hundred thousand CFA francs'],
  ])('%i → %s', (n, expected) => {
    expect(e(n)).toBe(expected);
  });
});
