'use client';

import { WifiOff } from 'lucide-react';
import { useOnline } from './use-online';

/** Bandeau discret : on sait toujours si l'écran affiche des données locales. */
export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <div
      role="status"
      className="no-print sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-20 mb-4 flex items-center gap-2 rounded-lg border border-amber-600/40 bg-amber-500/15 px-3 py-2 text-sm font-medium text-amber-900 lg:top-3 dark:text-amber-200"
    >
      <WifiOff className="size-4 shrink-0" aria-hidden />
      <span>Hors connexion — vous consultez les données enregistrées sur cet appareil.</span>
    </div>
  );
}
