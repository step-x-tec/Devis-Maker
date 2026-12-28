'use client';

import * as React from 'react';
import { CheckCircle2, Info, TriangleAlert, X, type LucideIcon } from 'lucide-react';
import { cn } from './cn';
import { Glyph } from './pictogram';

/* ───────────── Dialog (élément <dialog> natif : accessible, piège le focus, Échap intégré) ───────────── */
export function Dialog({
  open,
  onClose,
  title,
  icon: TitleIcon,
  children,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Icône devant le titre : indique d'un coup d'œil de quoi parle la fenêtre. */
  icon?: LucideIcon;
  children: React.ReactNode;
  className?: string;
}) {
  const ref = React.useRef<HTMLDialogElement>(null);

  React.useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose(); // clic sur le fond
      }}
      // Téléphone : « feuille » collée en bas (pouce), défilante, au-dessus du clavier ; à partir de sm : fenêtre centrée
      className={cn(
        'm-auto w-[min(92vw,34rem)] rounded-2xl border border-line bg-surface p-0 text-ink shadow-2xl open:animate-pop',
        'max-sm:m-0 max-sm:mt-auto max-sm:max-h-[92dvh] max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none max-sm:border-x-0 max-sm:border-b-0 max-sm:open:animate-sheet',
        'overscroll-contain',
        className,
      )}
    >
      {open ? (
        <div className="p-5 max-sm:pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <div aria-hidden className="mx-auto -mt-2 mb-3 h-1 w-10 rounded-full bg-line sm:hidden" />
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="flex min-w-0 items-center gap-2.5 text-lg font-bold tracking-[-0.01em]">
              {TitleIcon ? <Glyph icon={TitleIcon} className="size-7 shrink-0 text-brand-600 dark:text-brand-300" /> : null}
              <span className="min-w-0">{title.replace(/ ([?!:;»])/g, '\u00A0$1')}</span>
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="grid size-11 place-items-center rounded-lg text-muted hover:bg-black/5 sm:size-9 dark:hover:bg-white/10"
            >
              <X className="size-5" />
            </button>
          </div>
          {children}
        </div>
      ) : null}
    </dialog>
  );
}

/* ───────────── Toasts ───────────── */
type ToastKind = 'success' | 'error' | 'info';
interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
}
interface ToastApi {
  success: (message: string) => void;
  error: (message: string) => void;
  info: (message: string) => void;
}

const ToastContext = React.createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const ctx = React.useContext(ToastContext);
  if (!ctx) throw new Error('useToast doit être utilisé dans <ToastProvider>');
  return ctx;
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<ToastItem[]>([]);
  const nextId = React.useRef(1);

  const push = React.useCallback((kind: ToastKind, message: string) => {
    const id = nextId.current++;
    setItems((prev) => [...prev.slice(-3), { id, kind, message }]);
    window.setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== id)), kind === 'error' ? 6000 : 3500);
  }, []);

  const api = React.useMemo<ToastApi>(
    () => ({
      success: (m) => push('success', m),
      error: (m) => push('error', m),
      info: (m) => push('info', m),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-20 z-[100] flex flex-col items-center gap-2 px-4 sm:bottom-6"
      >
        {items.map((t) => (
          <div
            key={t.id}
            role={t.kind === 'error' ? 'alert' : 'status'}
            className={cn(
              'pointer-events-auto flex w-full max-w-md animate-pop items-start gap-3 border border-l-[5px] border-line bg-surface py-3 pl-3.5 pr-2 text-sm shadow-lg',
              t.kind === 'success' && 'border-l-emerald-600',
              t.kind === 'error' && 'border-l-red-600',
              t.kind === 'info' && 'border-l-sky-600',
            )}
          >
            {t.kind === 'success' ? (
              <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0 text-emerald-600" />
            ) : t.kind === 'error' ? (
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-red-600" />
            ) : (
              <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-sky-600" />
            )}
            <span className="min-w-0 flex-1 font-medium leading-snug">{t.message}</span>
            <button
              type="button"
              onClick={() => setItems((prev) => prev.filter((x) => x.id !== t.id))}
              aria-label="Fermer la notification"
              className="-my-1 grid size-9 shrink-0 place-items-center text-muted hover:bg-black/5 dark:hover:bg-white/10"
            >
              <X className="size-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
