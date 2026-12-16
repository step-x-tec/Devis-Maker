import type { LucideIcon } from 'lucide-react';
import { cn } from '@devispro/ui';
import type { NavTone } from './nav-items';

/** Plaque colorée d'un écran : teinte douce au repos, pleine quand l'écran est ouvert. Les classes sont écrites en entier (Tailwind ne devine pas les noms construits). */
const TONES: Record<NavTone, { idle: string; on: string }> = {
  brand: { idle: 'bg-brand-500/12 text-brand-700 dark:text-brand-300', on: 'bg-brand-600 text-white' },
  sky: { idle: 'bg-sky-500/12 text-sky-700 dark:text-sky-300', on: 'bg-sky-600 text-white' },
  amber: { idle: 'bg-amber-500/15 text-amber-700 dark:text-amber-300', on: 'bg-amber-600 text-white' },
  emerald: { idle: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300', on: 'bg-emerald-600 text-white' },
  violet: { idle: 'bg-violet-500/12 text-violet-700 dark:text-violet-300', on: 'bg-violet-600 text-white' },
  teal: { idle: 'bg-teal-500/12 text-teal-700 dark:text-teal-300', on: 'bg-teal-600 text-white' },
  indigo: { idle: 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300', on: 'bg-indigo-600 text-white' },
  cyan: { idle: 'bg-cyan-500/12 text-cyan-700 dark:text-cyan-300', on: 'bg-cyan-600 text-white' },
  slate: { idle: 'bg-ink/[0.06] text-muted', on: 'bg-ink text-surface' },
};

const SIZES = {
  side: { box: 'size-7 rounded-md', icon: 'size-4' },
  bar: { box: 'h-7 w-12 rounded-lg', icon: 'size-[18px]' },
  sheet: { box: 'size-11 rounded-xl', icon: 'size-6' },
} as const;

export function NavGlyph({ icon: Icon, tone, active, size }: { icon: LucideIcon; tone: NavTone; active: boolean; size: keyof typeof SIZES }) {
  const s = SIZES[size];
  return (
    <span aria-hidden className={cn('grid shrink-0 place-items-center transition-colors', s.box, active ? TONES[tone].on : TONES[tone].idle)}>
      <Icon className={s.icon} />
    </span>
  );
}
