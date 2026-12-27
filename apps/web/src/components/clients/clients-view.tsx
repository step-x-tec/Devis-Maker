'use client';

import * as React from 'react';
import { Mail, Pencil, Phone, Plus, Save, Trash2, UserPlus, Users, X } from 'lucide-react';
import { Button, Card, Dialog, EmptyState, Field, Input, PageHeader, Textarea, useToast } from '@devispro/ui';
import { clientSchema, friendlyError, makeMatcher } from '@devispro/core';
import { useTenant } from '../tenant-context';
import { ConfirmDialog } from '../confirm-dialog';
import { ListMore } from '../list-more';
import { SearchField } from '../search-field';
import { useProgressiveList } from '@/lib/use-progressive-list';
import { useCreateIntent } from '@/lib/use-create-intent';
import {
  useArchiveClient,
  useClients,
  useCreateClient,
  useUpdateClient,
  type ClientRow,
} from '@/lib/queries';

export function ClientsView({ initialData }: { initialData: ClientRow[] }) {
  const { tenantId, canWrite } = useTenant();
  const toast = useToast();
  const { data: clients = [] } = useClients(tenantId, initialData);
  const create = useCreateClient(tenantId);
  const update = useUpdateClient(tenantId);
  const archive = useArchiveClient(tenantId);

  const [search, setSearch] = React.useState('');
  const deferred = React.useDeferredValue(search);
  const [editing, setEditing] = React.useState<ClientRow | 'new' | null>(null);
  const [deleting, setDeleting] = React.useState<ClientRow | null>(null);
  useCreateIntent(() => setEditing('new'), canWrite);

  const filtered = React.useMemo(() => {
    const match = makeMatcher(deferred);
    return clients.filter((c) => match(c.name, c.email, c.phone));
  }, [clients, deferred]);
  const list = useProgressiveList(filtered, deferred, 36);

  return (
    <>
      <PageHeader
        icon={Users}
        title="Clients"
        description={`${clients.length} client${clients.length > 1 ? 's' : ''}`}
        actions={
          canWrite ? (
            <Button onClick={() => setEditing('new')}>
              <Plus className="size-4" aria-hidden /> Nouveau client
            </Button>
          ) : null
        }
      >
        {clients.length > 0 ? <SearchField value={search} onChange={setSearch} placeholder="Rechercher un client (nom, e-mail, téléphone)…" label="Rechercher un client" /> : null}
      </PageHeader>

      {clients.length === 0 ? (
        <EmptyState
          art="people"
          title="Aucun client"
          description="Ajoutez vos clients pour les retrouver à chaque nouveau devis."
          action={canWrite ? <Button icon={UserPlus} onClick={() => setEditing('new')}>Ajouter un client</Button> : undefined}
        />
      ) : filtered.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">Aucun résultat pour « {deferred} ».</p>
      ) : (
        <>
        {deferred.trim() ? <p className="mb-2 text-xs text-muted">{filtered.length.toLocaleString('fr-FR')} résultat{filtered.length > 1 ? 's' : ''}</p> : null}
        <Card className="p-0 sm:p-0">
          <ul className="divide-y divide-line">
            {list.shown.map((c) => (
              <li key={c.id} className="flex items-center gap-3 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{c.name}</p>
                  {c.email || c.phone ? (
                    <p className="flex min-w-0 flex-wrap items-center gap-x-3 text-xs text-muted">
                      {c.phone ? (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="size-3 shrink-0" aria-hidden /> {c.phone}
                        </span>
                      ) : null}
                      {c.email ? (
                        <span className="inline-flex min-w-0 items-center gap-1">
                          <Mail className="size-3 shrink-0" aria-hidden /> <span className="truncate">{c.email}</span>
                        </span>
                      ) : null}
                    </p>
                  ) : null}
                </div>
                {canWrite ? (
                  <div className="flex shrink-0">
                    <button type="button" aria-label={`Modifier ${c.name}`} onClick={() => setEditing(c)} className="grid size-10 place-items-center rounded-lg text-muted hover:bg-black/5 hover:text-ink sm:size-8 dark:hover:bg-white/5">
                      <Pencil className="size-4" />
                    </button>
                    <button type="button" aria-label={`Supprimer ${c.name}`} onClick={() => setDeleting(c)} className="grid size-10 place-items-center rounded-lg text-red-500 hover:bg-red-500/10 sm:size-8">
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </Card>
        <ListMore hasMore={list.hasMore} remaining={list.remaining} sentinelRef={list.sentinelRef} onMore={list.more} />
        </>
      )}

      <ClientDialog
        value={editing}
        onClose={() => setEditing(null)}
        onSubmit={(input, existing) => {
          setEditing(null); // fermeture immédiate : la liste se met à jour de façon optimiste
          const onError = (e: unknown) => toast.error(friendlyError(e));
          if (existing) {
            update.mutate({ ...input, id: existing.id }, { onError, onSuccess: () => toast.success('Client modifié') });
          } else {
            create.mutate({ ...input, id: crypto.randomUUID() }, { onError, onSuccess: () => toast.success('Client ajouté') });
          }
        }}
      />

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Supprimer ce client ?"
        confirmLabel="Supprimer le client"
        onConfirm={() => {
          if (!deleting) return;
          archive.mutate(deleting.id, {
            onError: (e) => toast.error(friendlyError(e)),
            onSuccess: () => toast.success('Client supprimé'),
          });
          setDeleting(null);
        }}
      >
        <p>
          <strong>{deleting?.name}</strong> ne sera plus proposé dans vos listes.
        </p>
        <p className="text-muted">Ses devis existants sont conservés.</p>
      </ConfirmDialog>
    </>
  );
}

function ClientDialog({
  value,
  onClose,
  onSubmit,
}: {
  value: ClientRow | 'new' | null;
  onClose: () => void;
  onSubmit: (input: ReturnType<typeof clientSchema.parse>, existing: ClientRow | null) => void;
}) {
  const existing = value && value !== 'new' ? value : null;
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  return (
    <Dialog open={value !== null} onClose={onClose} title={existing ? 'Modifier le client' : 'Nouveau client'} icon={existing ? Pencil : UserPlus}>
      <form
        key={existing?.id ?? 'new'}
        noValidate
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const parsed = clientSchema.safeParse(Object.fromEntries(f));
          if (!parsed.success) {
            const fe: Record<string, string> = {};
            for (const i of parsed.error.issues) fe[String(i.path[0])] ??= i.message;
            setErrors(fe);
            return;
          }
          setErrors({});
          onSubmit(parsed.data, existing);
        }}
      >
        <Field label="Nom" htmlFor="c-name" error={errors.name}>
          <Input id="c-name" name="name" defaultValue={existing?.name ?? ''} autoFocus required />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="E-mail" htmlFor="c-email" error={errors.email}>
            <Input id="c-email" name="email" type="email" inputMode="email" defaultValue={existing?.email ?? ''} />
          </Field>
          <Field label="Téléphone" htmlFor="c-phone" error={errors.phone}>
            <Input id="c-phone" name="phone" type="tel" inputMode="tel" defaultValue={existing?.phone ?? ''} />
          </Field>
        </div>
        <Field label="Adresse" htmlFor="c-address" error={errors.address}>
          <Input id="c-address" name="address" defaultValue={existing?.address ?? ''} />
        </Field>
        <Field label="N° d'identification fiscale (optionnel)" htmlFor="c-tax" error={errors.tax_id}>
          <Input id="c-tax" name="tax_id" defaultValue={existing?.tax_id ?? ''} />
        </Field>
        <Field label="Notes" htmlFor="c-notes" error={errors.notes}>
          <Textarea id="c-notes" name="notes" rows={3} defaultValue={existing?.notes ?? ''} />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button icon={X} variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" icon={existing ? Save : UserPlus}>{existing ? 'Enregistrer' : 'Ajouter'}</Button>
        </div>
      </form>
    </Dialog>
  );
}
