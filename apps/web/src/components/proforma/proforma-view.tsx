'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, FileCheck2, Plus } from 'lucide-react';
import { Button, Card, EmptyState, PageHeader } from '@devispro/ui';
import { friendlyError } from '@devispro/core';
import { useTenant } from '../tenant-context';
import { useAddProforma, useQuoteProformas, type ProformaRow } from '@/lib/proforma-queries';
import { ProformaCard } from './proforma-card';

export interface ProformaQuote {
  id: string;
  number: string;
  title: string;
  currency: string;
  status: string;
  clientName: string | null;
  itemCount: number;
}

/** Pro forma d'un devis : documents figés et numérotés, plusieurs possibles (ex. après une révision du devis). */
export function ProformaView({ quote, initial }: { quote: ProformaQuote; initial: ProformaRow[] }) {
  const { tenantId, userId, canWrite } = useTenant();
  const { data: proformas = [] } = useQuoteProformas(quote.id, initial);
  const add = useAddProforma(tenantId, userId, quote.id);
  const [error, setError] = React.useState<string | null>(null);
  // Identifiant tiré une fois par brouillon : un double clic ne crée pas deux brouillons
  const newId = React.useRef(crypto.randomUUID());

  const hasDraft = proformas.some((p) => p.status === 'draft');
  const accepted = quote.status === 'accepted';
  const active = proformas.filter((p) => p.status !== 'void');
  const voided = proformas.filter((p) => p.status === 'void');

  function create() {
    setError(null);
    add.mutate(
      { id: newId.current, valid_until: null, notes: null },
      {
        onSuccess: () => {
          newId.current = crypto.randomUUID();
        },
        onError: (err) => setError(friendlyError(err)),
      },
    );
  }

  const card = (p: ProformaRow) => (
    <li key={p.id}>
      <ProformaCard proforma={p} currency={quote.currency} quoteId={quote.id} quoteAccepted={accepted} canWrite={canWrite} />
    </li>
  );

  return (
    <>
      <Link href={`/devis/${quote.id}`} className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden /> Retour au devis
      </Link>
      <PageHeader
        title={`Pro forma · ${quote.number}`}
        description={`${quote.title}${quote.clientName ? ` · ${quote.clientName}` : ''}`}
      />

      <Card className="mb-4 space-y-1 p-4 text-sm text-muted">
        <p>
          Une facture pro forma reprend les lignes du devis <strong className="text-ink">telles qu'elles sont au moment de l'émission</strong>. Elle porte son propre numéro et la mention « sans valeur de facture ».
        </p>
        <p>Une fois le devis accepté, vous pouvez la convertir en tranche de facture du même montant.</p>
      </Card>

      {error ? (
        <p role="alert" className="mb-3 rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      ) : null}

      <div className="space-y-4">
        {proformas.length === 0 ? (
          <EmptyState
            icon={<FileCheck2 className="size-8" />}
            title="Aucune pro forma pour ce devis"
            description={quote.itemCount === 0 ? "Ajoutez d'abord des lignes au devis : la pro forma en reprend le contenu." : "Créez un brouillon, réglez la validité, puis émettez-le pour lui attribuer un numéro."}
          />
        ) : (
          <ul className="space-y-3">{active.map(card)}</ul>
        )}

        {canWrite && !hasDraft && quote.itemCount > 0 ? (
          <Button onClick={create} loading={add.isPending}>
            <Plus className="size-4" aria-hidden /> Nouvelle pro forma
          </Button>
        ) : null}

        {voided.length > 0 ? (
          <section aria-label="Pro forma annulées">
            <h2 className="mb-2 text-sm font-semibold text-muted">Annulées</h2>
            <ul className="space-y-3">{voided.map(card)}</ul>
          </section>
        ) : null}
      </div>
    </>
  );
}
