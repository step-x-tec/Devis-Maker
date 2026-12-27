import { Check, Clock, CloudOff, Loader2 } from 'lucide-react';

export function SaveIndicator({ state, queued = false }: { state: 'saving' | 'saved' | 'error'; queued?: boolean }) {
  // Rangé sur l'appareil, pas encore chez le serveur : on ne dit jamais « Enregistré » à tort
  if (queued && state !== 'error')
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 dark:text-amber-300" aria-live="polite">
        <Clock className="size-3.5" aria-hidden /> Enregistré sur l’appareil · envoi en attente
      </span>
    );
  if (state === 'saving')
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-muted" aria-live="polite">
        <Loader2 className="size-3.5 animate-spin" aria-hidden /> <span className="max-sm:sr-only">Enregistrement…</span>
      </span>
    );
  if (state === 'error')
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-red-600" role="alert">
        <CloudOff className="size-3.5" aria-hidden /> Non enregistré
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted" aria-live="polite">
      <Check className="size-3.5 text-emerald-500" aria-hidden /> <span className="max-sm:sr-only">Enregistré</span>
    </span>
  );
}
