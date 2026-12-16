'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, Banknote, Plus } from 'lucide-react';
import { Badge, Button, Card, EmptyState } from '@devispro/ui';
import { PAYMENT_METHOD_LABEL, formatDate, formatMoney, summarizeBilling, toIsoDate } from '@devispro/core';
import { useTenant } from '../tenant-context';
import { Amount } from '../amount';
import { ReceivePaymentDialog } from '../billing/receive-payment-dialog';
import { useQuoteInvoices, useQuotePayments, type InvoiceRow, type PaymentRow } from '@/lib/billing-queries';

/** Argent reçu du client sur ce chantier : ce qui est payé, ce qui reste, et le bouton pour noter un nouveau paiement. */
export function ReceivedPanel({
  quote,
  initialInvoices,
  initialPayments,
}: {
  quote: { id: string; total: number; status: string };
  initialInvoices: InvoiceRow[];
  initialPayments: PaymentRow[];
}) {
  const { tenantId, currency, canWrite } = useTenant();
  const [open, setOpen] = React.useState(false);
  const { data: invoices = initialInvoices } = useQuoteInvoices(quote.id, initialInvoices);
  const issuedIds = React.useMemo(() => invoices.filter((i) => i.status === 'issued').map((i) => i.id), [invoices]);
  const { data: payments = initialPayments } = useQuotePayments(quote.id, issuedIds, initialPayments);
  const s = React.useMemo(() => summarizeBilling(quote.total, invoices.map((i) => ({ ...i, total: Number(i.total), paid: Number(i.paid) })), toIsoDate()), [invoices, quote.total]);
  const labelOf = React.useMemo(() => new Map(invoices.map((i) => [i.id, i.label])), [invoices]);
  const rest = Math.max(0, quote.total - s.paid);
  const pct = quote.total > 0 ? Math.min(100, (s.paid / quote.total) * 100) : 0;
  const accepted = quote.status === 'accepted';
  const live = payments.filter((p) => issuedIds.includes(p.invoice_id));

  return (
    <div className="space-y-4">
      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm text-muted">Reçu du client</p>
            <p className="text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
              <Amount value={s.paid} currency={currency} />
            </p>
            <p className="text-sm text-muted">
              sur {formatMoney(quote.total, currency)} TTC · reste {formatMoney(rest, currency)}
            </p>
          </div>
          {canWrite && accepted ? (
            <Button onClick={() => setOpen(true)}>
              <Plus className="size-4" aria-hidden /> J’ai reçu un paiement
            </Button>
          ) : null}
        </div>
        <div className="h-2 overflow-hidden rounded bg-sunken" role="img" aria-label={`${Math.round(pct)} % du devis encaissé`}>
          <div className="h-full rounded bg-emerald-600" style={{ width: `${pct}%` }} />
        </div>
        {s.overdue > 0 ? <p className="text-sm text-red-700 dark:text-red-300">{formatMoney(s.overdue, currency)} de factures sont en retard de paiement.</p> : null}
        {!accepted ? <p className="text-sm text-muted">Le devis doit être accepté pour noter un paiement.</p> : null}
      </Card>

      {live.length === 0 ? (
        <EmptyState art="invoices" title="Aucun paiement reçu pour l’instant" description="Quand le client vous paie (acompte, main d’œuvre, solde), notez-le ici : il apparaît aussitôt dans le bilan et les rapports." />
      ) : (
        <Card className="p-0 sm:p-0">
          <ul className="divide-y divide-line">
            {live.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-3 py-2">
                <Banknote className="size-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{labelOf.get(p.invoice_id) ?? 'Paiement'}</p>
                  <p className="truncate text-xs text-muted">
                    {formatDate(p.paid_on)} · {PAYMENT_METHOD_LABEL[p.method as keyof typeof PAYMENT_METHOD_LABEL] ?? p.method}
                    {p.provider ? ` · ${p.provider}` : ''}
                    {p.reference ? ` · ${p.reference}` : ''}
                  </p>
                </div>
                <Badge tone="success">{formatMoney(Number(p.amount), currency)}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <p className="text-sm">
        <Link href={`/devis/${quote.id}/facturation`} className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline dark:text-brand-300">
          Voir les factures du devis <ArrowRight className="size-4" aria-hidden />
        </Link>
      </p>

      <ReceivePaymentDialog open={open} currency={currency} tenantId={tenantId} quoteId={quote.id} toInvoice={s.toInvoice} onClose={() => setOpen(false)} />
    </div>
  );
}
