import { splitMoney } from '@devispro/core';
import { cn } from '@devispro/ui';

/** Montant : le nombre en grand, la devise plus petite et plus discrète (lecture plus rapide des colonnes de chiffres). */
export function Amount({ value, currency, className, unitClassName }: { value: number; currency: string; className?: string; unitClassName?: string }) {
  const { value: n, unit, unitFirst } = splitMoney(value, currency);
  const u = unit ? <span className={cn('mx-[0.2em] text-[max(0.62em,11px)] font-medium tracking-normal opacity-70', unitClassName)}>{unit}</span> : null;
  return (
    <span className={cn('num whitespace-nowrap', className)}>
      {unitFirst ? u : null}
      {n}
      {!unitFirst ? <>{' '}{u}</> : null}
    </span>
  );
}
