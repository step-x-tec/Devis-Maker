'use client';

import * as React from 'react';
import { cn } from './cn';
import { Input } from './primitives';

/* ───────────── Champ avec suggestions (remplace <input list> + <datalist>) ─────────────
 * La liste est dessinée par l'application (même style partout), filtrée sans tenir compte des accents ni des majuscules,
 * limitée à `max` entrées : un catalogue de milliers d'articles ne ralentit rien. La saisie libre reste toujours possible.
 */
export interface Suggestion {
  value: string;
  /** Texte secondaire à droite (prix, unité…). */
  hint?: string;
}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export type SuggestInputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'defaultValue' | 'onChange' | 'list'> & {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  suggestions: readonly Suggestion[];
  max?: number;
  /** Caractères à saisir avant d'afficher des suggestions (0 = dès la prise de focus). */
  minChars?: number;
  /** Classes du conteneur (placement dans une grille). */
  wrapperClassName?: string;
};

export function SuggestInput({ value, defaultValue, onValueChange, suggestions, max = 8, minChars = 1, className, wrapperClassName, onFocus, onBlur, onKeyDown, ...rest }: SuggestInputProps) {
  const [inner, setInner] = React.useState(defaultValue ?? '');
  const text = value ?? inner;
  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState(0);
  const uid = React.useId();

  const shown = React.useMemo(() => {
    if (!open) return [];
    const f = fold(text.trim());
    if (f.length < minChars) return [];
    const starts: Suggestion[] = [];
    const contains: Suggestion[] = [];
    for (const s of suggestions) {
      const v = fold(s.value);
      if (v === f) continue; // déjà saisi en entier
      if (!f || v.startsWith(f)) starts.push(s);
      else if (v.includes(f)) contains.push(s);
      if (starts.length >= max) break;
    }
    return [...starts, ...contains].slice(0, max);
  }, [open, text, suggestions, max, minChars]);

  function set(v: string) {
    if (value === undefined) setInner(v);
    onValueChange?.(v);
  }
  function pick(s: Suggestion) {
    set(s.value);
    setOpen(false);
  }

  return (
    <div className={cn('relative', wrapperClassName)}>
      <Input
        {...rest}
        value={text}
        className={className}
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={shown.length > 0}
        aria-controls={`${uid}-list`}
        aria-activedescendant={shown.length > 0 ? `${uid}-${active}` : undefined}
        onChange={(e) => {
          set(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onFocus={(e) => {
          setOpen(true);
          onFocus?.(e);
          // Les suggestions s'affichent sous le champ : s'il est trop bas (clavier compris), on le remonte pour qu'elles soient visibles
          const el = e.currentTarget;
          window.setTimeout(() => {
            if (document.activeElement !== el) return;
            const vh = window.visualViewport?.height ?? window.innerHeight;
            if (el.getBoundingClientRect().bottom + 200 > vh) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
          }, 250);
        }}
        onBlur={(e) => {
          setOpen(false);
          onBlur?.(e);
        }}
        onKeyDown={(e) => {
          onKeyDown?.(e);
          if (e.defaultPrevented || shown.length === 0) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((a) => Math.min(shown.length - 1, a + 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((a) => Math.max(0, a - 1));
          } else if (e.key === 'Enter') {
            e.preventDefault();
            const s = shown[active];
            if (s) pick(s);
          } else if (e.key === 'Escape') {
            e.stopPropagation();
            setOpen(false);
          }
        }}
      />
      {shown.length > 0 ? (
        <ul
          id={`${uid}-list`}
          role="listbox"
          // Les clics sur la liste ne doivent pas retirer le focus du champ
          onMouseDown={(e) => e.preventDefault()}
          className="absolute inset-x-0 top-full z-50 mt-1 max-h-60 overflow-y-auto border border-line bg-surface py-1 shadow-lg [border-radius:var(--radius-lg)]"
        >
          {shown.map((s, i) => (
            <li
              key={s.value}
              id={`${uid}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseMove={() => setActive(i)}
              onClick={() => pick(s)}
              className={cn('flex min-h-11 cursor-pointer items-center justify-between gap-3 px-3 py-1.5 text-sm sm:min-h-9', i === active && 'bg-ink/[0.06]')}
            >
              <span className="min-w-0 flex-1 truncate">{s.value}</span>
              {s.hint ? <span className="shrink-0 text-xs text-muted tabular-nums">{s.hint}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
