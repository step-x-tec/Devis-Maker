'use client';

import * as React from 'react';

/** Largeur d'une page A4 à 96 dpi : les modèles sont dessinés à cette largeur puis réduits pour l'aperçu. */
export const A4_PX = 794;

/**
 * Aperçu réduit d'une page : le contenu garde sa mise en page A4 réelle, mis à l'échelle de la largeur disponible.
 * `maxHeight` coupe les longs documents (miniatures).
 */
export function ScaledPage({ children, maxHeight, className }: { children: React.ReactNode; maxHeight?: number; className?: string }) {
  const outer = React.useRef<HTMLDivElement>(null);
  const inner = React.useRef<HTMLDivElement>(null);
  const [scale, setScale] = React.useState(0.4);
  const [height, setHeight] = React.useState(0);

  React.useEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    const measure = () => {
      const s = o.clientWidth / A4_PX;
      setScale(s);
      setHeight(i.offsetHeight * s);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(o);
    ro.observe(i);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={outer} className={className} style={{ height: maxHeight ? Math.min(height, maxHeight) : height || undefined, overflow: 'hidden', position: 'relative' }}>
      <div ref={inner} className="print-exact bg-white p-8" style={{ width: A4_PX, transform: `scale(${scale})`, transformOrigin: 'top left', position: 'absolute', top: 0, left: 0 }} aria-hidden>
        {children}
      </div>
    </div>
  );
}
