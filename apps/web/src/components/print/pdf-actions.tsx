'use client';

import * as React from 'react';
import { FileDown, Send } from 'lucide-react';
import { Button, useToast } from '@devispro/ui';
import { friendlyError, type PdfSpec } from '@devispro/core';
import { canShareFiles, downloadPdf, sharePdf } from '@/lib/pdf/share-pdf';

/**
 * Boutons PDF des pages d'impression : « Envoyer le PDF » (partage du fichier vers WhatsApp, e-mail… quand le navigateur le permet)
 * et « Télécharger le PDF ». Le PDF est dessiné dans le navigateur, avec le logo et la couleur de l'entreprise.
 */
export function PdfActions({ spec }: { spec: PdfSpec }) {
  const toast = useToast();
  const [busy, setBusy] = React.useState<'share' | 'download' | null>(null);
  const [canShare, setCanShare] = React.useState(false);
  React.useEffect(() => setCanShare(canShareFiles()), []);

  async function run(kind: 'share' | 'download') {
    setBusy(kind);
    try {
      if (kind === 'download') {
        await downloadPdf(spec);
        toast.success('PDF enregistré sur votre appareil.');
      } else {
        const r = await sharePdf(spec);
        if (r === 'downloaded') toast.success('PDF enregistré : joignez-le à votre message WhatsApp.');
      }
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      {canShare ? (
        <Button icon={Send} onClick={() => run('share')} loading={busy === 'share'}>
          Envoyer le PDF
        </Button>
      ) : null}
      <Button variant={canShare ? 'secondary' : 'primary'} icon={FileDown} onClick={() => run('download')} loading={busy === 'download'}>
        Télécharger le PDF
      </Button>
    </>
  );
}
