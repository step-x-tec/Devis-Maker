/** Rapport de chantier (document imprimable) : avancement par ligne, dépenses, marge, matériaux et main d'œuvre d'UN chantier. */
import { computeLineAmounts } from '../totals';
import { laborByPerson, type LaborPerson } from './labor';
import { materialLines, type MaterialLine } from './materials';
import { projectResults, type ProjectResult } from './profitability';
import type { ReportData, ReportExpense } from './types';

export interface SiteReportLine {
  label: string;
  unit: string;
  qty: number;
  /** Montant HT de la ligne au devis (avant remise). */
  amount: number;
  pct: number;
  /** Valeur réalisée HT (montant × avancement), avant remise. */
  earned: number;
}

export interface SiteReport {
  result: ProjectResult;
  project: { name: string; status: ProjectResult['status']; startedOn: string; dueOn: string | null };
  quote: { number: string; title: string; currency: string; discountPct: number };
  clientId: string | null;
  lines: SiteReportLine[];
  /** Du plus récent au plus ancien. */
  expenses: Pick<ReportExpense, 'incurred_on' | 'label' | 'kind' | 'supplier' | 'amount'>[];
  materials: MaterialLine[];
  people: LaborPerson[];
}

const cents = (n: number) => Math.round(n * 100);

export function buildSiteReport(data: Pick<ReportData, 'projects' | 'quotes' | 'items' | 'progress' | 'expenses'>, projectId: string): SiteReport | null {
  const project = data.projects.find((p) => p.id === projectId);
  const quote = project ? data.quotes.find((q) => q.id === project.quote_id) : undefined;
  if (!project || !quote) return null;
  const items = data.items.filter((i) => i.quote_id === quote.id);
  const progress = data.progress.filter((p) => p.project_id === project.id);
  const expenses = data.expenses.filter((e) => e.project_id === project.id);
  const [result] = projectResults({ projects: [project], quotes: [quote], items, progress, expenses });
  if (!result) return null;

  const pctOf = new Map(progress.map((p) => [p.item_id, p.pct]));
  const { amounts } = computeLineAmounts(items.map((i) => ({ qty: i.qty, unit_price: i.unit_price, kind: i.kind ?? 'article', pct: i.pct ?? null, client_supplied: i.client_supplied ?? false })));
  const lines = items.map((i, k) => {
    const pct = pctOf.get(i.id) ?? 0;
    const amount = amounts[k] ?? 0;
    return { label: i.label, unit: i.unit, qty: i.qty, amount, clientSupplied: !!i.client_supplied, pct, earned: Math.round(cents(amount) * (pct / 100)) / 100 };
  });

  return {
    result,
    project: { name: project.name, status: project.status, startedOn: project.started_on, dueOn: project.due_on },
    quote: { number: quote.number, title: quote.title, currency: quote.currency, discountPct: quote.discount_pct },
    clientId: quote.client_id,
    lines,
    expenses: [...expenses].sort((a, b) => b.incurred_on.localeCompare(a.incurred_on)).map(({ incurred_on, label, kind, supplier, amount }) => ({ incurred_on, label, kind, supplier, amount })),
    materials: materialLines(items, progress),
    people: laborByPerson(expenses),
  };
}
