import * as React from 'react';
import { createPortal } from 'react-dom';

/**
 * Pose les outils d'un onglet (recherche, filtres, ajout) dans l'en-tête fixe de la fiche chantier :
 * ils restent visibles pendant qu'on fait défiler la liste. Rien tant que l'en-tête n'est pas monté.
 */
export function ToolbarSlot({ slot, children }: { slot: HTMLElement | null; children: React.ReactNode }) {
  return slot ? createPortal(children, slot) : null;
}
