'use client';

import * as React from 'react';
import { Plus, UserPlus, X } from 'lucide-react';
import { Button, Input, Select, useToast } from '@devispro/ui';
import { clientSchema, friendlyError } from '@devispro/core';
import { useCreateClient, type ClientRow } from '@/lib/queries';
import { useTenant } from '../tenant-context';

/**
 * Choix du client d'un devis, avec la création sur place : « Nouveau client » ouvre deux champs (nom, téléphone) sous la liste,
 * le client est créé puis choisi aussitôt. On ne quitte jamais le devis pour ajouter un client ; le détail (adresse, e-mail)
 * se complète plus tard dans la page Clients.
 */
export function ClientPicker({
  id,
  name,
  value,
  onChange,
  clients,
  disabled,
  emptyLabel = '— Sans client —',
}: {
  id: string;
  name?: string;
  value: string;
  onChange: (clientId: string) => void;
  clients: readonly ClientRow[];
  disabled?: boolean;
  emptyLabel?: string;
}) {
  const { tenantId, canWrite } = useTenant();
  const toast = useToast();
  const create = useCreateClient(tenantId);
  const [adding, setAdding] = React.useState(false);
  const [newName, setNewName] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);

  function add() {
    const parsed = clientSchema.safeParse({ name: newName, phone });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Vérifiez le nom.');
    const clientId = crypto.randomUUID();
    create.mutate(
      { ...parsed.data, id: clientId },
      {
        onSuccess: () => {
          toast.success(`Client « ${parsed.data.name} » ajouté.`);
          onChange(clientId);
          setAdding(false);
          setNewName('');
          setPhone('');
          setError(null);
        },
        onError: (e) => setError(friendlyError(e)),
      },
    );
  }

  return (
    <div className="space-y-2">
      <Select id={id} name={name} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
        <option value="">{emptyLabel}</option>
        {clients.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </Select>
      {canWrite && !disabled ? (
        adding ? (
          <div className="space-y-2 rounded-lg border border-line bg-sunken/50 p-3">
            <Input aria-label="Nom du nouveau client" placeholder="Nom du client" value={newName} autoFocus maxLength={200} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), add())} />
            <Input aria-label="Téléphone du nouveau client (facultatif)" type="tel" inputMode="tel" placeholder="Téléphone (facultatif)" value={phone} onChange={(e) => setPhone(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), add())} />
            {error ? (
              <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                {error}
              </p>
            ) : null}
            <div className="flex justify-end gap-2">
              <Button icon={X} variant="secondary" size="sm" onClick={() => (setAdding(false), setError(null))}>
                Annuler
              </Button>
              <Button icon={UserPlus} size="sm" onClick={add} loading={create.isPending}>
                Ajouter ce client
              </Button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => setAdding(true)} className="inline-flex min-h-9 items-center gap-1 text-sm font-medium text-brand-700 hover:underline dark:text-brand-300">
            <Plus className="size-4" aria-hidden /> Nouveau client
          </button>
        )
      ) : null}
    </div>
  );
}
