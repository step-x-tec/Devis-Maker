'use client';

import * as React from 'react';
import { splitMoney } from '@devispro/core';

const useIsoLayoutEffect = typeof window === 'undefined' ? React.useEffect : React.useLayoutEffect;

/**
 * Le montant « monte » jusqu'à sa valeur à l'ouverture de l'accueil (0,7 s) : un seul geste, sur le chiffre qui compte.
 * Le serveur rend déjà la bonne valeur ; sans mouvement demandé (prefers-reduced-motion) ou sans JS, rien ne bouge.
 */
export function CountUp({ value, currency }: { value: number; currency: string }) {
  const [shown, setShown] = React.useState(value);
  useIsoLayoutEffect(() => {
    if (value === 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShown(value);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const dur = 700;
    setShown(0);
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / dur);
      const eased = 1 - Math.pow(1 - k, 3);
      setShown(Math.round(value * eased));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  const { value: n, unit, unitFirst } = splitMoney(shown, currency);
  const u = unit ? <span className="mx-[0.2em] text-[max(0.5em,12px)] font-medium tracking-normal opacity-70">{unit}</span> : null;
  return (
    <span className="num whitespace-nowrap">
      {unitFirst ? u : null}
      {n}
      {!unitFirst ? <>{' '}{u}</> : null}
    </span>
  );
}
