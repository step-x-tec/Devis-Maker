'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, Receipt } from 'lucide-react';
import { EmptyState, PageHeader } from '@devispro/ui';
import { billingGuide, toIsoDate } from '@devispro/core';
import { useTenant } from '../tenant-context';
import { useQuoteInvoices, useQuotePayments, type InvoiceRow, type PaymentRow } from '@/lib/billing-queries';
import { BillingGuideCard } from './billing-guide';
import { InvoiceCard } from './invoice-card';
import { PaymentDialog } from './payment-dialog';
import { SituationCard } from './situation-card';
import { TrancheForm } from './tranche-form';

export interface BillingQuote {
  id: string;
  number: string;
  title: string;
  total: number;
  tax_amount: number;
  /** Avenants acceptés compris dans `total` / `tax_amount` (le marché = devis + avenants). */
  amendmentCount?: number;
  currency: string;
  status: string;
  clientName: string | null;
  clientPhone: string | null;
  /** Moyens de paiement de l'entreprise (profil d'impression) : repris dans les messages WhatsApp. */
  payInfo: string | null;
}

/** Facturation d'un devis accepté : paiements prévus (acompte, situations, solde), émission des factures, encaissements. */
export function BillingView({
  quote,
  initialInvoices,
  initialPayments,
  situation,
}: {
  quote: BillingQuote;
  initialInvoices: InvoiceRow[];
  initialPayments: PaymentRow[];
  /** Avancement du chantier lié (null : pas de chantier démarré). */
  situation: { earnedHT: number; progressPct: number; tvaRate: number } | null;
}) {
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

  const guide = billingGuide(quote.status, quote.total, invoices, today);
  const live = invoices.filter((i) => i.status !== 'void');
  // Le solde prévu « flotte » : il se réduit quand on ajoute un autre paiement, donc il ne bloque pas l'ajout
  const committedCents = live.filter((i) => !(i.status === 'planned' && i.mode === 'balance')).reduce((sum, i) => sum + Math.round(i.total * 100), 0);
  const canAdd = canWrite && quote.status === 'accepted' && Math.round(quote.total * 100) - committedCents > 0;
  const voided = invoices.filter((i) => i.status === 'void');

  return (
    <>
      <Link href={`/devis/${quote.id}`} className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden /> Retour au devis
      </Link>
      <PageHeader
        icon={Receipt}
        title={`Facturation · ${quote.number}`}
        description={`${quote.title}${quote.clientName ? ` · ${quote.clientName}` : ''}`}
      />

      <BillingGuideCard guide={guide} currency={quote.currency} quoteTotal={quote.total} amendmentCount={quote.amendmentCount ?? 0} hasInvoices={live.length > 0} />

      <div className="space-y-4">
        {live.length === 0 ? (
          <EmptyState
            art="invoices"
            title="Aucune facture pour ce devis"
            description="Commencez par prévoir un premier paiement avec le formulaire ci-dessous."
          />
        ) : (
          <ul className="space-y-3" aria-label="Factures du devis">
            {live.map((inv) => (
              <li key={inv.id}>
                <InvoiceCard invoice={inv} payments={byInvoice.get(inv.id) ?? []} currency={quote.currency} today={today} canWrite={canWrite} tenantId={tenantId} quoteId={quote.id} onPay={setPaying} contact={{ name: quote.clientName, phone: quote.clientPhone, payInfo: quote.payInfo }} />
              </li>
            ))}
          </ul>
        )}

        {canAdd && situation ? (
          <SituationCard tenantId={tenantId} userId={userId} quoteId={quote.id} currency={quote.currency} quoteTotal={quote.total} invoices={invoices} progress={situation} />
        ) : null}

        {canAdd ? (
          <TrancheForm tenantId={tenantId} userId={userId} quoteId={quote.id} currency={quote.currency} quoteTotal={quote.total} quoteTax={quote.tax_amount} invoices={invoices} />
        ) : null}

        {voided.length > 0 ? (
          <section aria-label="Factures annulées">
            <h2 className="mb-2 text-sm font-semibold text-muted">Annulées</h2>
            <ul className="space-y-3">
              {voided.map((inv) => (
                <li key={inv.id}>
                  <InvoiceCard invoice={inv} payments={byInvoice.get(inv.id) ?? []} currency={quote.currency} today={today} canWrite={canWrite} tenantId={tenantId} quoteId={quote.id} onPay={setPaying} contact={{ name: quote.clientName, phone: quote.clientPhone, payInfo: quote.payInfo }} />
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
