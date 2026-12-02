import { Check, CloudOff, Loader2 } from 'lucide-react';

export function SaveIndicator({ state }: { state: 'saving' | 'saved' | 'error' }) {
  if (state === 'saving')
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-muted" aria-live="polite">
        <Loader2 className="size-3.5 animate-spin" aria-hidden /> Enregistrement…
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
      <Check className="size-3.5 text-emerald-500" aria-hidden /> Enregistré
    </span>
  );
}
