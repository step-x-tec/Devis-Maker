/**
 * Rentabilité des chantiers. Même base de calcul que la fiche chantier (`summarizeProject`) : une marge affichée ici
 * est toujours celle de la fiche. Tous les montants sont HORS TAXES.
 *
 *  - marge à date = valeur des travaux réalisés − dépenses saisies ;
 *  - « inconnu » quand la marge ne veut rien dire : aucune dépense saisie (la marge afficherait 100 %) ou aucun avancement ;
 *  - prévision à la fin = marché − dépenses ramenées à 100 % d'avancement, seulement au-delà de 10 % d'avancement
 *    (avant, une prévision serait trop instable pour être utile).
 */
import { COMPONENT_KINDS, type ComponentKind } from '../pricing';
import { summarizeProject, type ProjectSummary } from '../project';
import type { ReportData, ReportProject } from './types';

export type Verdict = 'profit' | 'loss' | 'unknown';
export type UnknownReason = 'no_expenses' | 'no_progress';

export const FORECAST_MIN_PROGRESS = 10;

export interface ProjectResult {
  id: string;
  name: string;
  status: ReportProject['status'];
  quoteNumber: string;
  clientId: string | null;
  currency: string;
  contractHT: number;
  earnedHT: number;
  spent: number;
  margin: number;
  marginPct: number | null;
  progressPct: number;
  verdict: Verdict;
  unknownReason: UnknownReason | null;
  /** Marge attendue à la fin si le rythme des dépenses continue (null si trop tôt). */
  forecastMargin: number | null;
  /** Nature de dépense la plus au-dessus de ce qui était prévu à ce stade (null si aucun sous-détail de prix ou aucun dépassement). */
  worstKind: { kind: ComponentKind; over: number } | null;
  summary: ProjectSummary;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function projectResults(data: Pick<ReportData, 'projects' | 'quotes' | 'items' | 'progress' | 'expenses'> & Partial<Pick<ReportData, 'amendmentLines'>>): ProjectResult[] {
  const quoteById = new Map(data.quotes.map((q) => [q.id, q]));
  const itemsByQuote = new Map<string, ReportData['items']>();
  for (const i of data.items) (itemsByQuote.get(i.quote_id) ?? itemsByQuote.set(i.quote_id, []).get(i.quote_id)!).push(i);
  const progByProject = new Map<string, ReportData['progress']>();
  for (const p of data.progress) (progByProject.get(p.project_id) ?? progByProject.set(p.project_id, []).get(p.project_id)!).push(p);
  const expByProject = new Map<string, ReportData['expenses']>();
  for (const e of data.expenses) (expByProject.get(e.project_id) ?? expByProject.set(e.project_id, []).get(e.project_id)!).push(e);

  const amendmentsByQuote = new Map<string, NonNullable<ReportData['amendmentLines']>>();
  for (const l of data.amendmentLines ?? []) (amendmentsByQuote.get(l.quote_id) ?? amendmentsByQuote.set(l.quote_id, []).get(l.quote_id)!).push(l);

  return data.projects.map((p) => {
    const q = quoteById.get(p.quote_id);
    const expenses = expByProject.get(p.id) ?? [];
    const s = summarizeProject(itemsByQuote.get(p.quote_id) ?? [], progByProject.get(p.id) ?? [], expenses, q?.discount_pct ?? 0, amendmentsByQuote.get(p.quote_id) ?? []);

    let verdict: Verdict = 'profit';
    let unknownReason: UnknownReason | null = null;
    if (expenses.length === 0) (verdict = 'unknown'), (unknownReason = 'no_expenses');
    else if (s.earnedHT <= 0) (verdict = 'unknown'), (unknownReason = 'no_progress');
    else if (s.marginToDate < 0) verdict = 'loss';

    let worstKind: ProjectResult['worstKind'] = null;
    if (s.budgetCoveragePct > 0) {
      for (const k of COMPONENT_KINDS) {
        const over = round2(s.spentByKind[k] - s.plannedToDateByKind[k]);
        if (over > 0 && (worstKind === null || over > worstKind.over)) worstKind = { kind: k, over };
      }
    }
    const forecastMargin = verdict !== 'unknown' && s.progressPct >= FORECAST_MIN_PROGRESS ? round2(s.contractHT - (s.spent * 100) / s.progressPct) : null;

    return {
      id: p.id,
      name: p.name,
      status: p.status,
      quoteNumber: q?.number ?? '',
      clientId: q?.client_id ?? null,
      currency: q?.currency ?? 'XOF',
      contractHT: s.contractHT,
      earnedHT: s.earnedHT,
      spent: s.spent,
      margin: s.marginToDate,
      marginPct: s.marginPct,
      progressPct: s.progressPct,
      verdict,
      unknownReason,
      forecastMargin,
      worstKind,
      summary: s,
    };
  });
}

export interface ProfitTotals {
  contractHT: number;
  earnedHT: number;
  spent: number;
  margin: number;
  marginPct: number | null;
  counts: Record<Verdict, number>;
}

/** Totaux sur les chantiers dont la marge est interprétable (les « inconnus » ne faussent pas la moyenne). */
export function profitTotals(rows: readonly ProjectResult[]): ProfitTotals {
  const counts: Record<Verdict, number> = { profit: 0, loss: 0, unknown: 0 };
  let contract = 0;
  let earned = 0;
  let spent = 0;
  for (const r of rows) {
    counts[r.verdict] += 1;
    contract += Math.round(r.contractHT * 100);
    if (r.verdict === 'unknown') continue;
    earned += Math.round(r.earnedHT * 100);
    spent += Math.round(r.spent * 100);
  }
  const margin = earned - spent;
  return { contractHT: contract / 100, earnedHT: earned / 100, spent: spent / 100, margin: margin / 100, marginPct: earned > 0 ? Math.round((margin / earned) * 10000) / 100 : null, counts };
}

/** Du plus rentable au moins rentable (en montant) ; les chantiers « inconnus » sont écartés. */
export function rankByMargin(rows: readonly ProjectResult[]): ProjectResult[] {
  return rows.filter((r) => r.verdict !== 'unknown').sort((a, b) => b.margin - a.margin || a.name.localeCompare(b.name, 'fr'));
}
