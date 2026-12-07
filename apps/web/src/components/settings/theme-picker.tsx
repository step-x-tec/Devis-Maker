'use client';

import * as React from 'react';
import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react';
import { THEME_COOKIE, parseTheme, type ThemePref } from '@devispro/core';
import { cn } from '@devispro/ui';

const OPTIONS: { value: ThemePref; label: string; hint: string; icon: LucideIcon }[] = [
  { value: 'light', label: 'Clair', hint: 'Idéal en plein soleil', icon: Sun },
  { value: 'dark', label: 'Sombre', hint: 'Repose les yeux le soir', icon: Moon },
  { value: 'auto', label: 'Auto', hint: 'Suit votre appareil', icon: Monitor },
];

/** Applique le thème tout de suite (attribut) et le mémorise dans un cookie : le serveur le relit, donc aucun flash au prochain chargement. */
function applyTheme(value: ThemePref) {
  const root = document.documentElement;
  if (value === 'auto') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', value);
  const secure = location.protocol === 'https:' ? '; secure' : '';
  document.cookie = `${THEME_COOKIE}=${value}; path=/; max-age=31536000; samesite=lax${secure}`;
  // La barre d'état suit le thème forcé (sans choix : les deux balises media du serveur décident)
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]:not([media])');
  if (meta) meta.content = value === 'dark' ? '#0b1020' : '#ea580c';
}

export function ThemePicker() {
  const [value, setValue] = React.useState<ThemePref>('auto');
  React.useEffect(() => {
    setValue(parseTheme(document.documentElement.getAttribute('data-theme')));
  }, []);

  return (
    <div role="radiogroup" aria-label="Apparence" className="grid grid-cols-3 gap-2">
      {OPTIONS.map((o) => {
        const on = value === o.value;
        const Icon = o.icon;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => {
              setValue(o.value);
              applyTheme(o.value);
            }}
            className={cn(
              'flex min-h-20 flex-col items-center justify-center gap-1 rounded-xl border px-2 py-3 text-center transition-colors active:scale-[0.98]',
              on ? 'border-brand-500 bg-brand-500/10 text-brand-700 dark:text-brand-300' : 'border-line bg-surface text-ink hover:bg-black/[0.03] dark:hover:bg-white/5',
            )}
          >
            <Icon className="size-5" aria-hidden />
            <span className="text-sm font-medium">{o.label}</span>
            <span className="hidden text-[11px] leading-tight text-muted sm:block">{o.hint}</span>
          </button>
        );
      })}
    </div>
  );
}
