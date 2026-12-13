/** Classements : meilleurs clients et articles les plus vendus, sur les devis ACCEPTÉS émis dans la période. */
import { normalizeTyped } from '../confirm';
import { inRange, type Range } from './period';
import type { ReportData } from './types';

export interface TopClient {
  id: string | null;
  name: string;
  quotes: number;
  /** Total TTC des devis acceptés. */
  acceptedTotal: number;
  /** Encaissé sur ces devis (tous paiements reçus à ce jour). */
  collected: number;
}

export const NO_CLIENT = 'Sans client';

export function topClients(data: Pick<ReportData, 'quotes' | 'invoices' | 'payments' | 'clients'>, range: Range, limit = 5): TopClient[] {
  const names = new Map(data.clients.map((x) => [x.id, x.name]));
  const quoteClient = new Map<string, string | null>();
  const rows = new Map<string | null, { quotes: number; total: number; collected: number }>();
  for (const q of data.quotes) {
    if (q.status !== 'accepted' || !inRange(q.issued_on, range)) continue;
    quoteClient.set(q.id, q.client_id);
    const r = rows.get(q.client_id) ?? { quotes: 0, total: 0, collected: 0 };
    r.quotes += 1;
    r.total += Math.round(q.total * 100);
    rows.set(q.client_id, r);
  }
  const invoiceQuote = new Map(data.invoices.map((i) => [i.id, i.quote_id]));
  for (const p of data.payments) {
    const qid = invoiceQuote.get(p.invoice_id);
    if (!qid || !quoteClient.has(qid)) continue;
    const r = rows.get(quoteClient.get(qid)!);
    if (r) r.collected += Math.round(p.amount * 100);
  }
  return [...rows.entries()]
    .map(([id, r]) => ({ id, name: id ? (names.get(id) ?? 'Client supprimé') : NO_CLIENT, quotes: r.quotes, acceptedTotal: r.total / 100, collected: r.collected / 100 }))
    .sort((a, b) => b.acceptedTotal - a.acceptedTotal || a.name.localeCompare(b.name, 'fr'))
    .slice(0, limit);
}

export interface TopItem {
  label: string;
  unit: string;
  quotes: number;
  qty: number;
  /** Quantité × prix unitaire, avant remise et TVA. */
  value: number;
}

/** Articles regroupés par désignation (sans casse ni accents) ; la main d'œuvre isolée et les lignes fournies par le client sont exclues. */
export function topItems(data: Pick<ReportData, 'quotes' | 'items'>, range: Range, limit = 5): TopItem[] {
  const ok = new Set(data.quotes.filter((q) => q.status === 'accepted' && inRange(q.issued_on, range)).map((q) => q.id));
  const acc = new Map<string, { label: string; unit: string; quotes: Set<string>; qtyMilli: number; cents: number; seen: Map<string, number> }>();
  for (const it of data.items) {
    if (it.kind === 'labor' || it.client_supplied || !ok.has(it.quote_id)) continue; // fourni par le client : aucune valeur pour l'entreprise
    const key = `${normalizeTyped(it.label)}|${normalizeTyped(it.unit)}`;
    const a = acc.get(key) ?? { label: it.label.trim(), unit: it.unit, quotes: new Set<string>(), qtyMilli: 0, cents: 0, seen: new Map<string, number>() };
    a.quotes.add(it.quote_id);
    a.qtyMilli += Math.round(it.qty * 1000);
    a.cents += Math.round((Math.round(it.qty * 1000) * Math.round(it.unit_price * 100)) / 1000);
    a.seen.set(it.label.trim(), (a.seen.get(it.label.trim()) ?? 0) + 1);
    acc.set(key, a);
  }
  return [...acc.values()]
    .map((a) => ({ label: [...a.seen.entries()].sort((x, y) => y[1] - x[1])[0]![0], unit: a.unit, quotes: a.quotes.size, qty: a.qtyMilli / 1000, value: a.cents / 100 }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, 'fr'))
    .slice(0, limit);
}
