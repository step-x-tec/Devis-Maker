'use client';

import * as React from 'react';
import { Layers, Plus, Trash2, X } from 'lucide-react';
import { Button, Dialog, Input } from '@devispro/ui';
import { useAddPhase, useDeletePhase, useRenamePhase, type PhaseRow } from '@/lib/progress-queries';
import { useTenant } from '../tenant-context';
import { ConfirmDialog } from '../confirm-dialog';

const MAX_PHASES = 30;

/** Phases du chantier (Fondations, Élévation, Finitions…) : créer, renommer, supprimer. */
export function PhasesDialog({ open, projectId, phases, onClose }: { open: boolean; projectId: string; phases: PhaseRow[]; onClose: () => void }) {
  const { tenantId } = useTenant();
  const add = useAddPhase(tenantId, projectId);
  const rename = useRenamePhase(projectId);
  const del = useDeletePhase(projectId);
  const [draft, setDraft] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [deleting, setDeleting] = React.useState<PhaseRow | null>(null);
  const taken = (name: string, exceptId?: string) => phases.some((p) => p.id !== exceptId && p.name.trim().toLowerCase() === name.trim().toLowerCase());

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const name = draft.trim();
    if (!name) return;
    if (taken(name)) return setError('Une phase porte déjà ce nom.');
    setError(null);
    add.mutate({ id: crypto.randomUUID(), name: name.slice(0, 80), position: (phases.at(-1)?.position ?? 0) + 1 });
    setDraft('');
  }

  return (
    <Dialog open={open} onClose={onClose} icon={Layers} title="Phases du chantier">
      <div className="space-y-3">
        <p className="text-sm text-muted">Regroupez les lignes par grande étape du chantier. L’avancement de chaque phase est calculé selon la valeur de ses lignes.</p>
        {phases.length > 0 ? (
          <ul className="divide-y divide-line border border-line">
            {phases.map((p) => (
              <li key={p.id} className="flex items-center gap-1 pl-3">
                <input
                  key={p.name}
                  defaultValue={p.name}
                  maxLength={80}
                  aria-label="Nom de la phase"
                  onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                  onBlur={(e) => {
                    const v = e.currentTarget.value.trim();
                    if (!v || taken(v, p.id)) {
                      e.currentTarget.value = p.name;
                      if (v && taken(v, p.id)) setError('Une phase porte déjà ce nom.');
                    } else if (v !== p.name) {
                      setError(null);
                      rename.mutate({ id: p.id, name: v });
                    }
                  }}
                  className="min-h-11 min-w-0 flex-1 bg-transparent py-1 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-brand-500/30"
                />
                <button type="button" onClick={() => setDeleting(p)} aria-label={`Supprimer la phase ${p.name}`} className="grid size-11 shrink-0 place-items-center text-red-600 hover:bg-red-500/10">
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="border border-dashed border-line px-3 py-5 text-center text-sm text-muted">Aucune phase. Ajoutez-en une (ex. Fondations), puis rangez-y vos lignes depuis leurs détails.</p>
        )}
        <form onSubmit={submit} className="flex gap-2">
          <Input aria-label="Nouvelle phase" value={draft} onChange={(e) => (setDraft(e.target.value), setError(null))} placeholder="Nouvelle phase (ex. Élévation)" maxLength={80} disabled={phases.length >= MAX_PHASES} enterKeyHint="done" />
          <Button type="submit" disabled={!draft.trim() || phases.length >= MAX_PHASES}>
            <Plus className="size-4" aria-hidden /> Ajouter
          </Button>
        </form>
        {error ? (
          <p role="alert" className="text-sm text-red-700 dark:text-red-300">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end pt-1">
          <Button icon={X} variant="secondary" onClick={onClose}>
            Fermer
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title="Supprimer cette phase ?"
        confirmLabel="Supprimer la phase"
        onConfirm={() => {
          if (deleting) del.mutate(deleting.id);
          setDeleting(null);
        }}
      >
        <p>
          La phase <strong>{deleting?.name}</strong> sera supprimée.
        </p>
        <p className="text-muted">Ses lignes ne sont pas supprimées : elles repassent « sans phase », avec leur avancement intact.</p>
      </ConfirmDialog>
    </Dialog>
  );
}
