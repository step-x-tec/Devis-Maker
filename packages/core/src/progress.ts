/**
 * Suivi de chantier personnalisable (migration 0012) : étapes d'une ligne, raccourcis de %, phases, quantités.
 * Fonctions pures. `stepsPct` DOIT rester identique à `private.progress_steps_sync` (SQL) : mêmes cas dans
 * `progress.test.ts` et `supabase/tests/progress_custom.sql`.
 */
import { PROGRESS_STEPS, clampPct } from './project';

export const MAX_STEPS_PER_ITEM = 30;
export const MAX_QUICK_PCTS = 8;

/** Boutons de raccourci par défaut quand le chantier n'en a pas choisi. */
export const DEFAULT_QUICK_PCTS: readonly number[] = PROGRESS_STEPS;

/**
 * % d'une ligne déduit de ses étapes : part des étapes cochées, arrondie à 2 décimales « moitié vers le haut »
 * (comme PostgreSQL). `null` = pas d'étape : le % reste celui saisi à la main.
 */
export function stepsPct(steps: readonly { done: boolean }[]): number | null {
  const n = steps.length;
  if (n === 0) return null;
  const d = steps.filter((s) => s.done).length;
  // round-half-up de 10000·d/n en entiers (pas de flottants)
  return Math.floor((20000 * d + n) / (2 * n)) / 100;
}

/**
 * Comment l'avancement d'une ligne se règle :
 * - `steps` : étapes cochées (le % en découle) ;
 * - `quantity` : on saisit la quantité utilisée (et achetée), le % est calculé = utilisé ÷ prévu ;
 * - `manual` : % saisi à la main (main d'œuvre en %, forfait ou quantité prévue ≤ 1, qu'on ne mesure pas en morceaux).
 */
export type ProgressMode = 'steps' | 'quantity' | 'manual';

export function progressMode(line: { hasSteps: boolean; isPctLabor: boolean; plannedQty: number }): ProgressMode {
  if (line.hasSteps) return 'steps';
  if (line.isPctLabor || !(line.plannedQty > 1)) return 'manual';
  return 'quantity';
}

/** % d'une ligne mesurée en quantité : utilisé ÷ prévu, plafonné à 100, 2 décimales (numeric(5,2)). */
export function pctFromQuantity(planned: number, used: number): number {
  if (!(planned > 0) || !Number.isFinite(used) || used <= 0) return 0;
  return clampPct((used / planned) * 100);
}

export type QuickPctsResult = { ok: true; value: number[] } | { ok: false; error: string };

/** Lit une saisie libre (« 10, 30 60 ; 90 % ») : valeurs uniques triées, 1 à 8, chacune entre 0 et 100. La virgule sépare les valeurs ; une décimale s'écrit avec un point (12.5). */
export function parseQuickPcts(input: string): QuickPctsResult {
  const parts = input
    .replace(/%/g, ' ')
    .split(/[\s,;]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return { ok: false, error: 'Indiquez au moins un pourcentage.' };
  const nums: number[] = [];
  for (const p of parts) {
    const n = Number(p);
    if (!Number.isFinite(n)) return { ok: false, error: `« ${p} » n'est pas un nombre.` };
    if (n < 0 || n > 100) return { ok: false, error: `${p} % : entre 0 et 100.` };
    nums.push(clampPct(n));
  }
  const value = [...new Set(nums)].sort((a, b) => a - b);
  if (value.length > MAX_QUICK_PCTS) return { ok: false, error: `${MAX_QUICK_PCTS} raccourcis au plus.` };
  return { ok: true, value };
}

/** Raccourcis effectifs d'un chantier (ceux qu'il a choisis, sinon ceux par défaut). */
export function effectiveQuickPcts(custom: readonly number[] | null | undefined): number[] {
  return custom && custom.length > 0 ? [...custom] : [...DEFAULT_QUICK_PCTS];
}

export interface StockStatus {
  /** Acheté − utilisé : ce qu'il reste sur le chantier (peut être négatif = utilisé plus qu'acheté, à régulariser). */
  inStock: number;
  /** Prévu au devis − acheté : ce qu'il reste à acheter (jamais négatif). */
  toBuy: number;
  /** Utilisé plus que ce qui a été acheté. */
  overUsed: boolean;
  /** Acheté plus que le prévu au devis (surplus). */
  overBought: boolean;
  /** Part utilisée du prévu, 0–100 (plafonnée). */
  usedPct: number;
}

const r3 = (n: number): number => Math.round(n * 1000) / 1000;

/** Situation des fournitures d'une ligne : prévu (devis), acheté, utilisé. Arrondi à 3 décimales (numeric(12,3)). */
export function stockStatus(planned: number, purchased: number, used: number): StockStatus {
  const p = Number.isFinite(planned) ? planned : 0;
  const a = Number.isFinite(purchased) ? purchased : 0;
  const u = Number.isFinite(used) ? used : 0;
  return {
    inStock: r3(a - u),
    toBuy: Math.max(0, r3(p - a)),
    overUsed: r3(u) > r3(a),
    overBought: r3(a) > r3(p) && p > 0,
    usedPct: p > 0 ? Math.min(100, Math.round((u / p) * 10000) / 100) : 0,
  };
}

export interface PhaseLine {
  phaseId: string | null;
  /** Valeur de la ligne (même base que le devis). */
  amount: number;
  pct: number;
}
export interface PhaseSummary {
  id: string | null;
  name: string;
  lines: number;
  finished: number;
  /** Avancement de la phase 0–100, pondéré par la valeur des lignes (moyenne simple si la phase vaut 0). */
  pct: number;
}

/** Avancement par phase (+ « Sans phase » si des lignes n'en ont pas). L'ordre des phases est conservé. */
export function summarizePhases(phases: readonly { id: string; name: string }[], lines: readonly PhaseLine[]): PhaseSummary[] {
  const groups: { id: string | null; name: string }[] = [...phases];
  if (lines.some((l) => l.phaseId === null || !phases.some((p) => p.id === l.phaseId))) groups.push({ id: null, name: 'Sans phase' });
  return groups
    .map((g) => {
      const own = lines.filter((l) => (g.id === null ? l.phaseId === null || !phases.some((p) => p.id === l.phaseId) : l.phaseId === g.id));
      const cents = (n: number) => BigInt(Math.round(Math.max(0, n) * 100));
      const total = own.reduce((s, l) => s + cents(l.amount), 0n);
      let pct: number;
      if (own.length === 0) pct = 0;
      else if (total === 0n) pct = clampPct(own.reduce((s, l) => s + l.pct, 0) / own.length);
      else {
        // centimes × (pct × 100), puis ramené à un pourcentage ; clampPct arrondit à 2 décimales
        const earned = own.reduce((acc, l) => acc + cents(l.amount) * BigInt(Math.round(clampPct(l.pct) * 100)), 0n);
        pct = clampPct(Number(earned) / Number(total) / 100);
      }
      return { id: g.id, name: g.name, lines: own.length, finished: own.filter((l) => l.pct >= 100).length, pct };
    })
    .filter((g) => g.id !== null || g.lines > 0);
}
