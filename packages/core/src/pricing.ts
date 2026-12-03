/**
 * Sous-détail de prix d'une ligne de devis (déboursé → prix de vente unitaire).
 *
 *   déboursé sec      = Σ (quantité × coût) de chaque composant (matériaux, main d'œuvre, matériel, divers)
 *   frais généraux    = déboursé sec × fg %
 *   coût de revient   = déboursé sec + frais généraux
 *   marge (bénéfice)  = coût de revient × marge %
 *   prix unitaire     = coût de revient + marge
 *
 * Le prix unitaire calculé est ÉCRIT dans `quote_items.unit_price` : c'est la seule valeur lue par le calcul des
 * totaux (`computeTotals` / trigger SQL). Le sous-détail sert à l'expliquer et à le recalculer ; il n'ajoute
 * aucune autorité côté client. Arithmétique entière (centimes), arrondi « moitié vers le haut » comme PostgreSQL.
 */
import { z } from 'zod';

export const COMPONENT_KINDS = ['material', 'labor', 'equipment', 'other'] as const;
export type ComponentKind = (typeof COMPONENT_KINDS)[number];

export const COMPONENT_KIND_LABELS: Record<ComponentKind, string> = {
  material: 'Matériaux',
  labor: "Main d'œuvre",
  equipment: 'Matériel',
  other: 'Divers',
};

export const MAX_COMPONENTS = 40;

export const componentSchema = z.object({
  kind: z.enum(COMPONENT_KINDS),
  label: z.string().trim().max(120),
  unit: z.string().trim().max(20),
  qty: z.number().finite().min(0).max(9_999_999),
  cost: z.number().finite().min(0).max(999_999_999_999),
});
export type BreakdownComponent = z.infer<typeof componentSchema>;

export const breakdownSchema = z.object({
  v: z.literal(1),
  fg_pct: z.number().finite().min(0).max(100),
  margin_pct: z.number().finite().min(0).max(100),
  components: z.array(componentSchema).max(MAX_COMPONENTS),
});
export type Breakdown = z.infer<typeof breakdownSchema>;

export interface BreakdownResult {
  /** Déboursé sec par nature de composant */
  byKind: Record<ComponentKind, number>;
  direct: number;
  overhead: number;
  costPrice: number;
  margin: number;
  /** Prix de vente unitaire (à écrire dans quote_items.unit_price) */
  unitPrice: number;
  /** Coefficient de vente = prix unitaire ÷ déboursé sec (0 si déboursé nul) */
  coefficient: number;
}

const toMilli = (n: number): bigint => BigInt(Math.round(n * 1000));
const toCents = (n: number): bigint => BigInt(Math.round(n * 100));
const toHundredths = (n: number): bigint => BigInt(Math.round(n * 100));
const fromCents = (c: bigint): number => Number(c) / 100;
const divRound = (num: bigint, den: bigint): bigint => (num * 2n + den) / (den * 2n);

export function emptyBreakdown(): Breakdown {
  return { v: 1, fg_pct: 0, margin_pct: 0, components: [] };
}

/** Lit un JSON venant de la base : renvoie null si absent ou invalide (jamais d'exception). */
export function parseBreakdown(value: unknown): Breakdown | null {
  if (value === null || value === undefined) return null;
  const r = breakdownSchema.safeParse(value);
  return r.success ? r.data : null;
}

export function computeBreakdown(b: Breakdown): BreakdownResult {
  const kinds: Record<ComponentKind, bigint> = { material: 0n, labor: 0n, equipment: 0n, other: 0n };
  for (const c of b.components) {
    // qty (×1000) × coût (×100) = ×100000 → arrondi au centime (÷1000)
    kinds[c.kind] += divRound(toMilli(c.qty) * toCents(c.cost), 1000n);
  }
  const direct = kinds.material + kinds.labor + kinds.equipment + kinds.other;
  const overhead = divRound(direct * toHundredths(b.fg_pct), 10000n);
  const cost = direct + overhead;
  const margin = divRound(cost * toHundredths(b.margin_pct), 10000n);
  const unit = cost + margin;
  return {
    byKind: {
      material: fromCents(kinds.material),
      labor: fromCents(kinds.labor),
      equipment: fromCents(kinds.equipment),
      other: fromCents(kinds.other),
    },
    direct: fromCents(direct),
    overhead: fromCents(overhead),
    costPrice: fromCents(cost),
    margin: fromCents(margin),
    unitPrice: fromCents(unit),
    coefficient: direct === 0n ? 0 : Math.round((Number(unit) / Number(direct)) * 1000) / 1000,
  };
}

/** Taux enregistré (métier + heure/jour) → composant « main d'œuvre ». Le taux est COPIÉ : modifier le taux plus tard ne change pas un devis déjà établi. */
export function laborComponent(rate: { trade: string; unit: string; rate: number }, qty = 1): BreakdownComponent {
  return { kind: 'labor', label: rate.trade, unit: rate.unit, qty, cost: rate.rate };
}
