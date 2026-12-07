import { describe, expect, it } from 'vitest';
import { classifyWrite, isNetworkError } from './index';

const none = { error: null, rows: 1 };

describe('boîte d’envoi — classement des résultats', () => {
  it('reconnaît une coupure réseau, pas un refus du serveur', () => {
    expect(isNetworkError({ message: 'TypeError: Failed to fetch' })).toBe(true);
    expect(isNetworkError({ message: 'Load failed' })).toBe(true);
    expect(isNetworkError({ message: 'permission denied for table quotes', code: '42501' })).toBe(false);
    expect(isNetworkError({ message: 'timeout', code: '57014' })).toBe(false); // vrai code SQL : le serveur a répondu
  });

  it('réseau coupé : à rejouer plus tard', () => {
    expect(classifyWrite('update', 'direct', { error: { message: 'Failed to fetch' }, rows: 0 })).toBe('network');
  });

  it('refus du serveur : jamais rejoué à l’aveugle', () => {
    expect(classifyWrite('update', 'replay', { error: { message: 'devis verrouillé', code: 'P0001' }, rows: 0 })).toBe('refused');
    expect(classifyWrite('insert', 'direct', { error: { message: 'duplicate', code: '23505' }, rows: 0 })).toBe('refused'); // en direct, un doublon est une vraie erreur
  });

  it('rejeu d’une insertion déjà passée : réussite', () => {
    expect(classifyWrite('insert', 'replay', { error: { message: 'duplicate key', code: '23505' }, rows: 0 })).toBe('ok');
  });

  it('modification sans ligne touchée = refus silencieux de la base', () => {
    expect(classifyWrite('update', 'direct', { error: null, rows: 0 })).toBe('refused');
    expect(classifyWrite('update', 'replay', { error: null, rows: 0 })).toBe('refused');
  });

  it('suppression : 0 ligne est un refus en direct, mais un succès en rejeu (déjà supprimée)', () => {
    expect(classifyWrite('delete', 'direct', { error: null, rows: 0 })).toBe('refused');
    expect(classifyWrite('delete', 'replay', { error: null, rows: 0 })).toBe('ok');
  });

  it('cas normal', () => {
    expect(classifyWrite('insert', 'direct', { error: null, rows: 0 })).toBe('ok'); // une insertion ne renvoie pas de ligne
    expect(classifyWrite('update', 'direct', none)).toBe('ok');
    expect(classifyWrite('delete', 'direct', none)).toBe('ok');
  });
});
