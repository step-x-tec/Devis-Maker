/**
 * Bilan d'activité sur une période : devis, factures, argent entré (encaissements), argent sorti (dépenses de chantier).
 * « Entrées » et « sorties » sont les montants tels que saisis (encaissements TTC, dépenses telles que notées) : pas de calcul de TVA ici.
 * « À encaisser » et « en retard » décrivent la situation d'AUJOURD'HUI, pas celle de la période.
 */
import { COMPONENT_KINDS, type ComponentKind } from '../pricing';
import { invoiceState } from '../billing';
import { inRange, monthsOf, type Range } from './period';
import type { ReportData } from './types';

export interface Activity {
  range: Range;
  quotes: { issued: number; issuedTotal: number; accepted: number; acceptedTotal: number; rejected: number; open: number; acceptanceRate: number | null };
  invoiced: { count: number; total: number };
  collected: { total: number; count: number; byMethod: Record<string, number> };
  spent: { total: number; count: number; byKind: Record<ComponentKind, number> };
  /** Entrées − sorties sur la période. */
  net: number;
  outstanding: { toCollect: number; overdue: number; overdueCount: number };
  byMonth: { month: string; collected: number; spent: number }[];
}

const c = (n: number) => Math.round(n * 100);
const d = (n: number) => n / 100;

export function activityReport(data: Pick<ReportData, 'quotes' | 'invoices' | 'payments' | 'expenses'>, range: Range, today: string): Activity {
  // Devis émis dans la période (les brouillons ne comptent pas : ils n'ont pas été présentés au client)
  let issued = 0;
  let issuedTotal = 0;
  let accepted = 0;
  let acceptedTotal = 0;
  let rejected = 0;
  let open = 0;
  for (const q of data.quotes) {
    if (q.status === 'draft' || !inRange(q.issued_on, range)) continue;
    issued += 1;
    issuedTotal += c(q.total);
    if (q.status === 'accepted') (accepted += 1), (acceptedTotal += c(q.total));
    else if (q.status === 'rejected' || q.status === 'expired') rejected += 1;
    else open += 1;
  }

  let invoicedCount = 0;
  let invoicedTotal = 0;
  let toCollect = 0;
  let overdue = 0;
  let overdueCount = 0;
  for (const i of data.invoices) {
    if (i.status !== 'issued') continue;
    if (inRange(i.issued_on, range)) (invoicedCount += 1), (invoicedTotal += c(i.total));
    const rest = c(i.total) - c(i.paid);
    if (rest > 0) {
      toCollect += rest;
      if (invoiceState(i, today) === 'overdue') (overdue += rest), (overdueCount += 1);
    }
  }

  let collected = 0;
  let collectedCount = 0;
  const byMethod: Record<string, number> = {};
  const monthly = new Map<string, { collected: number; spent: number }>();
  const months = monthsOf(range, today);
  for (const mth of months) monthly.set(mth, { collected: 0, spent: 0 });
  for (const p of data.payments) {
    if (!inRange(p.paid_on, range)) continue;
    collected += c(p.amount);
    collectedCount += 1;
    byMethod[p.method] = (byMethod[p.method] ?? 0) + c(p.amount);
    const slot = monthly.get(p.paid_on.slice(0, 7));
    if (slot) slot.collected += c(p.amount);
  }

  let spent = 0;
  let spentCount = 0;
  const byKind = Object.fromEntries(COMPONENT_KINDS.map((k) => [k, 0])) as Record<ComponentKind, number>;
  for (const e of data.expenses) {
    if (!inRange(e.incurred_on, range)) continue;
    spent += c(e.amount);
    spentCount += 1;
    byKind[e.kind] += c(e.amount);
    const slot = monthly.get(e.incurred_on.slice(0, 7));
    if (slot) slot.spent += c(e.amount);
  }

  return {
    range,
    quotes: { issued, issuedTotal: d(issuedTotal), accepted, acceptedTotal: d(acceptedTotal), rejected, open, acceptanceRate: issued > 0 ? Math.round((accepted / issued) * 1000) / 10 : null },
    invoiced: { count: invoicedCount, total: d(invoicedTotal) },
    collected: { total: d(collected), count: collectedCount, byMethod: Object.fromEntries(Object.entries(byMethod).map(([k, v]) => [k, d(v)])) },
    spent: { total: d(spent), count: spentCount, byKind: Object.fromEntries(COMPONENT_KINDS.map((k) => [k, d(byKind[k])])) as Record<ComponentKind, number> },
    net: d(collected - spent),
    outstanding: { toCollect: d(toCollect), overdue: d(overdue), overdueCount },
    byMonth: months.map((m) => ({ month: m, collected: d(monthly.get(m)!.collected), spent: d(monthly.get(m)!.spent) })),
  };
}
