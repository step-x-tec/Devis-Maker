/**
 * Lots (chapitres) d'un devis : regroupement des lignes, numérotation imprimée et sous-total de chaque lot.
 * Un lot n'a aucun montant propre : son sous-total est la somme de ses lignes (mêmes montants que `computeLineAmounts`,
 * donc que la base) ; les totaux du devis ne dépendent pas des lots.
 */
import { orderLines } from './quote-lines';
import { computeLineAmounts, type QuoteLineInput } from './totals';

export const NUMBERING_STYLES = [
  { id: 'flat', name: '1, 2, 3…', example: 'Numéros continus, lots en simples titres' },
  { id: 'lot', name: '1 → 1.1, 1.2', example: 'Numéro du lot puis de la ligne' },
  { id: 'roman', name: 'I → I.1, I.2', example: 'Chapitres en chiffres romains' },
  { id: 'hundreds', name: '100 → 101, 102', example: 'Lots par centaines (bordereaux BTP)' },
  { id: 'none', name: 'Sans numéro', example: 'Aucune numérotation imprimée' },
] as const;
export type NumberingStyle = (typeof NUMBERING_STYLES)[number]['id'];
export const isNumberingStyle = (v: unknown): v is NumberingStyle => NUMBERING_STYLES.some((s) => s.id === v);
/** Valeur inconnue (ancienne donnée) → numérotation continue : l'impression ne casse jamais. */
export const resolveNumbering = (v: unknown): NumberingStyle => (isNumberingStyle(v) ? v : 'flat');

export const MAX_SECTION_TITLE = 160;
/** Nombre de lots maximum affichables dans un devis (garde-fou d'interface ; la base plafonne autrement). */
export const MAX_SECTIONS_PER_QUOTE = 60;

/** 1 → I, 4 → IV, 2026 → MMXXVI. Hors 1..3999 : le nombre en chiffres arabes (jamais de plantage). */
export function toRoman(n: number): string {
  if (!Number.isInteger(n) || n < 1 || n > 3999) return String(n);
  const table: Array<[number, string]> = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let rest = n;
  let out = '';
  for (const [v, s] of table) {
    while (rest >= v) {
      out += s;
      rest -= v;
    }
  }
  return out;
}

export interface SectionLike {
  id: string;
  title: string;
  position: number;
}
export interface GroupableLine extends QuoteLineInput {
  id: string;
  position: number;
  section_id: string | null;
}

export interface LotLine<L> {
  line: L;
  /** Numéro imprimé selon le style choisi (vide si « sans numéro »). */
  no: string;
  /** Montant HT de la ligne, avant remise (même calcul que la base). */
  amount: number;
}
export interface LotGroup<S, L> {
  /** null = lignes sans lot (placées après les lots). */
  section: S | null;
  /** Numéro du lot imprimé : « I », « 1 », « 200 »… ; vide pour le style continu ou sans numéro. */
  code: string;
  lines: LotLine<L>[];
  /** Somme des lignes du lot (HT, avant remise). */
  subtotal: number;
}

const toCents = (n: number) => Math.round(n * 100);

/** Ordre des lots : par position, puis dans l'ordre reçu (stable). */
export function orderSections<S extends { position: number }>(sections: readonly S[]): S[] {
  return sections.map((s, i) => ({ s, i })).sort((a, b) => a.s.position - b.s.position || a.i - b.i).map((x) => x.s);
}

/** Position du prochain lot ajouté à la fin. */
export function nextSectionPosition(sections: readonly { position: number }[]): number {
  return sections.reduce((max, s) => Math.max(max, s.position), 0) + 1;
}

/**
 * Regroupe les lignes par lot et les numérote.
 *  - Sans aucun lot, il n'y a qu'un groupe (`section: null`) et tous les styles de numérotation, sauf « sans numéro », deviennent 1, 2, 3…
 *  - Avec des lots : un groupe par lot (même vide), puis un groupe « sans lot » s'il reste des lignes. Dans un groupe, les articles
 *    précèdent la main d'œuvre (comme partout ailleurs), chacun dans l'ordre des positions.
 *  - Une ligne qui vise un lot inconnu (supprimé entre-temps) est traitée comme « sans lot ».
 */
export function buildLotGroups<S extends SectionLike, L extends GroupableLine>(sections: readonly S[], lines: readonly L[], style: NumberingStyle): LotGroup<S, L>[] {
  const ordered = orderSections(sections);
  const known = new Set(ordered.map((s) => s.id));
  const amounts = computeLineAmounts(lines);
  const amountOf = new Map(lines.map((l, i) => [l.id, amounts.amounts[i]!]));

  const buckets: Array<{ section: S | null; lines: L[] }> = ordered.map((s) => ({ section: s, lines: [] }));
  const byId = new Map(buckets.map((b) => [b.section!.id, b]));
  const loose: L[] = [];
  for (const l of orderLines(lines)) {
    const target = l.section_id && known.has(l.section_id) ? byId.get(l.section_id) : undefined;
    (target ? target.lines : loose).push(l);
  }
  if (loose.length > 0 || buckets.length === 0) buckets.push({ section: null, lines: loose });

  const hasLots = ordered.length > 0;
  const effective: NumberingStyle = !hasLots && style !== 'none' ? 'flat' : style;

  let counter = 0; // numérotation continue
  return buckets.map((b, gi) => {
    const lotNo = gi + 1;
    const code = hasLots && b.section ? lotCode(effective, lotNo) : '';
    const out = b.lines.map((line, li): LotLine<L> => {
      counter += 1;
      return { line, no: lineNo(effective, hasLots && b.section !== null, lotNo, li + 1, counter, code), amount: amountOf.get(line.id) ?? 0 };
    });
    const subtotal = out.reduce((s, x) => s + toCents(x.amount), 0) / 100;
    return { section: b.section, code, lines: out, subtotal };
  });
}

function lotCode(style: NumberingStyle, lotNo: number): string {
  if (style === 'lot') return String(lotNo);
  if (style === 'roman') return toRoman(lotNo);
  if (style === 'hundreds') return String((lotNo + 0) * 100);
  return '';
}

function lineNo(style: NumberingStyle, inLot: boolean, lotNo: number, inLotNo: number, continuous: number, code: string): string {
  if (style === 'none') return '';
  if (style === 'flat' || !inLot) return String(continuous);
  if (style === 'hundreds') return inLotNo <= 99 ? String(lotNo * 100 + inLotNo) : `${code}.${inLotNo}`;
  return `${code}.${inLotNo}`;
}

export interface SectionPart<S, T> {
  section: S | null;
  items: T[];
}

/**
 * Répartit des lignes (déjà filtrées, ex. les articles seuls) par lot, pour l'affichage de l'éditeur : un bloc par lot dans l'ordre
 * (même vide, pour pouvoir y ajouter une ligne), puis les lignes sans lot. Sans aucun lot : un seul bloc `section: null`.
 * L'ordre des lignes dans un bloc est celui des positions.
 */
export function partitionBySection<S extends SectionLike, T extends { position: number; section_id: string | null }>(sections: readonly S[], items: readonly T[]): SectionPart<S, T>[] {
  const ordered = orderSections(sections);
  const byPos = [...items].sort((a, b) => a.position - b.position);
  const known = new Set(ordered.map((s) => s.id));
  const parts: SectionPart<S, T>[] = ordered.map((s) => ({ section: s, items: byPos.filter((i) => i.section_id === s.id) }));
  const loose = byPos.filter((i) => !i.section_id || !known.has(i.section_id));
  if (loose.length > 0 || parts.length === 0) parts.push({ section: null, items: loose });
  return parts;
}
