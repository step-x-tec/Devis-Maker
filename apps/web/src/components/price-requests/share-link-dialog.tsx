'use client';

import * as React from 'react';
import { Copy, Link2, Mail, MessageCircle, X } from 'lucide-react';
import { Button, Dialog, useToast } from '@devispro/ui';
import { formatDate, priceRequestLink, priceRequestMessage } from '@devispro/core';

export interface ShareInfo {
  token: string;
  supplier: string;
  title: string;
  expiresAt: string;
}

/**
 * Lien à transmettre au fournisseur. Le jeton n'est affiché qu'ici, UNE fois : la base n'en garde que l'empreinte.
 * Perdu ? « Nouveau lien » (l'ancien cesse alors de fonctionner).
 */
export function ShareLinkDialog({ info, companyName, onClose }: { info: ShareInfo | null; companyName: string; onClose: () => void }) {
  const toast = useToast();
  const link = info ? priceRequestLink(window.location.origin, info.token) : '';
  const message = info ? priceRequestMessage({ company: companyName, supplier: info.supplier, title: info.title, link, expiresOn: formatDate(info.expiresAt) }) : '';

  async function copy(text: string, ok: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(ok);
    } catch {
      toast.error('Copie impossible : sélectionnez le texte et copiez-le à la main.');
    }
  }

  const actionClass = 'inline-flex h-10 items-center gap-1.5 rounded-xl border border-line px-3 text-sm font-medium hover:bg-black/5 sm:h-9 dark:hover:bg-white/5';

  return (
    <Dialog open={info !== null} onClose={onClose} icon={Link2} title="Lien à envoyer au fournisseur">
      {info ? (
        <div className="space-y-4">
          <p className="text-sm text-muted">
            Envoyez ce lien à <strong className="text-ink">{info.supplier}</strong>. Il n'a pas besoin de compte : il voit seulement les désignations, quantités et unités, jamais vos prix ni votre client.
          </p>
          <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label="Lien de la demande de prix" className="h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm sm:h-9" />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => copy(link, 'Lien copié.')}>
              <Copy className="size-4" aria-hidden /> Copier le lien
            </Button>
            <a className={actionClass} href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="size-4" aria-hidden /> WhatsApp
            </a>
            <a className={actionClass} href={`mailto:?subject=${encodeURIComponent(`Demande de prix — ${info.title}`)}&body=${encodeURIComponent(message)}`}>
              <Mail className="size-4" aria-hidden /> E-mail
            </a>
          </div>
          <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
            Ce lien ne sera plus affichable après fermeture de cette fenêtre. Si vous le perdez, utilisez « Nouveau lien » : l'ancien cessera de fonctionner. Valable jusqu'au {formatDate(info.expiresAt)}.
          </p>
          <div className="flex justify-end">
            <Button icon={X} variant="secondary" onClick={onClose}>
              Fermer
            </Button>
          </div>
        </div>
      ) : null}
    </Dialog>
  );
}
