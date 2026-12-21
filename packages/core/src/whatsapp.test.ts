import { describe, expect, it } from 'vitest';
import { invoiceMessage, quoteMessage, reminderMessage, whatsappNumber, whatsappUrl } from './whatsapp';

describe('whatsappNumber', () => {
  it('garde un numéro international écrit avec « + », espaces et tirets compris', () => {
    expect(whatsappNumber('+228 90 12 34 56', 'TG')).toBe('22890123456');
    expect(whatsappNumber('+233-24-123-4567', 'TG')).toBe('233241234567');
  });
  it('comprend le préfixe 00', () => {
    expect(whatsappNumber('00228 90123456', 'CI')).toBe('22890123456');
  });
  it("ajoute l'indicatif du pays de l'entreprise à un numéro local", () => {
    expect(whatsappNumber('90 12 34 56', 'TG')).toBe('22890123456');
    expect(whatsappNumber('77 123 45 67', 'SN')).toBe('221771234567');
  });
  it('garde le 0 de tête quand il fait partie du numéro (Côte d’Ivoire, Bénin)', () => {
    expect(whatsappNumber('07 12 34 56 78', 'CI')).toBe('2250712345678');
    expect(whatsappNumber('01 97 12 34 56', 'BJ')).toBe('2290197123456');
  });
  it('retire le 0 de tête quand c’est un préfixe national (Ghana, Nigeria, France)', () => {
    expect(whatsappNumber('024 123 4567', 'GH')).toBe('233241234567');
    expect(whatsappNumber('0803 123 4567', 'NG')).toBe('2348031234567');
    expect(whatsappNumber('06 12 34 56 78', 'FR')).toBe('33612345678');
  });
  it("accepte un numéro déjà écrit avec l'indicatif sans « + » seulement s'il est assez long", () => {
    expect(whatsappNumber('22890123456', 'TG')).toBe('22890123456');
    // 11 chiffres qui ne commencent pas par l'indicatif : pas un numéro togolais lisible
    expect(whatsappNumber('12345678901', 'TG')).toBeNull();
  });
  it('refuse le vide, le trop court, le trop long et le pays inconnu', () => {
    expect(whatsappNumber(null, 'TG')).toBeNull();
    expect(whatsappNumber('   ', 'TG')).toBeNull();
    expect(whatsappNumber('abc', 'TG')).toBeNull();
    expect(whatsappNumber('123', 'TG')).toBeNull();
    expect(whatsappNumber('+1234567890123456', 'TG')).toBeNull();
    expect(whatsappNumber('90123456', 'XX')).toBeNull();
  });
});

describe('whatsappUrl', () => {
  it('ouvre la conversation du client ou, sans numéro, le choix du contact', () => {
    expect(whatsappUrl('22890123456', 'Bonjour é')).toBe('https://wa.me/22890123456?text=Bonjour%20%C3%A9');
    expect(whatsappUrl(null, 'x')).toBe('https://wa.me/?text=x');
  });
});

describe('messages', () => {
  it('le devis donne numéro, objet, total et validité', () => {
    const m = quoteMessage({ company: 'Bâti Plus', client: 'M. Kofi', number: 'DEV-2026-0012', title: 'Villa R+1', total: 1_250_000, currency: 'XOF', validUntil: '31 janvier 2027' });
    expect(m).toContain('Bonjour M. Kofi,');
    expect(m).toContain('DEV-2026-0012 — Villa R+1');
    expect(m).toMatch(/1[\s  ]250[\s  ]000/);
    expect(m).toContain("valable jusqu'au 31 janvier 2027");
  });
  it('sans nom de client ni titre, le message reste correct', () => {
    const m = quoteMessage({ company: 'Bâti Plus', number: 'DEV-1', title: '  ', total: 100, currency: 'XOF' });
    expect(m.startsWith('Bonjour,\n')).toBe(true);
    expect(m).toContain('son devis DEV-1.');
    expect(m).not.toContain('valable');
  });
  it('la facture ajoute l’échéance et les moyens de paiement seulement s’ils existent', () => {
    const base = { company: 'Bâti Plus', number: 'FAC-2026-0003', label: 'Acompte 30 %', total: 375_000, currency: 'XOF' };
    expect(invoiceMessage(base)).not.toContain('Moyens de paiement');
    const full = invoiceMessage({ ...base, dueOn: '15 janvier 2027', payInfo: 'Mobile Money : 90 12 34 56' });
    expect(full).toContain('Échéance : 15 janvier 2027.');
    expect(full).toContain('Mobile Money : 90 12 34 56');
  });
  it('la relance annonce le reste dû et accorde le pluriel des jours', () => {
    const one = reminderMessage({ company: 'Bâti Plus', number: 'FAC-1', due: 50_000, currency: 'XOF', daysLate: 1 });
    expect(one).toContain('dépassée de 1 jour.');
    const many = reminderMessage({ company: 'Bâti Plus', number: 'FAC-1', due: 50_000, currency: 'XOF', daysLate: 12, client: 'Mme Ama' });
    expect(many).toContain('dépassée de 12 jours.');
    expect(many).toContain('Bonjour Mme Ama,');
    expect(many).toContain('déjà fait');
  });
});
