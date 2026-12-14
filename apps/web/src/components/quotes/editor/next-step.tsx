import * as React from 'react';
import { ArrowRight } from 'lucide-react';
import { Button } from '@devispro/ui';
import type { QuoteStatus } from '@devispro/core';

/**
 * « Étape suivante » : dit en une phrase où en est le devis et propose LE bouton qui fait avancer.
 * Le débutant suit le fil (ajouter les lignes → envoyer → accepté → chantier et factures) ; le pro peut l'ignorer,
 * toutes les actions restent disponibles plus bas.
 */
export function NextStep({
  status,
  itemCount,
  canWrite,
  onSent,
  onAccepted,
  children,
}: {
  status: QuoteStatus;
  itemCount: number;
  canWrite: boolean;
  /** Passe le devis en « Envoyé ». */
  onSent: () => void;
  /** Demande de passer en « Accepté » (la confirmation est posée par la carte d'en-tête). */
  onAccepted: () => void;
  /** Boutons propres à l'étape (chantier, facturation d'un devis accepté). */
  children?: React.ReactNode;
}) {
  let text: string;
  let action: React.ReactNode = null;
  if (status === 'draft' && itemCount === 0) {
    text = 'Ajoutez les lignes du devis (articles, main d’œuvre) ; le total se calcule tout seul.';
  } else if (status === 'draft') {
    text = 'Prêt à envoyer ? Imprimez le PDF ou partagez-le par WhatsApp avec les boutons en haut, puis marquez le devis comme envoyé.';
    action = canWrite ? <Button size="sm" onClick={onSent}>Marquer comme envoyé</Button> : null;
  } else if (status === 'sent') {
    text = 'En attente de la réponse du client. Quand il accepte, le devis est verrouillé et vous pouvez facturer et démarrer le chantier.';
    action = canWrite ? <Button size="sm" onClick={onAccepted}>Le client a accepté</Button> : null;
  } else if (status === 'accepted') {
    text = 'Devis accepté. Démarrez le chantier, ou préparez les factures (acompte, solde).';
    action = children;
  } else {
    text = 'Ce devis n’a pas abouti. Dupliquez-le pour proposer une nouvelle version au client.';
  }
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-600/25 bg-brand-500/[0.06] p-3 sm:px-4">
      <p className="flex min-w-0 flex-1 basis-64 items-start gap-2 text-sm">
        <ArrowRight className="mt-0.5 size-4 shrink-0 text-brand-700 dark:text-brand-300" aria-hidden />
        <span>
          <span className="font-semibold">Étape suivante : </span>
          {text}
        </span>
      </p>
      {action ? <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div> : null}
    </div>
  );
}
