'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, Receipt } from 'lucide-react';
import { Card, EmptyState, PageHeader } from '@devispro/ui';
import { formatMoney, summarizeBilling, toIsoDate } from '@devispro/core';
import { useTenant } from '../tenant-context';
import { useQuoteInvoices, useQuotePayments, type InvoiceRow, type PaymentRow } from '@/lib/billing-queries';
import { InvoiceCard } from './invoice-card';
import { PaymentDialog } from './payment-dialog';
import { TrancheForm } from './tranche-form';

export interface BillingQuote {
  id: string;
  number: string;
  title: string;
  total: number;
  tax_amount: number;
  currency: string;
  status: string;
  clientName: string | null;
}

function Stat({ label, value, tone, wide }: { label: string; value: string; tone?: 'danger' | 'success'; wide?: boolean }) {
  return (
    <Card className={`space-y-1 p-3 sm:p-4 ${wide ? 'col-span-2 lg:col-span-1' : ''}`}>
      <p className="text-xs text-muted">{label}</p>
      <p className={`break-words text-base font-semibold tabular-nums sm:text-lg ${tone === 'danger' ? 'text-red-600 dark:text-red-400' : tone === 'success' ? 'text-emerald-600 dark:text-emerald-400' : ''}`}>{value}</p>
    </Card>
  );
}

/** Facturation d'un devis accepté : échéancier de tranches, émission des factures, encaissements. */
export function BillingView({ quote, initialInvoices, initialPayments }: { quote: BillingQuote; initialInvoices: InvoiceRow[]; initialPayments: PaymentRow[] }) {
  const { tenantId, userId, canWrite } = useTenant();
  const { data: invoices = [] } = useQuoteInvoices(quote.id, initialInvoices);
  const ids = React.useMemo(() => invoices.map((i) => i.id), [invoices]);
  const { data: payments = [] } = useQuotePayments(quote.id, ids, initialPayments);
  const [paying, setPaying] = React.useState<InvoiceRow | null>(null);
  // La date du jour est figée au chargement du composant (même valeur pour toute la page)
  const [today] = React.useState(() => toIsoDate());

  const byInvoice = React.useMemo(() => {
    const m = new Map<string, PaymentRow[]>();
    for (const p of payments) m.set(p.invoice_id, [...(m.get(p.invoice_id) ?? []), p]);
    return m;
  }, [payments]);
  // L'invoice en cours d'encaissement suit les données rechargées (reste à payer à jour)
  const payingNow = paying ? (invoices.find((i) => i.id === paying.id) ?? null) : null;

  const s = summarizeBilling(quote.total, invoices, today);
  const money = (n: number) => formatMoney(n, quote.currency);
  const live = invoices.filter((i) => i.status !== 'void');
  // Le solde planifié « flotte » : il se réduit quand on ajoute une autre tranche, donc il ne bloque pas l'ajout
  const committedCents = live.filter((i) => !(i.status === 'planned' && i.mode === 'balance')).reduce((sum, i) => sum + Math.round(i.total * 100), 0);
  const canAdd = canWrite && quote.status === 'accepted' && Math.round(quote.total * 100) - committedCents > 0;
  const voided = invoices.filter((i) => i.status === 'void');

  return (
    <>
      <Link href={`/devis/${quote.id}`} className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden /> Retour au devis
      </Link>
      <PageHeader
        title={`Facturation · ${quote.number}`}
        description={`${quote.title}${quote.clientName ? ` · ${quote.clientName}` : ''}`}
      />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Devis TTC" value={money(quote.total)} wide />
        <Stat label="Facturé" value={money(s.invoiced)} />
        <Stat label="Encaissé" value={money(s.paid)} tone="success" />
        <Stat label="Reste à encaisser" value={money(s.toCollect)} tone={s.overdue > 0 ? 'danger' : undefined} />
        <Stat label="Reste à facturer" value={money(s.toInvoice)} />
      </div>
      {s.planned > 0 ? <p className="-mt-3 mb-4 text-xs text-muted">Dont {money(s.planned)} déjà prévu dans l'échéancier (tranches non émises).</p> : null}
      {s.overdue > 0 ? (
        <p role="status" className="mb-4 rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">
          {money(s.overdue)} en retard de paiement : relancez le client.
        </p>
      ) : null}

      <div className="space-y-4">
        {live.length === 0 ? (
          <EmptyState
            icon={<Receipt className="size-8" />}
            title="Aucune facture pour ce devis"
            description="Prévoyez l'échéancier : un acompte à la commande, des situations pendant le chantier, puis le solde. Chaque tranche devient une facture numérotée quand vous l'émettez."
          />
        ) : (
          <ul className="space-y-3">
            {live.map((inv) => (
              <li key={inv.id}>
                <InvoiceCard invoice={inv} payments={byInvoice.get(inv.id) ?? []} currency={quote.currency} today={today} canWrite={canWrite} tenantId={tenantId} quoteId={quote.id} onPay={setPaying} />
              </li>
            ))}
          </ul>
        )}

        {canAdd ? (
          <TrancheForm tenantId={tenantId} userId={userId} quoteId={quote.id} currency={quote.currency} quoteTotal={quote.total} quoteTax={quote.tax_amount} invoices={invoices} />
        ) : null}

        {voided.length > 0 ? (
          <section aria-label="Factures annulées">
            <h2 className="mb-2 text-sm font-semibold text-muted">Annulées</h2>
            <ul className="space-y-3">
              {voided.map((inv) => (
                <li key={inv.id}>
                  <InvoiceCard invoice={inv} payments={byInvoice.get(inv.id) ?? []} currency={quote.currency} today={today} canWrite={canWrite} tenantId={tenantId} quoteId={quote.id} onPay={setPaying} />
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      <PaymentDialog invoice={payingNow} currency={quote.currency} tenantId={tenantId} userId={userId} quoteId={quote.id} onClose={() => setPaying(null)} />
    </>
  );
}
