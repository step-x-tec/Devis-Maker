'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ArrowLeft, Plus, Send, Tags } from 'lucide-react';
import { Button, Card, EmptyState, PageHeader } from '@devispro/ui';
import { useTenant } from '../tenant-context';
import {
  useItemPrices,
  useQuotePriceRequests,
  useRequestLines,
  type PriceRequestLineRow,
  type PriceRequestRow,
} from '@/lib/price-request-queries';
import { RequestCard } from './request-card';
import type { RequestItem } from './request-form-dialog';
import type { ShareInfo } from './share-link-dialog';

// Fenêtres chargées à la demande : elles ne pèsent pas sur l'ouverture de la page
const RequestFormDialog = dynamic(() => import('./request-form-dialog').then((m) => m.RequestFormDialog), { ssr: false });
const ShareLinkDialog = dynamic(() => import('./share-link-dialog').then((m) => m.ShareLinkDialog), { ssr: false });

export interface PriceRequestQuote {
  id: string;
  number: string;
  title: string;
  currency: string;
  status: string;
}

/** Demandes de prix d'un devis : le fournisseur chiffre des lignes sans compte, via un lien secret ; les prix reviennent ici. */
export function PriceRequestsView({
  quote,
  companyName,
  items,
  initialRequests,
  initialLines,
}: {
  quote: PriceRequestQuote;
  companyName: string;
  items: RequestItem[];
  initialRequests: PriceRequestRow[];
  initialLines: PriceRequestLineRow[];
}) {
  const { canWrite } = useTenant();
  const { data: requests = [] } = useQuotePriceRequests(quote.id, initialRequests);
  const ids = React.useMemo(() => requests.map((r) => r.id), [requests]);
  const { data: lines = [] } = useRequestLines(quote.id, ids, ids.join(',') === initialRequests.map((r) => r.id).join(',') ? initialLines : undefined);
  const { data: prices = items.map((i) => ({ id: i.id, unit_price: i.unit_price })) } = useItemPrices(
    quote.id,
    items.map((i) => ({ id: i.id, unit_price: i.unit_price })),
  );
  const [creating, setCreating] = React.useState(false);
  const [share, setShare] = React.useState<ShareInfo | null>(null);

  const currentPrices = React.useMemo(() => new Map(prices.map((p) => [p.id, Number(p.unit_price)])), [prices]);
  const linesByRequest = React.useMemo(() => {
    const map = new Map<string, PriceRequestLineRow[]>();
    for (const l of lines) map.set(l.request_id, [...(map.get(l.request_id) ?? []), l]);
    return map;
  }, [lines]);
  const received = requests.filter((r) => r.status === 'submitted').length;

  return (
    <>
      <Link href={`/devis/${quote.id}`} className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden /> Retour au devis
      </Link>
      <PageHeader icon={Tags} title={`Demandes de prix · ${quote.number}`} description={quote.title} />

      <Card className="mb-4 space-y-1 p-4 text-sm text-muted">
        <p>
          Envoyez des lignes <strong className="text-ink">sans vos prix</strong> à un fournisseur : il ouvre un lien, sans créer de compte, remplit ses prix et valide. Il ne voit que les désignations, quantités et unités : ni vos prix, ni votre client.
        </p>
        <p>Les prix reviennent ici. Vous les appliquez au devis en un clic (avec une marge si vous voulez), ou automatiquement dès la réponse.</p>
      </Card>

      {received > 0 ? (
        <p role="status" className="mb-3 rounded-xl bg-brand-500/10 px-3 py-2 text-sm font-medium text-brand-800 dark:text-brand-200">
          {received} réponse{received > 1 ? 's' : ''} de fournisseur à examiner.
        </p>
      ) : null}

      <div className="space-y-4">
        {canWrite ? (
          <Button onClick={() => setCreating(true)}>
            <Plus className="size-4" aria-hidden /> Nouvelle demande de prix
          </Button>
        ) : null}

        {requests.length === 0 ? (
          <EmptyState icon={<Send className="size-8" />} title="Aucune demande de prix pour ce devis" description="Créez une demande, choisissez les lignes à chiffrer et envoyez le lien par WhatsApp ou e-mail." />
        ) : (
          <ul className="space-y-3">
            {requests.map((r) => (
              <li key={r.id}>
                <RequestCard request={r} lines={linesByRequest.get(r.id) ?? []} currentPrices={currentPrices} currency={quote.currency} quoteId={quote.id} canWrite={canWrite} onShare={setShare} />
              </li>
            ))}
          </ul>
        )}
      </div>

      {creating ? <RequestFormDialog open={creating} onClose={() => setCreating(false)} quoteId={quote.id} currency={quote.currency} items={items} onCreated={setShare} /> : null}
      {share ? <ShareLinkDialog info={share} companyName={companyName} onClose={() => setShare(null)} /> : null}
    </>
  );
}
