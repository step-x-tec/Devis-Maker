import * as React from 'react';
import { ArrowRight } from 'lucide-react';
import type { QuoteStatus } from '@devispro/core';

/** Texte de l'étape suivante selon le statut (le bouton qui fait avancer est dans le ruban, toujours visible). */
export function nextStepText(status: QuoteStatus, itemCount: number): string {
  if (status === 'draft' && itemCount === 0) return 'Ajoutez les lignes du devis (articles, main d’œuvre) ; le total se calcule tout seul.';
  if (status === 'draft') return 'Prêt ? Envoyez le PDF ou partagez-le par WhatsApp (boutons en haut), puis marquez le devis comme envoyé.';
  if (status === 'sent') return 'En attente du client. Quand il accepte, cliquez « Le client a accepté » : le devis est verrouillé et vous pouvez facturer et démarrer le chantier.';
  if (status === 'accepted') return 'Devis accepté. Démarrez le chantier ou préparez les factures (acompte, solde) avec les boutons en haut.';
  return 'Ce devis n’a pas abouti. Dupliquez-le pour proposer une nouvelle version au client.';
}

/** « Étape suivante » : une phrase, pas un bloc. Le pro la passe d'un coup d'œil, le débutant suit le fil. */
export function NextStep({ status, itemCount }: { status: QuoteStatus; itemCount: number }) {
  return (
    <p className="mb-3 flex items-start gap-2 rounded-lg border border-brand-600/20 bg-brand-500/[0.06] px-3 py-2 text-sm">
      <ArrowRight className="mt-0.5 size-4 shrink-0 text-brand-700 dark:text-brand-300" aria-hidden />
      <span>
        <span className="font-semibold">Étape suivante : </span>
        {nextStepText(status, itemCount)}
      </span>
    </p>
  );
}
