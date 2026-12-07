import type { TenantRole } from './domain';

/** Mot à taper pour confirmer les actions les plus lourdes. */
export const CONFIRM_WORDS = { delete: 'SUPPRIMER', void: 'ANNULER', revoke: 'RÉVOQUER' } as const;

/** Retire accents, casse et espaces superflus : « supprimer » = « SUPPRIMER », « revoquer » = « RÉVOQUER ». */
export function normalizeTyped(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** Vrai si la saisie correspond au mot demandé (insensible à la casse, aux accents et aux espaces autour). */
export function matchesTyped(input: string, word: string): boolean {
  const w = normalizeTyped(word);
  return w.length > 0 && normalizeTyped(input) === w;
}

/**
 * Qui peut supprimer un encaissement ou un chantier : propriétaire et administrateur, entreprise non suspendue.
 * Indication d'interface seulement : la base (RLS) reste l'autorité (migration 0011).
 */
export function canDeleteSensitive(role: TenantRole, suspended: boolean): boolean {
  return !suspended && (role === 'owner' || role === 'admin');
}
