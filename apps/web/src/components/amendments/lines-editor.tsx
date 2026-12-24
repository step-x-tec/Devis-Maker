'use client';

import * as React from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { Button } from '@devispro/ui';
import { amendmentLineAmount, formatMoney, friendlyError } from '@devispro/core';
import { useAddAmendmentItem, useDeleteAmendmentItem, useUpdateAmendmentItem, type AmendmentItemRow, type AmendmentLineValues } from '@/lib/amendment-queries';
import { ConfirmDialog } from '../confirm-dialog';
import { LineForm, type BaseItemChoice } from './line-form';

/** Lignes d'un avenant en BROUILLON : ajout, modification, suppression (les montants sont recalculés par la base). */
export function LinesEditor({
  tenantId,
  quoteId,
  amendmentId,
  items,
  baseItems,
  currency,
  canWrite,
}: {
  tenantId: string;
  quoteId: string;
  amendmentId: string;
  items: AmendmentItemRow[];
  baseItems: BaseItemChoice[];
  currency: string;
  canWrite: boolean;
}) {
  const add = useAddAmendmentItem(tenantId, quoteId);
  const update = useUpdateAmendmentItem(quoteId);
  const del = useDeleteAmendmentItem(quoteId);
  const [editing, setEditing] = React.useState<string | null>(null);
  const [removing, setRemoving] = React.useState<AmendmentItemRow | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  // Identifiant tiré une fois par saisie : un double clic ne crée pas deux lignes
  const newId = React.useRef(crypto.randomUUID());
  const position = items.reduce((m, i) => Math.max(m, i.position), 0) + 1;

  const baseLabel = new Map(baseItems.map((b) => [b.id, b.label]));

  return (
    <div className="space-y-2">
      {items.length === 0 ? <p className="text-sm text-muted">Aucune ligne : ajoutez les travaux en plus ou en moins.</p> : null}
      <ul className="space-y-2">
        {items.map((it) => {
          const amount = amendmentLineAmount({ qty: it.qty, unit_price: it.unit_price, sign: it.sign });
          if (editing === it.id) {
            return (
              <li key={it.id}>
                <LineForm
                  initial={{ label: it.label, unit: it.unit, qty: it.qty, unit_price: it.unit_price, sign: it.sign, base_item_id: it.base_item_id }}
                  baseItems={baseItems}
                  currency={currency}
                  saving={update.isPending}
                  error={error}
                  submitLabel="Enregistrer"
                  onCancel={() => setEditing(null)}
                  onSubmit={(v: AmendmentLineValues) => {
                    setError(null);
                    update.mutate({ id: it.id, ...v }, { onSuccess: () => setEditing(null), onError: (e) => setError(friendlyError(e)) });
                  }}
                />
              </li>
            );
          }
          return (
            <li key={it.id} className="flex items-start justify-between gap-3 rounded-xl border border-line p-3">
              <div className="min-w-0">
                <p className="break-words text-sm font-medium">
                  <span className={it.sign === -1 ? 'mr-1.5 text-red-700 dark:text-red-300' : 'mr-1.5 text-emerald-700 dark:text-emerald-300'}>{it.sign === -1 ? 'Moins-value' : 'Plus-value'}</span>
                  {it.label}
                </p>
                <p className="text-xs text-muted">
                  {it.qty.toLocaleString('fr-FR', { maximumFractionDigits: 3 })} {it.unit} × {formatMoney(it.unit_price, currency)}
                  {it.base_item_id && baseLabel.get(it.base_item_id) ? ` · sur « ${baseLabel.get(it.base_item_id)} »` : ''}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <p className="mr-1 text-sm font-semibold tabular-nums">{formatMoney(amount, currency)}</p>
                {canWrite ? (
                  <>
                    <Button type="button" variant="ghost" size="sm" className="!px-2" aria-label={`Modifier ${it.label}`} onClick={() => (setError(null), setEditing(it.id))}>
                      <Pencil className="size-4" aria-hidden />
                    </Button>
                    <Button type="button" variant="ghost" size="sm" className="!px-2" aria-label={`Supprimer ${it.label}`} onClick={() => (setError(null), setRemoving(it))}>
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  </>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>

      {canWrite && editing === null ? (
        <LineForm
          baseItems={baseItems}
          currency={currency}
          saving={add.isPending}
          error={error}
          submitLabel="Ajouter la ligne"
          onSubmit={(v) => {
            setError(null);
            add.mutate(
              { ...v, id: newId.current, amendment_id: amendmentId, position },
              {
                onSuccess: () => {
                  newId.current = crypto.randomUUID();
                },
                onError: (e) => setError(friendlyError(e)),
              },
            );
          }}
        />
      ) : null}

      <ConfirmDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && del.mutate(removing.id, { onSuccess: () => setRemoving(null), onError: (e) => setError(friendlyError(e)) })}
        loading={del.isPending}
        error={error}
        tone="danger"
        title="Supprimer cette ligne ?"
        confirmLabel="Supprimer la ligne"
        cancelLabel="Retour"
      >
        <p>
          La ligne <strong>{removing?.label}</strong> disparaît de cet avenant et le total est recalculé.
        </p>
      </ConfirmDialog>
    </div>
  );
}
