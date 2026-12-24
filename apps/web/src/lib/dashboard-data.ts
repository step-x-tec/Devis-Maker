import { projectResults, type ProjectResult, type ReportData } from '@devispro/core';
import { fetchAll } from './paginate';
import { loadAcceptedAmendments } from './amendment-data';

/** Client Supabase (serveur) : seule la lecture est utilisée. */
type Reader = { from: (table: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any

const CHUNK = 100;
const chunk = <T,>(xs: T[]) => Array.from({ length: Math.ceil(xs.length / CHUNK) }, (_, i) => xs.slice(i * CHUNK, (i + 1) * CHUNK));
const n = (v: unknown) => Number(v ?? 0);

/**
 * Résultats (avancement, marge à date, verdict) des chantiers donnés : même calcul que la fiche chantier et la page
 * Rapports (`projectResults`), mais seulement pour ces chantiers : l'accueil ne relit pas toute la vie de l'entreprise.
 */
export async function loadProjectResults(supabase: Reader, projects: ReportData['projects']): Promise<ProjectResult[]> {
  if (projects.length === 0) return [];
  const quoteIds = [...new Set(projects.map((p) => p.quote_id))];
  const projectIds = projects.map((p) => p.id);

  const [quoteChunks, itemChunks, progressChunks, expenseChunks, amendments] = await Promise.all([
    Promise.all(chunk(quoteIds).map((ids) => fetchAll<ReportData['quotes'][number]>((from, to) => supabase.from('quotes').select('id,client_id,number,title,status,currency,discount_pct,total,issued_on').in('id', ids).order('id').range(from, to)))),
    Promise.all(chunk(quoteIds).map((ids) => fetchAll<ReportData['items'][number]>((from, to) => supabase.from('quote_items').select('id,quote_id,label,unit,qty,unit_price,kind,pct,client_supplied,breakdown').in('quote_id', ids).order('id').range(from, to)))),
    Promise.all(chunk(projectIds).map((ids) => fetchAll<ReportData['progress'][number]>((from, to) => supabase.from('item_progress').select('item_id,project_id,pct,qty_purchased,qty_used').in('project_id', ids).order('item_id').range(from, to)))),
    Promise.all(chunk(projectIds).map((ids) => fetchAll<ReportData['expenses'][number] & { id: string }>((from, to) => supabase.from('project_expenses').select('id,project_id,incurred_on,kind,label,amount,qty,unit,supplier').in('project_id', ids).order('id').range(from, to)))),
    loadAcceptedAmendments(supabase, quoteIds),
  ]);
  // Marché = devis + avenants acceptés (même calcul que la page Rapports)
  const amendedTotal = new Map<string, number>();
  for (const a of amendments.amendments) amendedTotal.set(a.quote_id, Math.round(((amendedTotal.get(a.quote_id) ?? 0) + a.total) * 100) / 100);

  return projectResults({
    projects,
    quotes: quoteChunks.flat().map((q) => ({ ...q, discount_pct: n(q.discount_pct), total: Math.round((n(q.total) + (amendedTotal.get(q.id) ?? 0)) * 100) / 100 })),
    amendmentLines: amendments.lines.map((l) => ({ id: l.id, quote_id: l.quote_id, qty: l.qty, unit_price: l.unit_price, sign: l.sign, pct: l.pct })),
    items: itemChunks.flat().map((i) => ({ ...i, qty: n(i.qty), unit_price: n(i.unit_price), pct: i.pct == null ? null : n(i.pct) })),
    progress: progressChunks.flat().map((p) => ({ ...p, pct: n(p.pct), qty_purchased: n(p.qty_purchased), qty_used: n(p.qty_used) })),
    expenses: expenseChunks.flat().map((e) => ({ project_id: e.project_id, incurred_on: e.incurred_on, kind: e.kind, label: e.label, unit: e.unit, supplier: e.supplier, amount: n(e.amount), qty: e.qty == null ? null : n(e.qty) })),
  });
}

/** Somme (au centime) d'une colonne numérique sur une période : relit par tranches, jamais tronqué à 1000 lignes. */
export async function sumSince(supabase: Reader, table: 'payments' | 'project_expenses', dateColumn: string, amountColumn: string, tenantId: string, from: string): Promise<number> {
  const rows = await fetchAll<Record<string, unknown>>((a, b) => supabase.from(table).select(`id,${amountColumn}`).eq('tenant_id', tenantId).gte(dateColumn, from).order('id').range(a, b));
  return rows.reduce((s, r) => s + Math.round(n(r[amountColumn]) * 100), 0) / 100;
}
