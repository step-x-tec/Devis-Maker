import { describe, expect, it } from 'vitest';
import { templateEditSchema, templateLineSchema } from './schemas';

describe('templateEditSchema', () => {
  it('nettoie le nom, le métier et les conditions vides', () => {
    const r = templateEditSchema.parse({ name: '  Salle de bain  ', trade: '  ', notes: '   ' });
    expect(r).toEqual({ name: 'Salle de bain', trade: null, notes: null });
  });
  it('refuse un nom vide ou trop long', () => {
    expect(templateEditSchema.safeParse({ name: ' ', trade: '', notes: '' }).success).toBe(false);
    expect(templateEditSchema.safeParse({ name: 'x'.repeat(121), trade: '', notes: '' }).success).toBe(false);
  });
  it('limite les conditions à 4000 caractères (contrainte SQL)', () => {
    expect(templateEditSchema.safeParse({ name: 'A', trade: '', notes: 'x'.repeat(4001) }).success).toBe(false);
    expect(templateEditSchema.safeParse({ name: 'A', trade: '', notes: 'x'.repeat(4000) }).success).toBe(true);
  });
});

describe('templateLineSchema', () => {
  it('accepte une ligne valide, quantité et prix en nombre', () => {
    expect(templateLineSchema.parse({ label: ' Prise 16A ', unit: 'u', qty: '3', unit_price: 1500 })).toEqual({ label: 'Prise 16A', unit: 'u', qty: 3, unit_price: 1500 });
  });
  it('refuse désignation vide, quantité ou prix négatifs, unité trop longue', () => {
    expect(templateLineSchema.safeParse({ label: '', unit: 'u', qty: 1, unit_price: 0 }).success).toBe(false);
    expect(templateLineSchema.safeParse({ label: 'A', unit: 'u', qty: -1, unit_price: 0 }).success).toBe(false);
    expect(templateLineSchema.safeParse({ label: 'A', unit: 'u', qty: 1, unit_price: -5 }).success).toBe(false);
    expect(templateLineSchema.safeParse({ label: 'A', unit: 'x'.repeat(21), qty: 1, unit_price: 0 }).success).toBe(false);
  });
  it('refuse les valeurs non numériques', () => {
    expect(templateLineSchema.safeParse({ label: 'A', unit: 'u', qty: 'abc', unit_price: 0 }).success).toBe(false);
  });
});
