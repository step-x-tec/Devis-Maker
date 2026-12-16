import { type LucideIcon } from 'lucide-react';
import * as React from 'react';
import { Card, cn } from '@devispro/ui';
import { Amount } from '../amount';

/** Choix entre quelques options côte à côte (période, onglet). */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: readonly (readonly [T, string, LucideIcon?])[];
  label: string;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn('flex gap-1 overflow-x-auto', className)}>
      {options.map(([id, text, Icon]) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className={cn(
            'inline-flex h-11 shrink-0 items-center gap-2 rounded-xl px-3 text-sm font-medium transition-colors',
            value === id ? 'bg-brand-500/10 text-brand-700 dark:text-brand-300' : 'text-muted hover:bg-black/5 dark:hover:bg-white/5',
          )}
        >
          {Icon ? <Icon className="size-4 shrink-0" aria-hidden /> : null}
          {text}
        </button>
      ))}
    </div>
  );
}

/** Une phrase qui dit l'essentiel avant les chiffres. */
export function Headline({ children }: { children: React.ReactNode }) {
  return <p className="mb-4 max-w-prose text-base leading-relaxed">{children}</p>;
}

export function Stat({ label, value, currency, tone, hint }: { label: string; value: number; currency: string; tone?: 'good' | 'bad'; hint?: string }) {
  return (
    <Card className="space-y-1 p-3 sm:p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className={cn('text-lg font-semibold tabular-nums', tone === 'good' && 'text-emerald-600 dark:text-emerald-400', tone === 'bad' && 'text-red-600 dark:text-red-400')}>
        <Amount value={value} currency={currency} />
      </p>
      {hint ? <p className="text-xs text-muted">{hint}</p> : null}
    </Card>
  );
}

export function Count({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <Card className="space-y-1 p-3 sm:p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className="num text-lg font-semibold">{value}</p>
      {hint ? <p className="text-xs text-muted">{hint}</p> : null}
    </Card>
  );
}

export function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="text-base font-semibold">{title}</h2>
      {hint ? <p className="mb-3 mt-0.5 max-w-prose text-sm text-muted">{hint}</p> : <div className="mb-3" />}
      {children}
    </section>
  );
}

/** Barre horizontale : part de `value` sur `max`. */
export function Bar({ value, max, tone = 'brand' }: { value: number; max: number; tone?: 'brand' | 'good' | 'bad' | 'muted' }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  const color = { brand: 'bg-brand-600', good: 'bg-emerald-600', bad: 'bg-red-600', muted: 'bg-ink/30' }[tone];
  return (
    <div className="h-2 w-full overflow-hidden rounded bg-sunken" aria-hidden>
      <div className={cn('h-full rounded', color)} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Note({ children }: { children: React.ReactNode }) {
  return <p className="mt-6 max-w-prose text-xs leading-relaxed text-muted">{children}</p>;
}
