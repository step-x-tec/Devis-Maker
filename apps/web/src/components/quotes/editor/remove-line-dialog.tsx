'use client';

import { formatMoney } from '@devispro/core';
import { ConfirmDialog } from '../../confirm-dialog';
import type { Draft } from './types';
import { num } from './types';

/** Une ligne remplie ne se supprime qu'après confirmation ; une ligne vide fraîchement ajoutée part sans question. */
export const isBlankLine = (d: Draft): boolean => d.label.trim() === '' && num(d.qty) * num(d.unit_price) === 0;

export function RemoveLineDialog({
  line,
  currency,
  hasProject,
  onClose,
  onConfirm,
}: {
  line: Draft | null;
  currency: string;
  hasProject: boolean;
  onClose: () => void;
  onConfirm: (id: string) => void;
}) {
  const amount = line ? num(line.qty) * num(line.unit_price) : 0;
  return (
    <ConfirmDialog
      open={line !== null}
      onClose={onClose}
      title="Supprimer cette ligne ?"
      confirmLabel="Supprimer la ligne"
      onConfirm={() => {
        if (line) onConfirm(line.id);
        onClose();
      }}
    >
      <p>
        <strong>{line?.label.trim() || 'Ligne sans désignation'}</strong>
        {amount > 0 ? <> ({formatMoney(amount, currency)})</> : null} sera retirée du devis et les totaux seront recalculés.
      </p>
      {hasProject ? <p className="text-muted">Son avancement, ses étapes et ses quantités de chantier seront supprimés avec elle.</p> : null}
    </ConfirmDialog>
  );
}
