import * as React from 'react';
import { cn } from './cn';

/**
 * Marque Édifaro : un « É » bâti comme une ossature — un poteau et trois poutres (les trois lignes d'un devis et les trois étapes :
 * devis, chantier, facture ; la poutre du milieu, en cours, est en cyan). L'accent aigu doré est la seule touche chaude : la lumière du
 * « faro », la pépite, l'argent reçu. Pas de rouge : il est réservé à la signature et au danger.
 * Lisible à 16 px, en monochrome et sur fond sombre. Mêmes tracés que `app/icon.svg` et les icônes d'application.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={cn('size-9 shrink-0', className)}>
      <rect width="64" height="64" rx="14" className="fill-brand-600" />
      <rect x="14" y="20" width="11" height="38" fill="#fff" />
      <rect x="27" y="20" width="23" height="8" fill="#fff" />
      <rect x="27" y="35" width="17" height="8" className="fill-brand-300" />
      <rect x="27" y="50" width="23" height="8" fill="#fff" />
      <path d="M29 14L38 3.5H46L37 14Z" fill="#f6b93b" />
    </svg>
  );
}
