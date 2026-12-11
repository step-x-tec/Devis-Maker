'use client';

import Link from 'next/link';
import { ArrowLeft, Palette, Printer } from 'lucide-react';
import { Button } from '@devispro/ui';

/** Barre d'outils de la facture (masquée à l'impression). Le modèle visuel suit le profil de l'entreprise (logo, couleur). */
export function InvoiceToolbar({ quoteId, back = 'facturation', backLabel = 'Facturation' }: { quoteId: string; back?: string; backLabel?: string }) {
  return (
    <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-surface p-4 shadow-sm">
      <Link href={`/devis/${quoteId}/${back}`} className="inline-flex h-9 items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden /> {backLabel}
      </Link>
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/reglages/impression" className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-sm text-muted hover:text-ink">
          <Palette className="size-4" aria-hidden /> Logo et couleurs
        </Link>
        <Button onClick={() => window.print()}>
          <Printer className="size-4" aria-hidden /> Imprimer / PDF
        </Button>
      </div>
    </div>
  );
}
