'use client';

import * as React from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { cn } from './cn';
import { FIELD_BASE } from './primitives';

/* ───────────── Sélecteur (remplace <select>) ─────────────
 * Même écriture que <select> : <Select value onChange>{<option value>…</option>}</Select>, avec `name` pour les formulaires.
 * Affichage maison : la liste s'ouvre TOUJOURS contre le champ (dessous, ou dessus s'il manque de place), aussi sur téléphone :
 * on ne cherche jamais où elle est apparue. Si le champ est coincé entre les bords, on le fait d'abord défiler au centre.
 * Recherche dès 8 choix (le clavier ne s'ouvre pas tout seul sur téléphone : il cacherait la liste), clavier complet. La liste est un <dialog> à part : elle reste au-dessus d'une fenêtre ouverte et ne se fait jamais rogner.
 * Une option de valeur vide est un « libellé » : elle s'affiche dans le champ ; elle n'est listée que pour pouvoir EFFACER un choix.
 */

interface Opt {
  value: string;
  label: string;
  disabled: boolean;
}

export interface SelectChange {
  target: { value: string; name: string };
  currentTarget: { value: string; name: string };
}

export type SelectProps = Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'onChange' | 'value' | 'defaultValue' | 'size' | 'multiple' | 'children'> & {
  value?: string;
  defaultValue?: string;
  onChange?: (e: SelectChange) => void;
  children?: React.ReactNode;
  /** Force (true) ou interdit (false) le champ de recherche ; par défaut : dès 8 choix. */
  searchable?: boolean;
};

const textOf = (node: React.ReactNode): string => {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (React.isValidElement(node)) return textOf((node.props as { children?: React.ReactNode }).children);
  return '';
};

function parseOptions(children: React.ReactNode, out: Opt[] = []): Opt[] {
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    const props = child.props as { value?: string | number; disabled?: boolean; children?: React.ReactNode };
    if (child.type === React.Fragment) parseOptions(props.children, out);
    else if (child.type === 'option') {
      const label = textOf(props.children).replace(/\s+/g, ' ').trim();
      out.push({ value: props.value === undefined ? label : String(props.value), label, disabled: !!props.disabled });
    }
  });
  return out;
}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const MAX_SHOWN = 80;
const SEARCH_FROM = 8;

export const Select = React.forwardRef<HTMLButtonElement, SelectProps>(function Select(
  { className, children, value, defaultValue, onChange, searchable, name, disabled, id, required: _required, ...rest },
  ref,
) {
  const [inner, setInner] = React.useState(defaultValue ?? '');
  const current = value ?? inner;
  const options = React.useMemo(() => parseOptions(children), [children]);
  const selected = options.find((o) => o.value === current);
  const placeholder = options.find((o) => o.value === '');
  const [open, setOpen] = React.useState(false);
  const triggerRef = React.useRef<HTMLButtonElement | null>(null);
  const setRefs = (el: HTMLButtonElement | null) => {
    triggerRef.current = el;
    if (typeof ref === 'function') ref(el);
    else if (ref) (ref as React.MutableRefObject<HTMLButtonElement | null>).current = el;
  };

  function choose(v: string) {
    setOpen(false);
    if (value === undefined) setInner(v);
    if (v !== current) onChange?.({ target: { value: v, name: name ?? '' }, currentTarget: { value: v, name: name ?? '' } });
    triggerRef.current?.focus();
  }

  const showLabel = selected && selected.value !== '' ? selected.label : (placeholder?.label ?? '');
  return (
    <>
      {name ? <input type="hidden" name={name} value={current} disabled={disabled} /> : null}
      <button
        {...(rest as React.ButtonHTMLAttributes<HTMLButtonElement>)}
        ref={setRefs}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={cn(FIELD_BASE, 'flex h-11 items-center justify-between gap-2 pr-2.5 text-left', className)}
      >
        <span className={cn('min-w-0 flex-1 truncate', (!selected || selected.value === '') && 'text-muted')}>{showLabel || ' '}</span>
        <ChevronDown aria-hidden className="size-4 shrink-0 text-muted" />
      </button>
      {open ? (
        <Picker
          options={options}
          current={current}
          anchor={triggerRef.current}
          label={rest['aria-label'] ?? placeholder?.label ?? 'Choisir'}
          searchable={searchable ?? options.filter((o) => o.value !== '').length >= SEARCH_FROM}
          onPick={choose}
          onClose={() => {
            setOpen(false);
            triggerRef.current?.focus();
          }}
        />
      ) : null}
    </>
  );
});

function Picker({
  options,
  current,
  anchor,
  label,
  searchable,
  onPick,
  onClose,
}: {
  options: Opt[];
  current: string;
  anchor: HTMLElement | null;
  label: string;
  searchable: boolean;
  onPick: (v: string) => void;
  onClose: () => void;
}) {
  const dialogRef = React.useRef<HTMLDialogElement>(null);
  const listRef = React.useRef<HTMLUListElement>(null);
  const [q, setQ] = React.useState('');
  const [style, setStyle] = React.useState<React.CSSProperties>({});
  const uid = React.useId();

  // Un vide n'est proposé que pour effacer un choix déjà fait
  const pool = React.useMemo(() => options.filter((o) => o.value !== '' || current !== ''), [options, current]);
  const matches = React.useMemo(() => {
    const f = fold(q.trim());
    return f ? pool.filter((o) => o.value === '' || fold(o.label).includes(f)) : pool;
  }, [pool, q]);
  const shown = matches.slice(0, MAX_SHOWN);
  const [active, setActive] = React.useState(() => Math.max(0, shown.findIndex((o) => o.value === current)));

  // Ouverture : au-dessus de tout, collée au champ (dessous ; dessus s'il manque de place)
  React.useLayoutEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (!d.open) d.showModal();
    if (!anchor) return;
    const place = () => {
      const r = anchor.getBoundingClientRect();
      const below = window.innerHeight - r.bottom - 12;
      const above = r.top - 12;
      return { r, below, above };
    };
    let m = place();
    // Champ coincé (ni 240 px dessous ni dessus) : on le ramène au milieu de l'écran avant d'ouvrir la liste
    if (m.below < 240 && m.above < 240) {
      anchor.scrollIntoView({ block: 'center' });
      m = place();
    }
    const { r, below, above } = m;
    const up = below < 240 && above > below;
    const maxH = Math.max(160, Math.min(352, up ? above : below));
    const w = Math.min(window.innerWidth - 16, Math.max(r.width, 240));
    setStyle({ position: 'fixed', margin: 0, left: Math.max(8, Math.min(r.left, window.innerWidth - 8 - w)), width: w, maxHeight: maxH, ...(up ? { bottom: window.innerHeight - r.top + 4 } : { top: r.bottom + 4 }) });
  }, [anchor]);
  // Téléphone / tablette tactile : pas de clavier d'office (il masquerait la liste) ; l'utilisateur touche « Rechercher » s'il le veut
  const [coarse] = React.useState(() => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches);

  React.useEffect(() => {
    if (!searchable || coarse) listRef.current?.focus({ preventScroll: true });
  }, [searchable, coarse]);
  React.useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(shown.length - 1, a + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === 'Home' && !searchable) {
      e.preventDefault();
      setActive(0);
    } else if (e.key === 'End' && !searchable) {
      e.preventDefault();
      setActive(shown.length - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const o = shown[active];
      if (o && !o.disabled) onPick(o.value);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      data-popover
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      style={style}
      className={cn(
        'flex flex-col overflow-hidden border border-line bg-surface p-0 text-ink shadow-xl [border-radius:var(--radius-xl)]',
        anchor
          ? 'animate-pop'
          : 'max-sm:m-0 max-sm:mt-auto max-sm:max-h-[75dvh] max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none max-sm:border-x-0 max-sm:border-b-0 max-sm:animate-sheet max-sm:[border-radius:var(--radius-2xl)_var(--radius-2xl)_0_0] sm:animate-pop',
      )}
      onKeyDown={onKeyDown}
    >
      {anchor ? null : <div aria-hidden className="mx-auto mt-2 h-1 w-10 shrink-0 bg-line sm:hidden [border-radius:var(--radius-md)]" />}
      {searchable ? (
        <div className="flex shrink-0 items-center gap-2 border-b border-line px-3 focus-within:border-brand-600">
          <Search aria-hidden className="size-4 shrink-0 text-muted" />
          <input
            type="text"
            style={{ outline: "none" }}
            autoFocus={!coarse}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setActive(0);
            }}
            role="combobox"
            aria-expanded
            aria-controls={`${uid}-list`}
            aria-activedescendant={shown[active] ? `${uid}-${active}` : undefined}
            aria-label={`Rechercher : ${label}`}
            placeholder="Rechercher…"
            enterKeyHint="done"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            className="h-12 min-w-0 flex-1 bg-transparent text-base placeholder:text-muted sm:h-11 sm:text-sm"
          />
        </div>
      ) : null}
      <ul
        ref={listRef}
        id={`${uid}-list`}
        role="listbox"
        aria-label={label}
        tabIndex={searchable ? -1 : 0}
        style={{ outline: "none" }}
        aria-activedescendant={!searchable && shown[active] ? `${uid}-${active}` : undefined}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-1 max-sm:pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      >
        {shown.map((o, i) => {
          const on = o.value === current;
          return (
            <li
              key={o.value || '__empty'}
              id={`${uid}-${i}`}
              data-i={i}
              role="option"
              aria-selected={on}
              aria-disabled={o.disabled || undefined}
              onMouseMove={() => setActive(i)}
              onClick={() => !o.disabled && onPick(o.value)}
              className={cn(
                'flex min-h-11 cursor-pointer items-center gap-2 px-3 py-2 text-[15px] leading-snug sm:min-h-10 sm:text-sm',
                i === active && 'bg-ink/[0.06]',
                on && 'font-semibold',
                o.value === '' && 'text-muted',
                o.disabled && 'cursor-not-allowed opacity-50',
              )}
            >
              <span className="min-w-0 flex-1">{o.label}</span>
              {on ? <Check aria-hidden className="size-4 shrink-0 text-brand-700 dark:text-brand-300" /> : null}
            </li>
          );
        })}
        {shown.length === 0 ? <li role="presentation" className="px-3 py-6 text-center text-sm text-muted">Aucun résultat pour « {q.trim()} »</li> : null}
        {matches.length > shown.length ? (
          <li role="presentation" className="px-3 py-2 text-center text-xs text-muted">
            {matches.length - shown.length} autres : précisez votre recherche
          </li>
        ) : null}
      </ul>
    </dialog>
  );
}
