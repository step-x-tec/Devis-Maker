import { describe, expect, it } from 'vitest';
import { canDeleteSensitive, CONFIRM_WORDS, matchesTyped, normalizeTyped } from './confirm';

describe('matchesTyped', () => {
  it('accepte le mot exact, sans tenir compte de la casse ni des espaces autour', () => {
    expect(matchesTyped('SUPPRIMER', CONFIRM_WORDS.delete)).toBe(true);
    expect(matchesTyped('  supprimer ', CONFIRM_WORDS.delete)).toBe(true);
  });
  it('ignore les accents', () => {
    expect(matchesTyped('revoquer', CONFIRM_WORDS.revoke)).toBe(true);
    expect(matchesTyped('Révoquer', 'REVOQUER')).toBe(true);
  });
  it('refuse une saisie vide, partielle ou différente', () => {
    expect(matchesTyped('', 'SUPPRIMER')).toBe(false);
    expect(matchesTyped('SUPPRIM', 'SUPPRIMER')).toBe(false);
    expect(matchesTyped('SUPPRIMERR', 'SUPPRIMER')).toBe(false);
    expect(matchesTyped('SUPPR IMER', 'SUPPRIMER')).toBe(false);
  });
  it('un mot attendu vide ne valide jamais rien', () => {
    expect(matchesTyped('', '')).toBe(false);
    expect(matchesTyped('  ', ' ')).toBe(false);
  });
  it('fonctionne avec le nom d’un chantier (espaces multiples réduits)', () => {
    expect(matchesTyped('villa   r+1', 'Villa R+1')).toBe(true);
  });
  it('normalise de façon stable', () => {
    expect(normalizeTyped('  École  Primaire ')).toBe('ecole primaire');
  });
});

describe('canDeleteSensitive', () => {
  it('propriétaire et admin seulement', () => {
    expect(canDeleteSensitive('owner', false)).toBe(true);
    expect(canDeleteSensitive('admin', false)).toBe(true);
    expect(canDeleteSensitive('member', false)).toBe(false);
    expect(canDeleteSensitive('viewer', false)).toBe(false);
  });
  it('jamais si l’entreprise est suspendue', () => {
    expect(canDeleteSensitive('owner', true)).toBe(false);
  });
});
