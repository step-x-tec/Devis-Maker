'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FileText, Plus, Receipt, X } from 'lucide-react';
import { Button, Dialog, Field, Select, buttonClass } from '@devispro/ui';

export interface BillableQuote {
  id: string;
  number: string;
  title: string;
  client: string | null;
}

/**
 * « Nouvelle facture » : une facture se prépare toujours depuis un devis accepté (tranches d'échéancier). On choisit le devis,
 * puis on arrive sur sa facturation, au formulaire de nouvelle tranche. Les montants et numéros restent calculés par la base.
 */
export function NewInvoiceDialog({ open, quotes, onClose }: { open: boolean; quotes: BillableQuote[]; onClose: () => void }) {
  const router = useRouter();
  const [quoteId, setQuoteId] = React.useState('');

  React.useEffect(() => {
    if (open) setQuoteId(quotes[0]?.id ?? '');
  }, [open, quotes]);

  function go(e: React.FormEvent) {
    e.preventDefault();
    if (!quoteId) return;
    onClose();
    router.push(`/devis/${quoteId}/facturation#nouveau-paiement`);
  }

  return (
    <Dialog open={open} onClose={onClose} icon={Receipt} title="Nouvelle facture">
      {quotes.length === 0 ? (
        <div className="space-y-4">
          <p className="text-sm text-muted">Une facture se prépare depuis un devis accepté. Aucun devis n’est accepté pour l’instant : passez un devis au statut « Accepté », puis revenez ici.</p>
          <div className="flex justify-end gap-2">
            <Button icon={X} variant="secondary" onClick={onClose}>
              Fermer
            </Button>
            <Link href="/devis" className={buttonClass()}>
              <FileText className="size-4" aria-hidden /> Voir mes devis
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={go} className="space-y-3" noValidate>
          <Field label="Pour quel devis accepté ?" htmlFor="ni-quote" hint="Vous prévoyez ensuite l’acompte, le solde ou une facture ponctuelle.">
            <Select id="ni-quote" value={quoteId} onChange={(e) => setQuoteId(e.target.value)}>
              {quotes.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.number} · {q.title}
                  {q.client ? ` · ${q.client}` : ''}
                </option>
              ))}
            </Select>
          </Field>
          <div className="flex justify-end gap-2 pt-1">
            <Button icon={X} variant="secondary" onClick={onClose}>
              Annuler
            </Button>
            <Button icon={Plus} type="submit">
              Préparer la facture
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
