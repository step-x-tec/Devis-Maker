import { hasFrenchBtpTerm } from './glossary';
import { normalize, sameDigits } from './text';

export type TranslationFlag = 'empty' | 'digits' | 'untranslated' | 'length';

export const FLAG_LABEL: Record<TranslationFlag, string> = {
  empty: 'Traduction vide',
  digits: 'Les chiffres ne correspondent pas au texte source',
  untranslated: 'Semble resté en français',
  length: 'Longueur anormale par rapport au texte source',
};

const FR_STOPWORDS = new Set(['de', 'du', 'des', 'la', 'les', 'et', 'pour', 'avec', 'sans', 'sur', 'dans', 'aux', 'une', 'ou', 'par']);
const ACCENTED = /[àâäçéèêëîïôöùûüœ]/i;

const words = (s: string) => normalize(s).split(/[^a-z0-9]+/).filter(Boolean);

/** Mots-outils français présents (« d'acier » et « l'eau » comptent via leur article élidé). */
function frenchStopwordHits(text: string): number {
  const n = normalize(text);
  const hits = new Set<string>();
  for (const w of words(n)) if (FR_STOPWORDS.has(w)) hits.add(w);
  if (/(^|\s)[dl] [a-z]{3,}/.test(n)) hits.add("d'/l'");
  return hits.size;
}

/** Le texte a-t-il des signes clairs d'être du français ? (sert à détecter une recopie à l'identique) */
export function looksFrench(text: string): boolean {
  return ACCENTED.test(text) || frenchStopwordHits(text) >= 1 || hasFrenchBtpTerm(text);
}

/**
 * Contrôles automatiques d'UNE traduction. Retourne `null` si rien d'anormal, sinon la raison.
 * Ces contrôles ne prouvent pas que la traduction est bonne : ils attrapent les erreurs
 * mécaniques les plus graves (un chiffre modifié change un prix ; un texte resté en français se voit chez le client).
 */
export function checkTranslation(source: string, target: string): TranslationFlag | null {
  const s = source.trim();
  const t = target.trim();
  if (!s) return null;
  if (!t) return 'empty';
  if (!sameDigits(s, t)) return 'digits';
  if (t.length > 3 * s.length + 40 || t.length < s.length * 0.2) return 'length';
  // Recopie à l'identique d'un texte français
  if (normalize(s) === normalize(t) && looksFrench(s)) return 'untranslated';
  // Phrase anglaise contenant encore plusieurs mots-outils français
  if (frenchStopwordHits(t) >= 2) return 'untranslated';
  return null;
}
