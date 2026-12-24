/**
 * Suivi de chantier : avancement par ligne, dépenses réelles et bilan (marge à date).
 *
 * Tout est calculé ICI, côté client et en pur (aucune vue SQL : le socle de sécurité les interdit).
 * Les montants du devis restent l'autorité de `computeTotals` / `private.compute_quote_totals` ; ce module
 * ne fait que les LIRE (qty × prix unitaire) pour valoriser l'avancement. Rien n'est jamais écrit par ce calcul.
 *
 * Arithmétique entière (centimes), arrondi « moitié vers le haut » comme PostgreSQL, comme `totals.ts`.
 * Tous les montants du bilan sont HORS TAXES (la TVA n'est ni un produit ni une charge du chantier).
 */
import { z } from 'zod';
import { COMPONENT_KINDS, computeBreakdown, parseBreakdown, type ComponentKind } from './pricing';
import { computeLineAmounts } from './totals';

export const PROJECT_STATUSES = ['active', 'paused', 'done'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];
export const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = {
  active: 'En cours',
  paused: 'En pause',
  done: 'Terminé',
};

/** Date locale au format AAAA-MM-JJ (et non UTC : un chantier saisi le soir ne doit pas passer au lendemain). */
export function toIsoDate(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Raccourcis d'avancement proposés en un geste (0 / 25 / 50 / 75 / 100 %). */
export const PROGRESS_STEPS = [0, 25, 50, 75, 100] as const;

const emptyToNull = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide');
const validDate = isoDate.refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)), 'Date invalide');

export const projectSchema = z
  .object({
    name: z.string().trim().min(1, 'Nom requis').max(200),
    started_on: validDate,
    due_on: z.preprocess(emptyToNull, validDate.nullable()).default(null),
    notes: z.preprocess(emptyToNull, z.string().trim().max(4000).nullable()).default(null),
  })
  .refine((p) => p.due_on === null || p.due_on >= p.started_on, {
    path: ['due_on'],
    message: "L'échéance doit suivre le démarrage",
  });
export type ProjectInput = z.infer<typeof projectSchema>;

/** Même bornes que les contraintes SQL de `project_expenses` (numeric(14,2), numeric(12,3), date ≥ 2000). */
export const expenseSchema = z.object({
  incurred_on: validDate.refine((s) => s >= '2000-01-01', 'Date invalide'),
  kind: z.enum(COMPONENT_KINDS, { error: 'Nature invalide' }),
  label: z.string().trim().min(1, 'Libellé requis').max(200, 'Au plus 200 caractères'),
  amount: z.coerce.number({ error: 'Montant invalide (chiffres uniquement)' }).finite('Montant invalide').gt(0, 'Montant > 0').max(999_999_999_999.99, 'Montant trop élevé'),
  qty: z
    .preprocess(emptyToNull, z.coerce.number({ error: 'Quantité invalide (chiffres uniquement)' }).finite('Quantité invalide').min(0, 'Quantité ≥ 0').max(999_999_999.999, 'Quantité trop grande').nullable())
    .default(null),
  unit: z.preprocess(emptyToNull, z.string().trim().max(20, 'Au plus 20 caractères').nullable()).default(null),
  supplier: z.preprocess(emptyToNull, z.string().trim().max(120, 'Au plus 120 caractères').nullable()).default(null),
});
export type ExpenseInput = z.infer<typeof expenseSchema>;

// ---------------------------------------------------------------------------------------------------------------------

export interface ProjectItem {
  id: string;
  qty: number;
  unit_price: number;
  /** Absent = article. Main d'œuvre isolée (migration 0009) : fixe, ou en % du total des articles si `pct` est renseigné. */
  kind?: 'article' | 'labor';
  pct?: number | null;
  /** Article acheté par le client : la ligne vaut 0 au devis et n'a pas de budget d'achat pour l'entreprise. */
  client_supplied?: boolean | null;
  /** JSON brut de `quote_items.breakdown` (peut être null ou invalide : alors la ligne n'a pas de budget détaillé). */
  breakdown?: unknown;
}
export interface ProgressRow {
  item_id: string;
  pct: number;
}
export interface ExpenseRow {
  kind: ComponentKind;
  amount: number;
}
/**
 * Ligne d'un avenant ACCEPTÉ (migration 0021/0022). Une plus-value (sign = 1) ajoute de la valeur au marché et s'avance comme
 * une ligne du devis ; une moins-value (sign = −1) retire de la valeur au marché sans avancement. Pas de remise sur un avenant,
 * pas de sous-détail de prix : le budget d'achat et son taux de couverture ne concernent que le devis d'origine.
 */
export interface AmendmentProgressLine {
  id: string;
  qty: number;
  unit_price: number;
  sign: 1 | -1;
  /** Avancement 0–100 (toujours 0 pour une moins-value). */
  pct: number;
}

export interface ProjectSummary {
  /** Montant du marché HT = sous-total du devis − remise. */
  contractHT: number;
  /** Valeur des travaux réalisés HT (remise du devis appliquée). */
  earnedHT: number;
  /** Reste à réaliser HT. */
  remainingHT: number;
  /** Avancement global 0–100, pondéré par la valeur de chaque ligne (moyenne simple si le devis vaut 0). */
  progressPct: number;
  /** Total des dépenses saisies et par nature. */
  spent: number;
  spentByKind: Record<ComponentKind, number>;
  /** Marge à date = valeur réalisée − dépenses. Négative = le chantier coûte plus qu'il n'a « produit ». */
  marginToDate: number;
  /** Marge à date en % de la valeur réalisée (null tant que rien n'est réalisé). */
  marginPct: number | null;
  /** Budget de déboursé sec prévu par les sous-détails des lignes, par nature (sur tout le chantier). */
  budgetByKind: Record<ComponentKind, number>;
  budgetTotal: number;
  /** Déboursé prévu À CE STADE d'avancement, par nature (budget × avancement de chaque ligne). */
  plannedToDateByKind: Record<ComponentKind, number>;
  plannedToDate: number;
  /** Part (0–100) de la valeur du devis couverte par un sous-détail. En dessous de 100, budget et « prévu » sont partiels. */
  budgetCoveragePct: number;
}

const toMilli = (n: number): bigint => BigInt(Math.round(n * 1000));
const toCents = (n: number): bigint => BigInt(Math.round(n * 100));
const fromCents = (c: bigint): number => Number(c) / 100;
const divRound = (num: bigint, den: bigint): bigint => (num * 2n + den) / (den * 2n);
const zeroKinds = (): Record<ComponentKind, bigint> => ({ material: 0n, labor: 0n, equipment: 0n, other: 0n });
const outKinds = (k: Record<ComponentKind, bigint>): Record<ComponentKind, number> => ({
  material: fromCents(k.material),
  labor: fromCents(k.labor),
  equipment: fromCents(k.equipment),
  other: fromCents(k.other),
});

/** Avancement borné à [0, 100] et arrondi à 2 décimales (comme numeric(5,2)). Valeur invalide → 0. */
export function clampPct(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.min(100, Math.max(0, Math.round(n * 100) / 100));
}

/** Montant = quantité × coût unitaire, arrondi au centime (ex. 3 jours × 22 500). */
export function lineAmount(qty: number, unitCost: number): number {
  if (!Number.isFinite(qty) || !Number.isFinite(unitCost) || qty < 0 || unitCost < 0) return 0;
  return fromCents(divRound(toMilli(qty) * toCents(unitCost), 1000n));
}

export function summarizeProject(
  items: readonly ProjectItem[],
  progress: readonly ProgressRow[],
  expenses: readonly ExpenseRow[],
  discountPct: number,
  amendmentLines: readonly AmendmentProgressLine[] = [],
): ProjectSummary {
  const pctByItem = new Map<string, bigint>();
  for (const p of progress) pctByItem.set(p.item_id, BigInt(Math.round(clampPct(p.pct) * 100))); // centièmes de %

  let subtotal = 0n;
  let earnedSub = 0n;
  let coveredValue = 0n;
  let pctSum = 0n;
  const budget = zeroKinds();
  const planned = zeroKinds();

  // Montant de chaque ligne : le même calcul que le devis (une main d'œuvre en % dépend du total des articles)
  const lineAmounts = computeLineAmounts(items.map((it) => ({ qty: it.qty, unit_price: it.unit_price, kind: it.kind, pct: it.pct, client_supplied: it.client_supplied }))).amounts;
  for (const [idx, it] of items.entries()) {
    const value = toCents(lineAmounts[idx]!);
    const pct = pctByItem.get(it.id) ?? 0n; // sans ligne d'avancement : 0 %
    subtotal += value;
    earnedSub += divRound(value * pct, 10000n);
    pctSum += pct;

    const bd = parseBreakdown(it.breakdown);
    if (!it.client_supplied && bd && bd.components.length > 0) {
      coveredValue += value;
      const per = computeBreakdown(bd).byKind; // par unité de la ligne
      for (const k of COMPONENT_KINDS) {
        const lineBudget = divRound(toMilli(it.qty) * toCents(per[k]), 1000n);
        budget[k] += lineBudget;
        planned[k] += divRound(lineBudget * pct, 10000n);
      }
    }
  }

  const disc = toCents(discountPct);
  const net = (v: bigint) => v - divRound(v * disc, 10000n);
  let contract = net(subtotal);
  let earned = net(earnedSub);

  // Avenants acceptés : le marché = devis + plus-values − moins-values ; la valeur réalisée ne dépasse jamais le marché
  if (amendmentLines.length > 0) {
    let plus = 0n;
    let minus = 0n;
    let earnedPlus = 0n;
    for (const l of amendmentLines) {
      const v = divRound(toMilli(Math.max(l.qty, 0)) * toCents(Math.max(l.unit_price, 0)), 1000n);
      if (l.sign === -1) minus += v;
      else {
        plus += v;
        earnedPlus += divRound(v * BigInt(Math.round(clampPct(l.pct) * 100)), 10000n);
      }
    }
    contract = contract + plus - minus;
    if (contract < 0n) contract = 0n;
    earned += earnedPlus;
    if (earned > contract) earned = contract;
  }

  const spent = zeroKinds();
  for (const e of expenses) spent[e.kind] += toCents(e.amount);
  const spentTotal = spent.material + spent.labor + spent.equipment + spent.other;
  const budgetTotal = budget.material + budget.labor + budget.equipment + budget.other;
  const plannedTotal = planned.material + planned.labor + planned.equipment + planned.other;

  let progressPct = 0;
  if (amendmentLines.length > 0 && contract > 0n) {
    progressPct = Number(divRound(earned * 10000n, contract)) / 100;
  } else if (items.length > 0) {
    progressPct =
      subtotal > 0n
        ? Number(divRound(earnedSub * 10000n, subtotal)) / 100
        : Number(divRound(pctSum, BigInt(items.length))) / 100;
  }
  const margin = earned - spentTotal;

  return {
    contractHT: fromCents(contract),
    earnedHT: fromCents(earned),
    remainingHT: fromCents(contract - earned > 0n ? contract - earned : 0n),
    progressPct: clampPct(progressPct),
    spent: fromCents(spentTotal),
    spentByKind: outKinds(spent),
    marginToDate: fromCents(margin),
    marginPct: earned > 0n ? Math.round((Number(margin) / Number(earned)) * 10000) / 100 : null,
    budgetByKind: outKinds(budget),
    budgetTotal: fromCents(budgetTotal),
    plannedToDateByKind: outKinds(planned),
    plannedToDate: fromCents(plannedTotal),
    budgetCoveragePct: subtotal > 0n ? Number(divRound(coveredValue * 10000n, subtotal)) / 100 : 0,
  };
}
