import * as React from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from './cn';

/**
 * Fond d'icônes au trait : une trame très pâle de symboles du métier (casque, règle, truelle…) derrière un écran.
 * Purement décoratif (aria-hidden, aucun clic) ; la couleur suit `currentColor` — on règle la teinte avec `text-*`.
 * Les icônes sont passées par l'appelant : seul l'écran qui s'en sert les charge.
 */
export function IconBackdrop({ icons, className, cols = 6 }: { icons: readonly LucideIcon[]; className?: string; cols?: number }) {
  const cells = Array.from({ length: cols * 6 }, (_, i) => icons[(i * 7 + Math.floor(i / cols) * 3) % icons.length]!);
  return (
    <div
      aria-hidden
      className={cn('pointer-events-none absolute inset-0 -z-10 overflow-hidden [mask-image:linear-gradient(160deg,#000_0%,transparent_75%)]', className)}
    >
      <div className="grid gap-x-8 gap-y-10 p-6 opacity-[0.07]" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {cells.map((Icon, i) => (
          <Icon key={i} strokeWidth={1.25} className="size-10 justify-self-center" style={{ transform: `rotate(${((i * 37) % 31) - 15}deg)` }} />
        ))}
      </div>
    </div>
  );
}
