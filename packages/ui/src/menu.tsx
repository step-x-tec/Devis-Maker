'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { Check } from 'lucide-react';
import { cn } from './cn';

/* ───────────── Menu d'actions (bouton « ⋯ ») ─────────────
 * Rassemble les actions secondaires d'une ligne ou d'une page sans les étaler sur l'écran.
 * La liste s'ouvre à côté du bouton (au-dessus s'il manque de la place), dans <body> : un en-tête collant à flou
 * d'arrière-plan ne la rogne pas. Clavier : ↑ ↓ Début Fin, Entrée, Échap (le focus revient au bouton).
 */
export type MenuEntry =
  | { type?: 'item'; label: string; icon?: React.ReactNode; onSelect: () => void; danger?: boolean; disabled?: boolean; checked?: boolean; hint?: string }
  | { type: 'heading'; label: string }
  | { type: 'separator' };

export function Menu({
  label,
  children,
  entries,
  className,
  align = 'end',
}: {
  /** Nom accessible du bouton. */
  label: string;
  /** Contenu du bouton (icône, texte). */
  children: React.ReactNode;
  entries: readonly MenuEntry[];
  className?: string;
  align?: 'start' | 'end';
}) {
  const [open, setOpen] = React.useState(false);
  const [pos, setPos] = React.useState<{ top?: number; bottom?: number; left: number; maxH: number } | null>(null);
  const btn = React.useRef<HTMLButtonElement>(null);
  const panel = React.useRef<HTMLDivElement>(null);
  const uid = React.useId();

  const close = React.useCallback((refocus = true) => {
    setOpen(false);
    if (refocus) btn.current?.focus({ preventScroll: true });
  }, []);

  React.useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const r = btn.current.getBoundingClientRect();
    const vh = window.innerHeight;
    const vw = window.innerWidth;
    const w = 256;
    const below = vh - r.bottom - 8;
    const above = r.top - 8;
    const up = below < 220 && above > below;
    let left = align === 'end' ? r.right - w : r.left;
    left = Math.max(8, Math.min(left, vw - w - 8));
    setPos(up ? { bottom: vh - r.top + 4, left, maxH: Math.min(above, 420) } : { top: r.bottom + 4, left, maxH: Math.min(below, 420) });
  }, [open, align]);

  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (panel.current?.contains(t) || btn.current?.contains(t)) return;
      close(false);
    };
    // Le menu se ferme quand la page défile sous lui (le bouton a bougé) ; un événement de défilement sans déplacement est ignoré
    const r0 = btn.current?.getBoundingClientRect();
    const onScroll = (e: Event) => {
      if (panel.current?.contains(e.target as Node)) return;
      const r = btn.current?.getBoundingClientRect();
      if (r0 && r && Math.abs(r.top - r0.top) < 2 && Math.abs(r.left - r0.left) < 2) return;
      close(false);
    };
    document.addEventListener('pointerdown', onDown);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, [open, close]);

  // Premier élément actif à l'ouverture
  React.useEffect(() => {
    if (open && pos) panel.current?.querySelector<HTMLElement>('[role^="menuitem"]:not([disabled])')?.focus({ preventScroll: true });
  }, [open, pos]);

  function onKeyDown(e: React.KeyboardEvent) {
    const items = Array.from(panel.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]:not([disabled])') ?? []);
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(i + 1) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(i - 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items.at(-1)?.focus();
    } else if (e.key === 'Tab') close(false);
  }

  return (
    <>
      <button
        ref={btn}
        type="button"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? uid : undefined}
        onClick={() => setOpen((o) => !o)}
        className={className}
      >
        {children}
      </button>
      {open
        ? createPortal(
            <div
              ref={panel}
              id={uid}
              role="menu"
              aria-label={label}
              onKeyDown={onKeyDown}
              style={pos ? { top: pos.top, bottom: pos.bottom, left: pos.left, maxHeight: pos.maxH } : { visibility: 'hidden' }}
              className="fixed z-[70] w-64 overflow-y-auto overscroll-contain rounded-xl border border-line bg-surface p-1 text-ink shadow-[var(--shadow-raise)] animate-pop"
            >
              {entries.map((e, i) =>
                e.type === 'heading' ? (
                  <p key={i} className="px-3 pb-1 pt-2 text-xs font-medium text-muted">
                    {e.label}
                  </p>
                ) : e.type === 'separator' ? (
                  <div key={i} role="separator" className="my-1 h-px bg-line" />
                ) : (
                  <button
                    key={i}
                    type="button"
                    role={e.checked !== undefined ? 'menuitemcheckbox' : 'menuitem'}
                    aria-checked={e.checked}
                    disabled={e.disabled}
                    onClick={() => {
                      close();
                      e.onSelect();
                    }}
                    className={cn(
                      'flex min-h-10 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm focus:outline-none disabled:opacity-40',
                      e.danger ? 'text-red-600 hover:bg-red-500/10 focus:bg-red-500/10' : 'hover:bg-black/5 focus:bg-black/5 dark:hover:bg-white/10 dark:focus:bg-white/10',
                    )}
                  >
                    <span aria-hidden className="grid size-4 shrink-0 place-items-center text-muted [&>svg]:size-4">
                      {e.checked ? <Check className="text-brand-600" /> : e.icon}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{e.label}</span>
                    {e.hint ? <span className="shrink-0 text-xs text-muted">{e.hint}</span> : null}
                  </button>
                ),
              )}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
