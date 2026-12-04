'use client';

import * as React from 'react';
import { useIsMutating } from '@tanstack/react-query';
import { CloudOff, Loader2 } from 'lucide-react';

function subscribe(cb: () => void) {
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => {
    window.removeEventListener('online', cb);
    window.removeEventListener('offline', cb);
  };
}
const useOnline = () => React.useSyncExternalStore(subscribe, () => navigator.onLine, () => true);

/**
 * Témoin d'enregistrement du chantier. L'écran est « optimiste » (le geste s'affiche tout de suite) : sans témoin,
 * un technicien sur réseau faible croirait ses saisies enregistrées alors qu'elles attendent d'être envoyées.
 * Tant que des écritures sont en attente, la fermeture de l'onglet demande confirmation.
 */
export function SaveNotice() {
  const pending = useIsMutating();
  const online = useOnline();

  React.useEffect(() => {
    if (pending === 0) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [pending]);

  if (!online) {
    return (
      <div role="status" className="mb-4 flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
        <CloudOff className="size-4 shrink-0" aria-hidden />
        <span>
          Hors connexion.{' '}
          {pending > 0 ? `${pending} modification${pending > 1 ? 's' : ''} sera${pending > 1 ? 'ont' : ''} envoyée${pending > 1 ? 's' : ''} au retour du réseau : gardez cette page ouverte.` : 'Vos prochaines saisies seront envoyées au retour du réseau : gardez cette page ouverte.'}
        </span>
      </div>
    );
  }
  if (pending > 0) {
    return (
      <div role="status" className="mb-4 flex items-center gap-2 text-xs text-muted">
        <Loader2 className="size-3.5 animate-spin" aria-hidden /> Enregistrement…
      </div>
    );
  }
  return null;
}
