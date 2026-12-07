'use client';

import * as React from 'react';
import { useOutbox } from '@/lib/outbox';
import { ConfirmDialog } from './confirm-dialog';

/**
 * Formulaire de déconnexion. S'il reste des modifications non envoyées (hors connexion), la déconnexion
 * efface les données de l'appareil : on demande donc confirmation avant de les perdre.
 */
export function SignOutForm({ children }: { children: React.ReactNode }) {
  const { pending } = useOutbox();
  const ref = React.useRef<HTMLFormElement>(null);
  const confirmed = React.useRef(false);
  const [ask, setAsk] = React.useState(false);

  return (
    <form
      ref={ref}
      action="/auth/signout"
      method="post"
      onSubmit={(e) => {
        if (pending > 0 && !confirmed.current) {
          e.preventDefault();
          setAsk(true);
        }
      }}
    >
      {children}
      <ConfirmDialog
        open={ask}
        onClose={() => setAsk(false)}
        title="Se déconnecter sans envoyer ?"
        confirmLabel="Se déconnecter quand même"
        cancelLabel="Rester connecté"
        onConfirm={() => {
          confirmed.current = true;
          setAsk(false);
          ref.current?.requestSubmit();
        }}
      >
        <p>
          <strong>
            {pending} modification{pending > 1 ? 's ne sont' : ' n’est'} pas encore envoyée{pending > 1 ? 's' : ''}
          </strong>{' '}
          au serveur.
        </p>
        <p className="text-muted">Se déconnecter maintenant les supprime de cet appareil, définitivement. Reconnectez-vous au réseau pour les envoyer d’abord.</p>
      </ConfirmDialog>
    </form>
  );
}
