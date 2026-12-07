import * as React from 'react';
import { cn } from './cn';

/**
 * Marque DevisPro : une plaque orange dont le « D » est découpé comme une équerre de chantier
 * (angle droit en haut à gauche, coin biseauté en bas à droite). Dessin propre, sans icône générique.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn('size-9 shrink-0', className)}>
      <rect width="32" height="32" rx="6" className="fill-brand-600" />
      <path d="M9 7h8.5c4.7 0 7.5 3.1 7.5 9s-2.8 9-7.5 9H9V7Zm4 3.6v10.8h4.2c2.5 0 3.8-2 3.8-5.4s-1.3-5.4-3.8-5.4H13Z" fill="#fff" fillRule="evenodd" />
      <rect x="9" y="25" width="5" height="1.6" fill="#fff" opacity="0.55" />
    </svg>
  );
}
