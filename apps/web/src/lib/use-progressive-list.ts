'use client';

import * as React from 'react';

/**
 * Affichage progressif d'une longue liste : seules les premières lignes sont dessinées, la suite arrive au défilement
 * (ou au bouton « Afficher plus »). Recherche et filtres restent instantanés (ils portent sur toute la liste en mémoire) ;
 * ce qui est évité, c'est de créer des milliers d'éléments dans la page.
 * `resetKey` : toute valeur qui change quand la recherche ou le filtre change, pour repartir du début.
 */
export function useProgressiveList<T>(items: readonly T[], resetKey: string, step = 40) {
  const [count, setCount] = React.useState(step);
  React.useEffect(() => setCount(step), [resetKey, step]);
  const hasMore = items.length > count;
  const shown = React.useMemo(() => (hasMore ? items.slice(0, count) : items), [items, count, hasMore]);
  const more = React.useCallback(() => setCount((c) => c + step), [step]);

  const observer = React.useRef<IntersectionObserver | null>(null);
  // Se ré-attache à chaque agrandissement : si la fin de liste reste visible (grand écran), la suite est demandée aussitôt
  const sentinelRef = React.useCallback(
    (el: HTMLElement | null) => {
      observer.current?.disconnect();
      observer.current = null;
      if (!el || !hasMore || typeof IntersectionObserver === 'undefined') return;
      observer.current = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && more(), { rootMargin: '600px 0px' });
      observer.current.observe(el);
    },
    // `count` : nouvelle fonction de rappel = nouvelle observation
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hasMore, more, count],
  );

  return { shown, hasMore, remaining: Math.max(0, items.length - count), sentinelRef, more };
}
