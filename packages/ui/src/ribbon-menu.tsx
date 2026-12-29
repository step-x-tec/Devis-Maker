'use client';

import * as React from 'react';
import { ChevronDown, type LucideIcon } from 'lucide-react';
import { Menu, type MenuEntry } from './menu';
import { Glyph } from './pictogram';
import { ribbonItemClass, RibbonLabel } from './ribbon';

/**
 * Commande du ruban qui en rassemble plusieurs (« Export » = PDF, PDF en anglais, Excel…) : une seule plaque au lieu de trois.
 * Sur téléphone c'est une icône d'application comme les autres, avec une petite flèche dans son coin ; sur écran large la flèche suit le libellé.
 * La liste s'ouvre par le composant `Menu` (clavier, Échap, fermeture au défilement).
 */
export function RibbonMenu({
  label,
  short,
  icon,
  entries,
  primary,
}: {
  /** Nom du menu, aussi son nom accessible. */
  label: string;
  /** Libellé court sous l'icône sur téléphone. */
  short?: string;
  icon: LucideIcon;
  entries: readonly MenuEntry[];
  primary?: boolean;
}) {
  return (
    <Menu label={label} entries={entries} align="start" className={ribbonItemClass({ primary })}>
      <Glyph icon={icon} /> <RibbonLabel short={short}>{label}</RibbonLabel>
      <ChevronDown
        aria-hidden
        className="!size-3.5 !rounded-sm !bg-transparent !p-0 !text-current opacity-70 max-sm:!absolute max-sm:!right-2 max-sm:!top-[26px] max-sm:!size-3.5 max-sm:!bg-surface max-sm:!ring-1 max-sm:!ring-line"
      />
    </Menu>
  );
}
