'use client';

import type { PdfSpec } from '@devispro/core';
import { PdfActions } from './pdf-actions';
import { PrintBar } from './print-bar';

/** Barre d'outils de la facture (masquée à l'impression). Le modèle visuel suit le profil de l'entreprise (logo, couleur). */
export function InvoiceToolbar({ quoteId, back = 'facturation', backLabel = 'Facturation', pdf }: { quoteId: string; back?: string; backLabel?: string; pdf?: PdfSpec }) {
  return <PrintBar back={{ href: `/devis/${quoteId}/${back}`, label: backLabel }} actions={pdf ? <PdfActions spec={pdf} /> : null} primaryPrint={!pdf} />;
}
