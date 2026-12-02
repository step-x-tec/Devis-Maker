import { describe, expect, it } from 'vitest';
import {
  clientSchema,
  computeTotals,
  countryByCode,
  formatMoney,
  friendlyError,
  passwordSchema,
  quoteItemSchema,
  signupSchema,
  usagePercent,
} from './index';

describe('computeTotals — doit rester identique au trigger SQL', () => {
  // Mêmes valeurs que supabase/tests/security_regression.sql (section 4)
  const lines = [
    { qty: 2, unit_price: 1000 },
    { qty: 1, unit_price: 500.5 },
  ];

  it('TVA 18 %, sans remise', () => {
    expect(computeTotals(lines, 18, 0)).toEqual({
      subtotal: 2500.5,
      discount_amount: 0,
      tax_amount: 450.09,
      total: 2950.59,
    });
  });

  it('TVA 18 %, remise 10 %', () => {
    expect(computeTotals(lines, 18, 10)).toEqual({
      subtotal: 2500.5,
      discount_amount: 250.05,
      tax_amount: 405.08,
      total: 2655.53,
    });
  });

  it('devis vide', () => {
    expect(computeTotals([], 18, 10).total).toBe(0);
  });

  it("n'accumule pas d'erreur de virgule flottante", () => {
    const many = Array.from({ length: 1000 }, () => ({ qty: 1, unit_price: 0.1 }));
    expect(computeTotals(many, 0, 0).subtotal).toBe(100);
  });

  it('arrondit la ligne à la moitié supérieure (qty 3 décimales)', () => {
    // 1.005 × 1 = 1.005 → 1.01 (round half up, comme PostgreSQL)
    expect(computeTotals([{ qty: 1.005, unit_price: 1 }], 0, 0).subtotal).toBe(1.01);
  });

  it('TVA du Cameroun (19,25 %)', () => {
    expect(computeTotals([{ qty: 1, unit_price: 100000 }], 19.25, 0).tax_amount).toBe(19250);
  });
});

describe('formatMoney', () => {
  it('XOF sans décimales', () => {
    expect(formatMoney(1500, 'XOF').replace(/\s/g, ' ')).toMatch(/^1 500\s?F\s?CFA$/);
  });
});

describe('friendlyError', () => {
  it('traduit les erreurs du schéma', () => {
    expect(friendlyError(new Error('plan_limit_reached: clients'))).toMatch(/limite de clients/);
    expect(friendlyError({ message: 'quote_locked' })).toMatch(/accepté/);
    expect(friendlyError('Invalid login credentials')).toBe('E-mail ou mot de passe incorrect.');
    expect(friendlyError('new row violates row-level security policy for table "clients"')).toMatch(/pas le droit/);
  });
  it('ne divulgue pas les erreurs inconnues', () => {
    expect(friendlyError('relation "secret_table" does not exist')).toBe('Une erreur est survenue. Réessayez.');
  });
});

describe('schémas', () => {
  it('mot de passe : règles', () => {
    expect(passwordSchema.safeParse('court').success).toBe(false);
    expect(passwordSchema.safeParse('toutenminuscule1').success).toBe(false);
    expect(passwordSchema.safeParse('BonMotDePasse2026').success).toBe(true);
  });
  it("inscription : normalise l'e-mail", () => {
    const r = signupSchema.parse({ email: '  Test@Exemple.COM ', password: 'BonMotDePasse2026' });
    expect(r.email).toBe('test@exemple.com');
  });
  it('client : champs vides => null', () => {
    const r = clientSchema.parse({ name: ' Entreprise Kodjo ', email: '', phone: '', address: '', tax_id: '', notes: '' });
    expect(r).toEqual({ name: 'Entreprise Kodjo', email: null, phone: null, address: null, tax_id: null, notes: null });
  });
  it('ligne de devis : refuse les valeurs négatives', () => {
    expect(quoteItemSchema.safeParse({ label: 'Dalle', qty: -1, unit_price: 10 }).success).toBe(false);
    expect(quoteItemSchema.safeParse({ label: 'Dalle', qty: '2', unit_price: '10.5' }).success).toBe(true);
  });
});

describe('domaine', () => {
  it('pays inconnu => Togo', () => expect(countryByCode('ZZ').code).toBe('TG'));
  it('usagePercent', () => {
    expect(usagePercent(3, 5)).toBe(60);
    expect(usagePercent(10, null)).toBeNull();
    expect(usagePercent(9, 5)).toBe(100);
    expect(usagePercent(0, 0)).toBe(100);
  });
});
