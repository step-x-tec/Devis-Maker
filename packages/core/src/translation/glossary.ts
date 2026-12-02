import { BTP_GLOSSARY } from './glossary-data';
import { normalize } from './text';

export interface GlossaryEntry {
  source: string;
  target: string;
}

const termRegexCache = new Map<string, RegExp>();
const escapeRe = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Le terme apparaît-il comme mot entier dans le texte déjà normalisé ?
 * Chaque mot du terme tolère un pluriel en « s » ou « x » (« semelles filantes » reconnaît « semelle filante »).
 */
export function containsTerm(normalizedText: string, normalizedTerm: string): boolean {
  if (!normalizedTerm) return false;
  let re = termRegexCache.get(normalizedTerm);
  if (!re) {
    const body = normalizedTerm
      .split(' ')
      .map((w) => `${escapeRe(w)}(?:s|x)?`)
      .join(' ');
    re = new RegExp(`(?:^|[^a-z0-9])${body}(?![a-z0-9])`);
    termRegexCache.set(normalizedTerm, re);
  }
  return re.test(normalizedText);
}

const NORMALIZED_BUILTIN = BTP_GLOSSARY.map(([fr, en]) => ({ key: normalize(fr), source: fr, target: en }));

/** Taille maximale du glossaire intégré injecté dans une requête (les termes les plus longs d'abord). */
const MAX_BUILTIN_IN_PROMPT = 70;

export interface RelevantGlossary {
  /** Termes imposés par l'entreprise : prioritaires sur tout le reste. */
  tenant: GlossaryEntry[];
  /** Termes du glossaire BTP intégré qui apparaissent dans le texte. */
  builtin: GlossaryEntry[];
}

/**
 * Sélectionne UNIQUEMENT les termes présents dans les textes à traduire : le prompt reste court
 * (moins de jetons, moins d'erreurs) et chaque terme injecté est pertinent.
 */
export function relevantGlossary(texts: readonly string[], tenantEntries: readonly GlossaryEntry[] = []): RelevantGlossary {
  const haystack = normalize(texts.join('\n'));

  const tenant = tenantEntries.filter((e) => containsTerm(haystack, normalize(e.source)));
  const tenantKeys = new Set(tenant.map((e) => normalize(e.source)));

  const matched = NORMALIZED_BUILTIN.filter((e) => !tenantKeys.has(e.key) && containsTerm(haystack, e.key));

  // Un terme court déjà couvert par un terme plus long retenu (« semelle » dans « semelle filante ») est omis :
  // on n'ajoute pas de bruit, et le modèle voit l'appellation complète.
  matched.sort((a, b) => b.key.length - a.key.length);
  const kept: typeof matched = [];
  for (const e of matched) {
    if (kept.length >= MAX_BUILTIN_IN_PROMPT) break;
    const covered = kept.some((k) => k.key !== e.key && containsTerm(k.key, e.key));
    if (!covered) kept.push(e);
  }

  return {
    tenant,
    builtin: kept.map((e) => ({ source: e.source, target: e.target })),
  };
}

const CHANGING_TERMS = NORMALIZED_BUILTIN.filter((e) => e.key.length >= 4 && e.key !== normalize(e.target));

/**
 * Le texte contient-il un terme BTP français dont l'équivalent anglais est DIFFÉRENT ?
 * (« cable », « transport » s'écrivent pareil dans les deux langues : ils ne comptent pas.)
 */
export function hasFrenchBtpTerm(text: string): boolean {
  const n = normalize(text);
  return CHANGING_TERMS.some((e) => containsTerm(n, e.key));
}
