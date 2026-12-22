'use client';

import * as React from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import { Button, useToast } from '@devispro/ui';
import { PROJECT_IMAGE_TYPES } from '@devispro/core';
import { useTenant } from '../tenant-context';
import { ConfirmDialog } from '../confirm-dialog';
import { prepareProjectImage } from '@/lib/project-image';
import { useProjectImage, useRemoveProjectImage, useSetProjectImage } from '@/lib/project-image-queries';

/** Photo unique du chantier : affichée sous l'en-tête, posée / remplacée / retirée par ceux qui peuvent écrire. */
export function ProjectPhoto({ projectId, projectName }: { projectId: string; projectName: string }) {
  const { tenantId, userId, canWrite } = useTenant();
  const toast = useToast();
  const { data: image, isPending } = useProjectImage(projectId);
  const setImage = useSetProjectImage(tenantId, projectId, userId);
  const removeImage = useRemoveProjectImage(projectId);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [busy, setBusy] = React.useState(false);
  const [removing, setRemoving] = React.useState(false);

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // permet de rechoisir le même fichier
    if (!file) return;
    setBusy(true);
    try {
      const url = await prepareProjectImage(file);
      await setImage.mutateAsync(url);
      toast.success('Photo du chantier enregistrée.');
    } catch (err) {
      // La pose échouée est déjà signalée par la mutation ; on ne montre ici que les refus de lecture / de format
      if (!setImage.isError) toast.error(err instanceof Error ? err.message : "Cette photo n'a pas pu être traitée.");
    } finally {
      setBusy(false);
    }
  }

  if (isPending) return null; // pas de saut de page : le bloc apparaît seulement quand on sait
  if (!image && !canWrite) return null;

  const picker = (
    <input ref={inputRef} type="file" accept={PROJECT_IMAGE_TYPES.join(',')} onChange={onPick} className="sr-only" tabIndex={-1} aria-label="Choisir une photo du chantier" />
  );

  if (!image) {
    return (
      <div className="mb-4">
        {picker}
        <Button icon={ImagePlus} variant="secondary" size="sm" loading={busy} onClick={() => inputRef.current?.click()}>
          Ajouter une photo du chantier
        </Button>
      </div>
    );
  }

  return (
    <figure className="mb-4 overflow-hidden rounded-xl border border-black/10 dark:border-white/10">
      {/* data-URL propre produite par le canvas : pas de next/image (rien à optimiser, rien à autoriser dans la CSP) */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={image} alt={`Photo du chantier ${projectName}`} className="max-h-72 w-full bg-black/5 object-cover dark:bg-white/5" />
      {canWrite ? (
        <figcaption className="flex flex-wrap items-center gap-2 border-t border-black/10 p-2 dark:border-white/10">
          {picker}
          <Button icon={ImagePlus} variant="secondary" size="sm" loading={busy} onClick={() => inputRef.current?.click()}>
            Changer la photo
          </Button>
          <Button icon={Trash2} variant="ghost" size="sm" disabled={busy} onClick={() => setRemoving(true)}>
            Retirer la photo
          </Button>
        </figcaption>
      ) : null}
      <ConfirmDialog
        open={removing}
        onClose={() => setRemoving(false)}
        title="Retirer la photo du chantier ?"
        confirmLabel="Retirer la photo"
        onConfirm={() => {
          removeImage.mutate();
          setRemoving(false);
        }}
      >
        <p>La photo de <strong>{projectName}</strong> sera supprimée. Vous pourrez en ajouter une autre.</p>
      </ConfirmDialog>
    </figure>
  );
}
