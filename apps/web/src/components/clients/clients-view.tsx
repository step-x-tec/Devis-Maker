'use client';

import * as React from 'react';
import { Mail, Pencil, Phone, Plus, Search, Trash2, Users } from 'lucide-react';
import { Button, Card, Dialog, EmptyState, Field, Input, PageHeader, Textarea, useToast } from '@devispro/ui';
import { clientSchema, friendlyError } from '@devispro/core';
import { useTenant } from '../tenant-context';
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

  const filtered = React.useMemo(() => {
    const q = deferred.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter((c) => [c.name, c.email, c.phone].some((v) => v?.toLowerCase().includes(q)));
  }, [clients, deferred]);

  return (
    <>
      <PageHeader
        title="Clients"
        description={`${clients.length} client${clients.length > 1 ? 's' : ''}`}
        actions={
          canWrite ? (
            <Button onClick={() => setEditing('new')}>
              <Plus className="size-4" aria-hidden /> Nouveau client
            </Button>
          ) : null
        }
      />

      {clients.length > 0 ? (
        <div className="relative mb-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <Input
            type="search"
            placeholder="Rechercher un client…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
            aria-label="Rechercher un client"
          />
        </div>
      ) : null}

      {clients.length === 0 ? (
        <EmptyState
          icon={<Users className="size-8" />}
          title="Aucun client"
          description="Ajoutez vos clients pour les retrouver à chaque nouveau devis."
          action={canWrite ? <Button onClick={() => setEditing('new')}>Ajouter un client</Button> : undefined}
        />
      ) : filtered.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">Aucun résultat pour « {deferred} ».</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {filtered.map((c) => (
            <li key={c.id}>
              <Card className="flex h-full items-start justify-between gap-3 p-4">
                <div className="min-w-0 space-y-1">
                  <p className="truncate font-medium">{c.name}</p>
                  {c.email ? (
                    <p className="flex items-center gap-1.5 truncate text-xs text-muted">
                      <Mail className="size-3.5 shrink-0" aria-hidden /> {c.email}
                    </p>
                  ) : null}
                  {c.phone ? (
                    <p className="flex items-center gap-1.5 text-xs text-muted">
                      <Phone className="size-3.5 shrink-0" aria-hidden /> {c.phone}
                    </p>
                  ) : null}
                </div>
                {canWrite ? (
                  <div className="flex shrink-0 gap-1">
                    <Button variant="ghost" size="sm" aria-label={`Modifier ${c.name}`} onClick={() => setEditing(c)}>
                      <Pencil className="size-4" />
                    </Button>
                    <Button variant="ghost" size="sm" aria-label={`Supprimer ${c.name}`} onClick={() => setDeleting(c)}>
                      <Trash2 className="size-4 text-red-500" />
                    </Button>
                  </div>
                ) : null}
              </Card>
            </li>
          ))}
        </ul>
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

      <Dialog open={!!deleting} onClose={() => setDeleting(null)} title="Supprimer ce client ?">
        <p className="mb-5 text-sm text-muted">
          « {deleting?.name} » ne sera plus proposé dans vos listes. Ses devis existants sont conservés.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeleting(null)}>
            Annuler
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              if (!deleting) return;
              archive.mutate(deleting.id, {
                onError: (e) => toast.error(friendlyError(e)),
                onSuccess: () => toast.success('Client supprimé'),
              });
              setDeleting(null);
            }}
          >
            Supprimer
          </Button>
        </div>
      </Dialog>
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
    <Dialog open={value !== null} onClose={onClose} title={existing ? 'Modifier le client' : 'Nouveau client'}>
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
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit">{existing ? 'Enregistrer' : 'Ajouter'}</Button>
        </div>
      </form>
    </Dialog>
  );
}
