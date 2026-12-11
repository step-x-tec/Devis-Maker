/**
 * Opérations pures sur les lignes d'un devis (aucune dépendance, entièrement testées).
 * L'éditeur les utilise pour que la logique d'ordre/duplication ne vive pas dans un composant React.
 */

/** Nombre saisi (virgule ou point) → nombre ≥ 0 ; toute saisie invalide vaut 0 (l'affichage ne plante jamais). */
export function parseDecimal(input: string): number {
  const n = Number(input.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

/** Position de la prochaine ligne ajoutée à la fin. */
export function nextPosition(lines: readonly { position: number }[]): number {
  return lines.reduce((max, l) => Math.max(max, l.position), 0) + 1;
}

/** Renumérote 1..n dans l'ordre de la liste. */
export function renumber<T extends { position: number }>(lines: readonly T[]): T[] {
  return lines.map((l, i) => ({ ...l, position: i + 1 }));
}

/** Échange une ligne avec sa voisine ; `null` si le déplacement est impossible (bord de la liste, id inconnu). */
export function moveLine<T extends { id: string }>(lines: readonly T[], id: string, dir: -1 | 1): T[] | null {
  const list = [...lines];
  const i = list.findIndex((l) => l.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return null;
  [list[i], list[j]] = [list[j]!, list[i]!];
  return list;
}

/** Insère une copie (nouvel id) juste après la ligne d'origine ; `null` si l'id est inconnu. */
export function duplicateLine<T extends { id: string }>(lines: readonly T[], id: string, newId: string): { list: T[]; copy: T } | null {
  const list = [...lines];
  const i = list.findIndex((l) => l.id === id);
  if (i < 0) return null;
  const copy = { ...list[i]!, id: newId };
  list.splice(i + 1, 0, copy);
  return { list, copy };
}

/** Ordre d'affichage, d'impression et de suivi : d'abord les articles, puis la main d'œuvre, chacun dans l'ordre des positions. */
export function orderLines<T extends { kind?: string; position: number }>(lines: readonly T[]): T[] {
  const rank = (l: T) => (l.kind === 'labor' ? 1 : 0);
  return [...lines].sort((a, b) => rank(a) - rank(b) || a.position - b.position);
}

/**
 * Déplace une ligne parmi celles du MÊME type (articles entre eux, main d'œuvre entre elle) en échangeant les positions
 * des deux voisines ; `null` si le déplacement est impossible. Les positions restent uniques et ne changent que pour ces deux lignes.
 */
export function moveWithinKind<T extends { id: string; kind?: string; position: number }>(lines: readonly T[], id: string, dir: -1 | 1): T[] | null {
  const me = lines.find((l) => l.id === id);
  if (!me) return null;
  const group = lines.filter((l) => (l.kind === 'labor') === (me.kind === 'labor')).sort((a, b) => a.position - b.position);
  const i = group.findIndex((l) => l.id === id);
  const other = group[i + dir];
  if (!other) return null;
  return lines.map((l) => (l.id === me.id ? { ...l, position: other.position } : l.id === other.id ? { ...l, position: me.position } : l));
}

/**
 * Déplace une ligne parmi celles du MÊME type ET du MÊME lot (ce que l'écran affiche comme voisines) en échangeant leurs positions ;
 * `null` si le déplacement est impossible. Sans lot (`section_id` absent ou null), se comporte comme `moveWithinKind` sur les lignes sans lot.
 */
export function moveWithinGroup<T extends { id: string; kind?: string; position: number; section_id?: string | null }>(lines: readonly T[], id: string, dir: -1 | 1): T[] | null {
  const me = lines.find((l) => l.id === id);
  if (!me) return null;
  const group = lines
    .filter((l) => (l.kind === 'labor') === (me.kind === 'labor') && (l.section_id ?? null) === (me.section_id ?? null))
    .sort((a, b) => a.position - b.position);
  const other = group[group.findIndex((l) => l.id === id) + dir];
  if (!other) return null;
  return lines.map((l) => (l.id === me.id ? { ...l, position: other.position } : l.id === other.id ? { ...l, position: me.position } : l));
}
