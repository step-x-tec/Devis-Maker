'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, FilePlus2, FileDiff } from 'lucide-react';
import { Button, Card, EmptyState, PageHeader } from '@devispro/ui';
import { formatMoney, marketTotals, type AmendmentStatus } from '@devispro/core';
import { useTenant } from '../tenant-context';
import { useQuoteAmendments, type QuoteAmendments } from '@/lib/amendment-queries';
import { AmendmentCard } from './amendment-card';
import { AmendmentFormDialog } from './amendment-form';

export interface AmendmentsQuote {
  id: string;
  number: string;
  title: string;
  currency: string;
  status: string;
  total: number;
  tax_amount: number;
  clientName: string | null;
  /** Une facture (hors solde prévu) existe déjà. */
  hasInvoices: boolean;
}

/** Avenants d'un devis accepté : documents séparés ; marché = devis + avenants acceptés. */
export function AmendmentsView({ quote, initial, baseItems }: { quote: AmendmentsQuote; initial: QuoteAmendments; baseItems: Array<{ id: string; label: string }> }) {
  const { tenantId, userId, canWrite } = useTenant();
  const { data = initial } = useQuoteAmendments(quote.id, initial);
  const [creating, setCreating] = React.useState(false);
  const [justCreated, setJustCreated] = React.useState<string | null>(null);

  const market = marketTotals(
    quote,
    data.amendments.map((a) => ({ status: a.status as AmendmentStatus, total: a.total, tax_amount: a.tax_amount })),
  );
  const accepted = data.amendments.filter((a) => a.status === 'accepted');
  const addedTotal = Math.round((market.total - quote.total) * 100) / 100;
  const itemsOf = React.useMemo(() => {
    const m = new Map<string, QuoteAmendments['items']>();
    for (const i of data.items) m.set(i.amendment_id, [...(m.get(i.amendment_id) ?? []), i]);
    return m;
  }, [data.items]);
  const active = data.amendments.filter((a) => a.status !== 'void');
  const voided = data.amendments.filter((a) => a.status === 'void');
  const canCreate = canWrite && quote.status === 'accepted';

  const card = (a: QuoteAmendments['amendments'][number]) => (
    <li key={a.id}>
      <AmendmentCard
        amendment={a}
        items={itemsOf.get(a.id) ?? []}
        baseItems={baseItems}
        currency={quote.currency}
        tenantId={tenantId}
        quoteId={quote.id}
        canWrite={canWrite}
        invoiced={quote.hasInvoices}
        defaultOpen={a.id === justCreated || a.status === 'draft'}
      />
    </li>
  );

  return (
    <>
      <Link href={`/devis/${quote.id}`} className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden /> Retour au devis
      </Link>
      <PageHeader icon={FileDiff} title={`Avenants · ${quote.number}`} description={`${quote.title}${quote.clientName ? ` · ${quote.clientName}` : ''}`} />

      <Card className="mb-4 space-y-3">
        <dl className="grid gap-3 sm:grid-cols-3">
          <div>
            <dt className="text-xs text-muted">Devis d’origine TTC</dt>
            <dd className="text-base font-semibold tabular-nums">{formatMoney(quote.total, quote.currency)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Avenants acceptés ({accepted.length})</dt>
            <dd className={addedTotal < 0 ? 'text-base font-semibold tabular-nums text-red-700 dark:text-red-300' : 'text-base font-semibold tabular-nums'}>
              {addedTotal > 0 ? '+ ' : ''}
              {formatMoney(addedTotal, quote.currency)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Marché TTC</dt>
            <dd className="text-lg font-bold tabular-nums">{formatMoney(market.total, quote.currency)}</dd>
          </div>
        </dl>
        <p className="text-sm text-muted">
          Le marché sert de plafond de facturation, de base au suivi du chantier et à la facture de situation. Le devis d’origine, lui, ne change jamais.
        </p>
      </Card>

      <div className="space-y-4">
        {data.amendments.length === 0 ? (
          <EmptyState
            art="quotes"
            title="Aucun avenant sur ce devis"
            description="Le client demande des travaux en plus, ou en moins ? Créez un avenant : il porte son propre numéro et son propre accord."
          />
        ) : (
          <ul className="space-y-3">{active.map(card)}</ul>
        )}

        {canCreate ? (
          <Button icon={FilePlus2} onClick={() => setCreating(true)}>
            Nouvel avenant
          </Button>
        ) : !canWrite ? null : (
          <p className="text-sm text-muted">Seul un devis accepté peut recevoir un avenant.</p>
        )}

        {voided.length > 0 ? (
          <section aria-label="Avenants annulés">
            <h2 className="mb-2 text-sm font-semibold text-muted">Annulés</h2>
            <ul className="space-y-3">{voided.map(card)}</ul>
          </section>
        ) : null}
      </div>

      <AmendmentFormDialog open={creating} onClose={() => setCreating(false)} tenantId={tenantId} userId={userId} quoteId={quote.id} onCreated={setJustCreated} />
    </>
  );
}
