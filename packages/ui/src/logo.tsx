import * as React from 'react';
import { cn } from './cn';

/**
 * Marque Édifaro : une tour bâtie en trois assises (le devis pose la base, le chantier monte, la facture couronne l'ouvrage)
 * dont la fenêtre dorée reste allumée — le « faro », la lumière qui guide. Pas de rouge : il est réservé à la signature et au danger.
 * Lisible à 16 px, en monochrome et sur fond sombre. Mêmes tracés que `app/icon.svg` et les icônes d'application.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={cn('size-9 shrink-0', className)}>
      <rect width="64" height="64" rx="14" className="fill-brand-600" />
      <g transform="translate(0 -4)">
        <path d="M16 56L17.6 46H46.4L48 56Z" className="fill-brand-300" />
        <path d="M17.9 44L19.5 34H44.5L46.1 44Z" fill="#fff" />
        <path d="M19.8 32L21.4 22H42.6L44.2 32Z" fill="#fff" />
        <rect x="19" y="16.5" width="26" height="4" fill="#fff" />
        <rect x="28" y="24.2" width="8" height="7" rx="2" fill="#f6b93b" />
      </g>
    </svg>
  );
}
