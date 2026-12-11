'use client';

import { ConfirmDialog } from '../../confirm-dialog';
import type { SectionDraft } from './types';

/** Supprimer un lot ne supprime pas ses lignes : elles redeviennent « sans lot ». */
export function RemoveSectionDialog({ section, lineCount, onClose, onConfirm }: { section: SectionDraft | null; lineCount: number; onClose: () => void; onConfirm: (id: string) => void }) {
  return (
    <ConfirmDialog
      open={section !== null}
      onClose={onClose}
      title="Supprimer ce lot ?"
      confirmLabel="Supprimer le lot"
      tone="warning"
      onConfirm={() => {
        if (section) onConfirm(section.id);
        onClose();
      }}
    >
      <p>
        Le lot <strong>{section?.title.trim() || 'sans titre'}</strong> sera supprimé.
      </p>
      <p className="text-muted">
        {lineCount > 0 ? `Ses ${lineCount} ligne${lineCount > 1 ? 's' : ''} ${lineCount > 1 ? 'sont conservées' : 'est conservée'} et redeviennent « sans lot » : aucun montant ne change.` : 'Il ne contient aucune ligne.'}
      </p>
    </ConfirmDialog>
  );
}
