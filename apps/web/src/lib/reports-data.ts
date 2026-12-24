import type { ReportData, ReportExpense, ReportInvoice, ReportItem, ReportPayment, ReportProgress, ReportProject, ReportQuote } from '@devispro/core';
import { fetchAll } from './paginate';
import { loadAcceptedAmendments } from './amendment-data';

/** Client Supabase (serveur) : seule la lecture est utilisée. */
type Reader = { from: (table: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any

const CHUNK = 100; // identifiants par requête : une longue liste d'UUID dépasserait la limite d'URL de la passerelle
const chunk = <T,>(xs: T[]) => Array.from({ length: Math.ceil(xs.length / CHUNK) }, (_, i) => xs.slice(i * CHUNK, (i + 1) * CHUNK));
const n = (v: unknown) => Number(v ?? 0);

/**
 * Lit tout ce qu'il faut aux rapports, par tranches (PostgREST plafonne à 1000 lignes sans erreur).
 * Seules les colonnes utiles sont demandées : aucune coordonnée de client, aucune clé.
 * Les lignes de devis ne sont lues que pour les devis ACCEPTÉS (chantiers, classement des articles).
 */
export async function loadReportData(supabase: Reader, tenantId: string): Promise<ReportData> {
  const [projects, quotes, invoices, clients] = await Promise.all([
    fetchAll<ReportProject>((from, to) =>
      supabase.from('projects').select('id,name,status,quote_id,started_on,due_on').eq('tenant_id', tenantId).order('id').range(from, to),
    ),
    fetchAll<ReportQuote>((from, to) =>
      supabase.from('quotes').select('id,client_id,number,title,status,currency,discount_pct,total,issued_on').eq('tenant_id', tenantId).order('id').range(from, to),
    ),
    fetchAll<ReportInvoice>((from, to) =>
      supabase.from('invoices').select('id,quote_id,status,total,paid,issued_on,due_on').eq('tenant_id', tenantId).neq('status', 'void').order('id').range(from, to),
    ),
    fetchAll<{ id: string; name: string }>((from, to) =>
      supabase.from('clients').select('id,name').eq('tenant_id', tenantId).is('deleted_at', null).order('id').range(from, to),
    ),
  ]);

  const acceptedIds = quotes.filter((q) => q.status === 'accepted').map((q) => q.id);
  const projectIds = projects.map((p) => p.id);
  const issuedIds = invoices.filter((i) => i.status === 'issued').map((i) => i.id);

  const [itemChunks, progressChunks, expenseChunks, paymentChunks] = await Promise.all([
    Promise.all(
      chunk(acceptedIds).map((ids) =>
        fetchAll<ReportItem>((from, to) =>
          supabase.from('quote_items').select('id,quote_id,label,unit,qty,unit_price,kind,pct,client_supplied,breakdown').in('quote_id', ids).order('id').range(from, to),
        ),
      ),
    ),
    Promise.all(
      chunk(projectIds).map((ids) =>
        fetchAll<ReportProgress>((from, to) =>
          supabase.from('item_progress').select('item_id,project_id,pct,qty_purchased,qty_used').in('project_id', ids).order('item_id').range(from, to),
        ),
      ),
    ),
    Promise.all(
      chunk(projectIds).map((ids) =>
        fetchAll<ReportExpense & { id: string }>((from, to) =>
          supabase.from('project_expenses').select('id,project_id,incurred_on,kind,label,amount,qty,unit,supplier').in('project_id', ids).order('id').range(from, to),
        ),
      ),
    ),
    Promise.all(
      chunk(issuedIds).map((ids) =>
        fetchAll<ReportPayment & { id: string }>((from, to) =>
          supabase.from('payments').select('id,invoice_id,paid_on,amount,method').in('invoice_id', ids).order('id').range(from, to),
        ),
      ),
    ),
  ]);

  // Marché = devis + avenants acceptés : le total d'un devis accepté inclut ses avenants (chiffre d'affaires, reste à encaisser)
  const amendments = await loadAcceptedAmendments(supabase, acceptedIds);
  const amendedTotal = new Map<string, number>();
  for (const a of amendments.amendments) amendedTotal.set(a.quote_id, Math.round(((amendedTotal.get(a.quote_id) ?? 0) + a.total) * 100) / 100);

  return {
    projects,
    quotes: quotes.map((q) => ({ ...q, discount_pct: n(q.discount_pct), total: Math.round((n(q.total) + (amendedTotal.get(q.id) ?? 0)) * 100) / 100 })),
    amendmentLines: amendments.lines.map((l) => ({ id: l.id, quote_id: l.quote_id, qty: l.qty, unit_price: l.unit_price, sign: l.sign, pct: l.pct })),
    items: itemChunks.flat().map((i) => ({ ...i, qty: n(i.qty), unit_price: n(i.unit_price), pct: i.pct == null ? null : n(i.pct) })),
    progress: progressChunks.flat().map((p) => ({ ...p, pct: n(p.pct), qty_purchased: n(p.qty_purchased), qty_used: n(p.qty_used) })),
    expenses: expenseChunks.flat().map((e) => ({ project_id: e.project_id, incurred_on: e.incurred_on, kind: e.kind, label: e.label, unit: e.unit, supplier: e.supplier, amount: n(e.amount), qty: e.qty == null ? null : n(e.qty) })),
    invoices: invoices.map((i) => ({ ...i, total: n(i.total), paid: n(i.paid) })),
    payments: paymentChunks.flat().map((p) => ({ invoice_id: p.invoice_id, paid_on: p.paid_on, method: p.method, amount: n(p.amount) })),
    clients,
  };
}
