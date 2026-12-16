'use client';

import { LayoutTemplate, Save, X } from 'lucide-react';
import * as React from 'react';
import { Button, Dialog, Field, Input } from '@devispro/ui';
import { templateSaveSchema } from '@devispro/core';

/** Nom + métier d'un modèle personnel (les lignes et leurs sous-détails sont copiés par le serveur). */
export function SaveTemplateDialog({
  open,
  defaultName,
  pending,
  onClose,
  onSubmit,
}: {
  open: boolean;
  defaultName: string;
  pending: boolean;
  onClose: () => void;
  onSubmit: (v: { name: string; trade: string | null }) => void;
}) {
  const [error, setError] = React.useState<string | null>(null);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const parsed = templateSaveSchema.safeParse({ name: f.get('name'), trade: f.get('trade') ?? '' });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Invalide');
    setError(null);
    onSubmit(parsed.data);
  }

  return (
    <Dialog open={open} onClose={onClose} icon={LayoutTemplate} title="Enregistrer comme modèle">
      <form key={String(open)} onSubmit={submit} noValidate className="space-y-3">
        <p className="text-xs text-muted">Lignes, sous-détails de prix et conditions sont conservés ; le client, les dates et le numéro ne le sont pas.</p>
        <Field label="Nom du modèle" htmlFor="tpl-name" error={error}>
          <Input id="tpl-name" name="name" defaultValue={defaultName} maxLength={120} autoFocus required />
        </Field>
        <Field label="Métier (facultatif)" htmlFor="tpl-trade">
          <Input id="tpl-trade" name="trade" maxLength={40} placeholder="Électricité, Gros œuvre…" />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button icon={X} variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button icon={Save} type="submit" loading={pending}>
            Enregistrer
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
