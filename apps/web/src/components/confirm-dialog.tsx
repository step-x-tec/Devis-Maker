'use client';

import { matchesTyped } from '@devispro/core';
import { ConfirmDialog as UiConfirmDialog, type ConfirmDialogProps } from '@devispro/ui';

/** Boîte de confirmation de l'application : la saisie est comparée sans tenir compte des accents ni de la casse. */
export function ConfirmDialog(props: Omit<ConfirmDialogProps, 'matches'>) {
  return <UiConfirmDialog matches={matchesTyped} {...props} />;
}
