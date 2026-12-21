/**
 * Métré : le détail qui justifie la QUANTITÉ d'une ligne de devis (surfaces, volumes, linéaires, nombres).
 *
 * Une ligne de métré = « Nombre × Longueur × Largeur × Hauteur », avec un signe : « + » ajoute, « − » déduit
 * (porte, fenêtre, trémie…). Les cases laissées vides ne comptent pas (un mur : Longueur × Hauteur ; une poutre : Nombre × Longueur).
 *
 *   quantité de la ligne de devis = Σ (signe × Nombre × Longueur × Largeur × Hauteur), arrondie au millième
 *
 * La quantité est ÉCRITE dans `quote_items.qty` : c'est la seule valeur lue par le calcul des totaux (`computeTotals` / trigger SQL).
 * Le métré sert à l'expliquer et à la recalculer ; il n'ajoute aucune autorité côté client (même principe que le sous-détail de prix).
 * Arithmétique entière (millièmes), arrondi « moitié vers le haut » : pas de dérive des nombres flottants.
 */
import { z } from 'zod';

export const METRE_MAX_ROWS = 60;
/** Chaque mesure : au plus 7 chiffres avant la virgule, 3 après. */
export const METRE_MAX_MEASURE = 9_999_999.999;
/** La colonne `quote_items.qty` est un numeric(12,3). */
export const METRE_MAX_QTY = 999_999_999.999;

const isMilli = (n: number) => Math.abs(n * 1000 - Math.round(n * 1000)) < 1e-6;
const measure = z.number().finite().min(0).max(METRE_MAX_MEASURE).refine(isMilli, 'Trois décimales au plus').nullable();

export const metreRowSchema = z.object({
  label: z.string().trim().max(120),
  sign: z.union([z.literal(1), z.literal(-1)]),
  /** Nombre d'éléments identiques */
  n: measure,
  /** Longueur, largeur, hauteur (en mètres) */
  l: measure,
  w: measure,
  h: measure,
});
export type MetreRow = z.infer<typeof metreRowSchema>;

export const metreSchema = z.object({
  v: z.literal(1),
  rows: z.array(metreRowSchema).max(METRE_MAX_ROWS),
});
export type Metre = z.infer<typeof metreSchema>;

export function parseMetre(value: unknown): Metre | null {
  if (value === null || value === undefined) return null;
  const r = metreSchema.safeParse(value);
  return r.success ? r.data : null;
}

const toMilli = (n: number): bigint => BigInt(Math.round(n * 1000));
/** Division entière arrondie « moitié vers le haut » (en valeur absolue : les déductions sont symétriques). */
const divRound = (num: bigint, den: bigint): bigint => (num >= 0n ? (num * 2n + den) / (den * 2n) : -((-num * 2n + den) / (den * 2n)));

/** Facteurs renseignés d'une ligne (les cases vides sont ignorées). */
const factors = (r: Pick<MetreRow, 'n' | 'l' | 'w' | 'h'>): number[] => [r.n, r.l, r.w, r.h].filter((x): x is number => x !== null);

/** Quantité d'une ligne de métré, en millièmes, signe compris. Aucune case renseignée = 0. */
function rowMilli(r: MetreRow): bigint {
  const f = factors(r);
  if (f.length === 0) return 0n;
  let product = 1n;
  for (const x of f) product *= toMilli(x);
  // k facteurs en millièmes : produit en millième^k ; on revient à des millièmes en divisant par 1000^(k-1)
  const milli = divRound(product, 1000n ** BigInt(f.length - 1));
  return r.sign === -1 ? -milli : milli;
}

export interface MetreResult {
  /** Quantité de chaque ligne, signe compris (une déduction est négative). */
  rows: number[];
  /** Σ des lignes « + » et Σ des déductions (valeur positive). */
  added: number;
  deducted: number;
  /** Quantité nette = ajouts − déductions (peut être négative si l'on déduit trop). */
  total: number;
  /** `total` est écrivable dans la quantité de la ligne : strictement positive et qui tient dans la colonne. */
  applicable: boolean;
}

export function computeMetre(rows: readonly MetreRow[]): MetreResult {
  const parts = rows.map(rowMilli);
  const added = parts.filter((p) => p > 0n).reduce((s, p) => s + p, 0n);
  const deducted = -parts.filter((p) => p < 0n).reduce((s, p) => s + p, 0n);
  const total = added - deducted;
  const n = (m: bigint) => Number(m) / 1000;
  return {
    rows: parts.map(n),
    added: n(added),
    deducted: n(deducted),
    total: n(total),
    applicable: total > 0n && n(total) <= METRE_MAX_QTY,
  };
}

/** Unité suggérée : une dimension = m (linéaire), deux = m², trois = m³, aucune = nombre. `null` si les lignes mélangent plusieurs types. */
export function metreUnit(rows: readonly MetreRow[]): 'u' | 'ml' | 'm²' | 'm³' | null {
  const kinds = new Set<number>();
  for (const r of rows) {
    if (factors(r).length === 0) continue;
    kinds.add([r.l, r.w, r.h].filter((x) => x !== null).length);
  }
  if (kinds.size !== 1) return null;
  return (['u', 'ml', 'm²', 'm³'] as const)[[...kinds][0]!] ?? null;
}

/**
 * Saisie d'une mesure (« 3,5 », « 12.250 », « 1 200 »). `null` = champ vide (case non utilisée),
 * `'invalid'` = à corriger (non numérique, négatif — la déduction se fait avec le signe —, plus de 3 décimales ou trop grand).
 */
export function parseMeasure(input: string): number | null | 'invalid' {
  const s = input.replace(/[\s  ]/g, '').replace(',', '.');
  if (s === '') return null;
  if (!/^\d+(\.\d{1,3})?$/.test(s)) return 'invalid';
  const v = Number(s);
  return v <= METRE_MAX_MEASURE ? v : 'invalid';
}

/** Écriture française d'une quantité (jusqu'à 3 décimales, sans zéros inutiles). */
export function formatQuantity(n: number): string {
  return n.toLocaleString('fr-FR', { maximumFractionDigits: 3 });
}
