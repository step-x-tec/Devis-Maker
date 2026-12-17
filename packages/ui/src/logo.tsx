import * as React from 'react';
import { cn } from './cn';

/**
 * Marque Pilier : un « P » bâti comme un ouvrage — un pilier (la ligne de départ du devis) qui porte une arche (le chantier
 * qui se referme sur le total), séparés par un joint. L'éclat rouge au pied du pilier reprend la signature du logo S.T.E.P-X.
 * Lisible à 16 px, en monochrome et sur fond sombre. Mêmes tracés que `app/icon.svg` et les icônes d'application.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={cn('size-9 shrink-0', className)}>
      <rect width="64" height="64" rx="14" className="fill-brand-600" />
      <rect x="14" y="13" width="11" height="38" fill="#fff" />
      <path d="M28 13A14 14 0 0 1 28 41V33.5A6.5 6.5 0 0 0 28 20.5Z" className="fill-brand-300" />
      <path d="M10 56l5-5h13l-5 5z" fill="#e5252a" />
    </svg>
  );
}
