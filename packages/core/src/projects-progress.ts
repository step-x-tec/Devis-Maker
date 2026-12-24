import { summarizeProject, type AmendmentProgressLine } from './project';

export interface ProgressProjectRef {
  id: string;
  quote_id: string;
}
export interface ProgressItemRef {
  id: string;
  quote_id: string;
  qty: number;
  unit_price: number;
  kind: 'article' | 'labor';
  client_supplied?: boolean | null;
  pct: number | null;
}
export interface ProgressRowRef {
  item_id: string;
  project_id: string;
  pct: number;
}

/**
 * Avancement global (0–100) de plusieurs chantiers à la fois, à partir des lignes de leurs devis et de l'avancement saisi.
 * Même calcul que la fiche chantier (`summarizeProject`) : une valeur affichée en liste ne diffère jamais de celle de la fiche.
 */
export function projectsProgress(
  projects: readonly ProgressProjectRef[],
  items: readonly ProgressItemRef[],
  progress: readonly ProgressRowRef[],
  discountByQuote: ReadonlyMap<string, number>,
  /** Lignes des avenants ACCEPTÉS, par devis (le marché = devis + avenants). */
  amendmentLinesByQuote: ReadonlyMap<string, readonly AmendmentProgressLine[]> = new Map(),
): Record<string, number> {
  const linesByQuote = new Map<string, ProgressItemRef[]>();
  for (const i of items) (linesByQuote.get(i.quote_id) ?? linesByQuote.set(i.quote_id, []).get(i.quote_id)!).push(i);
  const rowsByProject = new Map<string, { item_id: string; pct: number }[]>();
  for (const r of progress) (rowsByProject.get(r.project_id) ?? rowsByProject.set(r.project_id, []).get(r.project_id)!).push({ item_id: r.item_id, pct: r.pct });
  const out: Record<string, number> = {};
  for (const p of projects) {
    out[p.id] = summarizeProject(linesByQuote.get(p.quote_id) ?? [], rowsByProject.get(p.id) ?? [], [], discountByQuote.get(p.quote_id) ?? 0, amendmentLinesByQuote.get(p.quote_id) ?? []).progressPct;
  }
  return out;
}
