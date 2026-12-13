/**
 * Guide de facturation : dit à l'utilisateur OÙ il en est et CE QU'IL FAIT ENSUITE, en trois étapes :
 *   1. Prévoir les paiements (acompte, situations de travaux, solde) — jusqu'à couvrir 100 % du devis ;
 *   2. Émettre chaque facture (elle reçoit un numéro et ne bouge plus) ;
 *   3. Noter les encaissements reçus.
 * Pur et testé : aucun montant n'est calculé ici en dehors de `summarizeBilling` (la base reste l'autorité).
 */
import { invoiceState, summarizeBilling, type InvoiceLike } from './billing';

export interface GuideInvoice extends InvoiceLike {
  id: string;
  label: string;
  position: number;
}

export type NextKind = 'accept' | 'plan' | 'late' | 'issue' | 'collect' | 'plan_more' | 'done';

export interface BillingGuide {
  steps: { id: 'plan' | 'issue' | 'collect'; done: boolean }[];
  /** Étape à mettre en avant : 0, 1 ou 2 (index dans `steps`) ; 3 = tout est fait. */
  current: 0 | 1 | 2 | 3;
  next: {
    kind: NextKind;
    invoiceId?: string;
    invoiceLabel?: string;
    /** Montant utile : reste dû (late, collect), montant de la facture à émettre (issue), reste à prévoir (plan, plan_more). */
    amount?: number;
  };
  /** Répartition du devis TTC ; la somme des quatre parts retombe sur le total du devis. */
  bar: { paid: number; toCollect: number; planned: number; unplanned: number };
}

const cents = (n: number) => Math.round(n * 100);
const fromCents = (c: number) => c / 100;

export function billingGuide(quoteStatus: string, quoteTotal: number, invoices: readonly GuideInvoice[], today: string): BillingGuide {
  const live = invoices.filter((i) => i.status !== 'void').sort((a, b) => a.position - b.position);
  const s = summarizeBilling(quoteTotal, live, today);
  const issued = live.filter((i) => i.status === 'issued');
  const open = issued.filter((i) => cents(i.total) > cents(i.paid));
  const late = open.filter((i) => invoiceState(i, today) === 'overdue');
  const planned = live.filter((i) => i.status === 'planned' && i.total > 0);
  const unplannedCents = Math.max(0, cents(s.toInvoice) - cents(s.planned));
  const due = (i: GuideInvoice) => fromCents(cents(i.total) - cents(i.paid));

  let next: BillingGuide['next'];
  if (quoteStatus !== 'accepted' && live.length === 0) next = { kind: 'accept' };
  else if (live.length === 0) next = { kind: 'plan', amount: s.toInvoice };
  else if (late.length > 0) next = { kind: 'late', invoiceId: late[0]!.id, invoiceLabel: late[0]!.label, amount: due(late[0]!) };
  else if (planned.length > 0) next = { kind: 'issue', invoiceId: planned[0]!.id, invoiceLabel: planned[0]!.label, amount: planned[0]!.total };
  else if (open.length > 0) next = { kind: 'collect', invoiceId: open[0]!.id, invoiceLabel: open[0]!.label, amount: due(open[0]!) };
  else if (unplannedCents > 0) next = { kind: 'plan_more', amount: fromCents(unplannedCents) };
  else next = { kind: 'done' };

  const planDone = live.length > 0 && unplannedCents === 0;
  const issueDone = issued.length > 0 && planned.length === 0;
  const collectDone = next.kind === 'done';
  const current = next.kind === 'done' ? 3 : next.kind === 'collect' || next.kind === 'late' ? 2 : next.kind === 'issue' ? 1 : 0;

  return {
    steps: [
      { id: 'plan', done: planDone },
      { id: 'issue', done: issueDone && planDone },
      { id: 'collect', done: collectDone },
    ],
    current,
    next,
    bar: { paid: s.paid, toCollect: s.toCollect, planned: s.planned, unplanned: fromCents(unplannedCents) },
  };
}
