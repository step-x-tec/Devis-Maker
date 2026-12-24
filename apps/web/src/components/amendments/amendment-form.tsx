'use client';

import * as React from 'react';
import { FilePlus2 } from 'lucide-react';
import { Button, Dialog, Field, Input } from '@devispro/ui';
import { amendmentSchema, friendlyError, toIsoDate } from '@devispro/core';
import { useAddAmendment } from '@/lib/amendment-queries';

/** Création d'un avenant (titre, motif, date) : les lignes s'ajoutent ensuite dans la carte du brouillon. */
export function AmendmentFormDialog({
  open,
  onClose,
  tenantId,
  userId,
  quoteId,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  tenantId: string;
  userId: string;
  quoteId: string;
  onCreated: (id: string) => void;
}) {
  const add = useAddAmendment(tenantId, userId, quoteId);
  const [title, setTitle] = React.useState('');
  const [reason, setReason] = React.useState('');
  const [issuedOn, setIssuedOn] = React.useState(() => toIsoDate());
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  // Identifiant tiré une fois par ouverture : un double clic ne crée pas deux avenants
  const newId = React.useRef(crypto.randomUUID());

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = amendmentSchema.safeParse({ title, reason, issued_on: issuedOn });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0] ?? 'form')] ??= issue.message;
      return setErrors(next);
    }
    setErrors({});
    const id = newId.current;
    add.mutate(
      { id, ...parsed.data },
      {
        onSuccess: () => {
          newId.current = crypto.randomUUID();
          setTitle('');
          setReason('');
          onCreated(id);
          onClose();
        },
        onError: (err) => setErrors({ form: friendlyError(err) }),
      },
    );
  }

  return (
    <Dialog open={open} onClose={onClose} title="Nouvel avenant" icon={FilePlus2}>
      <form onSubmit={submit} className="space-y-3" noValidate>
        <p className="text-sm text-muted">Un avenant est un document à part : le devis d’origine ne change pas. Vous ajouterez ensuite les travaux en plus ou en moins.</p>
        <Field label="Titre" htmlFor="av-title" error={errors.title}>
          <Input id="av-title" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} placeholder="Terrasse couverte demandée par le client" autoFocus />
        </Field>
        <Field label="Date de l’avenant" htmlFor="av-date" error={errors.issued_on}>
          <Input id="av-date" type="date" value={issuedOn} onChange={(e) => setIssuedOn(e.target.value)} />
        </Field>
        <Field label="Motif (facultatif)" htmlFor="av-reason" error={errors.reason}>
          <textarea id="av-reason" value={reason} rows={2} maxLength={2000} onChange={(e) => setReason(e.target.value)} className="block w-full rounded-xl border border-line bg-surface px-3 py-2 text-base text-ink sm:text-sm" />
        </Field>
        {errors.form ? (
          <p role="alert" className="text-sm text-red-700 dark:text-red-300">
            {errors.form}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" icon={FilePlus2} loading={add.isPending}>
            Créer l’avenant
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
