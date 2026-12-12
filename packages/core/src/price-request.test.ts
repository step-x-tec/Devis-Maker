import { describe, expect, it } from 'vitest';
import {
  applyMarkup,
  buildRfqAnswer,
  defaultRequestLineIds,
  parseMarkup,
  parseSupplierPrice,
  priceRequestLink,
  priceRequestMessage,
  priceRequestState,
  rfqViewSchema,
} from './price-request';

describe('état d’une demande', () => {
  const now = new Date('2026-12-11T10:00:00Z');
  it('ouverte → expirée une fois la date passée', () => {
    expect(priceRequestState({ status: 'open', expires_at: '2026-12-12T00:00:00Z' }, now)).toBe('open');
    expect(priceRequestState({ status: 'open', expires_at: '2026-12-11T10:00:00Z' }, now)).toBe('expired');
  });
  it('une réponse reçue ne « expire » pas', () => {
    expect(priceRequestState({ status: 'submitted', expires_at: '2020-01-01T00:00:00Z' }, now)).toBe('submitted');
    expect(priceRequestState({ status: 'revoked', expires_at: '2030-01-01T00:00:00Z' }, now)).toBe('revoked');
  });
});

describe('saisie d’un prix', () => {
  it('accepte espaces, virgule, 2 décimales', () => {
    expect(parseSupplierPrice('12 500')).toBe(12500);
    expect(parseSupplierPrice('12500,5')).toBe(12500.5);
    expect(parseSupplierPrice('7 200.50')).toBe(7200.5);
    expect(parseSupplierPrice('12 500')).toBe(12500);
  });
  it('vide = ligne sans prix ; le reste invalide est refusé', () => {
    expect(parseSupplierPrice('')).toBeNull();
    expect(parseSupplierPrice('  ')).toBeNull();
    for (const bad of ['abc', '-5', '0', '0,00', '12,345', '1e5', '12 €', '1234567890123']) expect(parseSupplierPrice(bad)).toBe('invalid');
  });
});

describe('marge', () => {
  // Mêmes cas que supabase/tests/price_requests.sql : round(prix × (1 + marge/100), 2)
  it('cas de la base', () => {
    expect(applyMarkup(8500, 10)).toBe(9350);
    expect(applyMarkup(7200.5, 10)).toBe(7920.55);
    expect(applyMarkup(6000, 0)).toBe(6000);
  });
  it('arrondi au centime, demi vers le haut, sans erreur de virgule flottante', () => {
    expect(applyMarkup(0.05, 10)).toBe(0.06); // 0,055 → 0,06
    expect(applyMarkup(1.15, 10)).toBe(1.27); // 1,265 → 1,27
    expect(applyMarkup(100.01, 12.5)).toBe(112.51); // 112,51125
    expect(applyMarkup(999999999999.99, 0)).toBe(999999999999.99);
  });
  it('lecture de la marge saisie', () => {
    expect(parseMarkup('')).toBe(0);
    expect(parseMarkup('12,5')).toBe(12.5);
    expect(parseMarkup('1000')).toBe(1000);
    for (const bad of ['1001', '-1', 'x', '10,555']) expect(parseMarkup(bad)).toBeNull();
  });
});

describe('lignes proposées', () => {
  const items = [
    { id: 'a', kind: 'article', unit_price: 0 },
    { id: 'b', kind: 'article', unit_price: 500 },
    { id: 'c', kind: 'labor', unit_price: 0 },
  ];
  it('les articles sans prix d’abord, jamais la main d’œuvre', () => {
    expect(defaultRequestLineIds(items)).toEqual(['a']);
  });
  it('si tout est chiffré : tous les articles', () => {
    expect(defaultRequestLineIds([{ id: 'b', unit_price: '500' }, { id: 'c', kind: 'labor', unit_price: 0 }])).toEqual(['b']);
  });
});

describe('lien et message', () => {
  it('lien sans double barre', () => {
    expect(priceRequestLink('https://devispro.app/', 'ab')).toBe('https://devispro.app/prix/ab');
  });
  it('le message ne contient que le lien, l’entreprise et le fournisseur', () => {
    const m = priceRequestMessage({ company: 'Koné BTP', supplier: 'Moussa', title: 'Fournitures villa', link: 'https://x/prix/t', expiresOn: '25 déc. 2026' });
    expect(m).toContain('https://x/prix/t');
    expect(m).toContain('Koné BTP');
    expect(m).toContain('25 déc. 2026');
  });
});

describe('réponse du fournisseur', () => {
  it('au moins un prix', () => {
    const r = buildRfqAnswer([{ id: 'l1', price: '', note: '' }]);
    expect(r).toEqual({ ok: false, errors: {}, form: 'Indiquez au moins un prix.' });
  });
  it('erreurs par ligne', () => {
    const r = buildRfqAnswer([
      { id: 'l1', price: '12abc', note: '' },
      { id: 'l2', price: '500', note: '' },
    ]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors)).toEqual(['l1']);
  });
  it('envoie les prix chiffrés et laisse les vides à null', () => {
    const r = buildRfqAnswer([
      { id: 'l1', price: '8 500', note: ' Dangote ' },
      { id: 'l2', price: '', note: '' },
    ]);
    expect(r).toEqual({ ok: true, prices: [{ id: 'l1', price: 8500, note: 'Dangote' }, { id: 'l2', price: null, note: '' }] });
  });
});

describe('réponse de rfq_get', () => {
  const company = { name: 'Koné BTP', phone: null, email: null };
  it('lien expiré ou révoqué : aucune ligne', () => {
    expect(rfqViewSchema.safeParse({ state: 'expired', company }).success).toBe(true);
    expect(rfqViewSchema.safeParse({ state: 'revoked', company }).success).toBe(true);
  });
  it('demande ouverte : nombres reçus en texte convertis', () => {
    const r = rfqViewSchema.parse({
      state: 'open', company, title: 'T', supplier: 'S', note: null, currency: 'XOF', expires_at: '2026-12-25T00:00:00Z',
      lines: [{ id: 'l', label: 'Ciment', unit: 'sac', qty: '100.000', price: null, note: null }],
    });
    expect(r.state === 'open' && r.lines[0]?.qty).toBe(100);
  });
  it('refuse un état inconnu', () => {
    expect(rfqViewSchema.safeParse({ state: 'weird', company }).success).toBe(false);
  });
});
