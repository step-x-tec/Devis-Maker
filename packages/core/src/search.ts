import { normalizeTyped } from './confirm';

/**
 * Recherche dans une liste : sans casse ni accents, tous les mots saisis doivent se retrouver (dans n'importe quel champ).
 * « kouassi villa » trouve « Villa R+1 » du client « M. Kouassi ». Une saisie vide correspond à tout.
 */
export function makeMatcher(query: string): (...fields: Array<string | null | undefined>) => boolean {
  const words = normalizeTyped(query).split(' ').filter(Boolean);
  if (words.length === 0) return () => true;
  return (...fields) => {
    const hay = normalizeTyped(fields.filter(Boolean).join(' '));
    return words.every((w) => hay.includes(w));
  };
}
