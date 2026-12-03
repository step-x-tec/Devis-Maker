'use client';

import * as React from 'react';
import { Pencil, Receipt, Trash2 } from 'lucide-react';
import { Badge, Button, Card, Dialog, EmptyState, useToast } from '@devispro/ui';
import { COMPONENT_KIND_LABELS, formatDate, formatMoney, friendlyError, type ExpenseInput } from '@devispro/core';
import { useTenant } from '../tenant-context';
import { ExpenseForm } from './expense-form';
import { useCreateExpense, useDeleteExpense, useExpenses, useUpdateExpense, type ExpenseRow } from '@/lib/project-queries';
import { useLaborRates, type LaborRateRow } from '@/lib/queries';

const KIND_TONE = { material: 'info', labor: 'brand', equipment: 'warning', other: 'neutral' } as const;

/** Dépenses réelles du chantier (hors taxes) : saisie rapide en haut, historique en dessous. */
export function ExpensesPanel({ projectId, initialExpenses, initialRates }: { projectId: string; initialExpenses: ExpenseRow[]; initialRates: LaborRateRow[] }) {
  const { tenantId, userId, currency, canWrite } = useTenant();
  const toast = useToast();
  const { data: expenses = [] } = useExpenses(projectId, initialExpenses);
  const { data: rates = [] } = useLaborRates(tenantId, initialRates);
  const create = useCreateExpense(tenantId, projectId, userId);
  const update = useUpdateExpense(projectId);
  const remove = useDeleteExpense(projectId);
  const [editing, setEditing] = React.useState<ExpenseRow | null>(null);
  const [deleting, setDeleting] = React.useState<ExpenseRow | null>(null);

  const total = React.useMemo(() => expenses.reduce((s, e) => s + Math.round(Number(e.amount) * 100), 0) / 100, [expenses]);
  const onError = (err: unknown) => toast.error(friendlyError(err));

  return (
    <div className="space-y-4">
      {canWrite ? (
        <Card>
          <h2 className="mb-3 text-sm font-semibold">Ajouter une dépense</h2>
          <ExpenseForm
            rates={rates}
            currency={currency}
            submitLabel="Ajouter"
            onSubmit={(v: ExpenseInput) => create.mutate({ id: crypto.randomUUID(), ...v }, { onError })}
          />
        </Card>
      ) : null}

      {expenses.length === 0 ? (
        <EmptyState
          icon={<Receipt className="size-8" />}
          title="Aucune dépense saisie"
          description="Notez ce que vous achetez et payez sur ce chantier (matériaux, ouvriers, location…) pour connaître votre marge réelle à tout moment."
        />
      ) : (
        <>
          <div className="flex items-baseline justify-between px-1">
            <p className="text-sm text-muted">
              {expenses.length} dépense{expenses.length > 1 ? 's' : ''}
            </p>
            <p className="text-sm">
              Total : <strong className="tabular-nums">{formatMoney(total, currency)}</strong>
            </p>
          </div>
          <ul className="space-y-2">
            {expenses.map((e) => (
              <li key={e.id}>
                <Card className="flex items-center justify-between gap-3 p-3.5 sm:p-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={KIND_TONE[e.kind]}>{COMPONENT_KIND_LABELS[e.kind]}</Badge>
                      <span className="text-xs text-muted">{formatDate(e.incurred_on)}</span>
                    </div>
                    <p className="mt-1 truncate font-medium">{e.label}</p>
                    {e.supplier || e.qty !== null ? (
                      <p className="truncate text-xs text-muted">
                        {e.qty !== null ? `${Number(e.qty).toLocaleString('fr-FR')} ${e.unit ?? ''}`.trim() : null}
                        {e.qty !== null && e.supplier ? ' · ' : null}
                        {e.supplier}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <p className="mr-1 text-right font-semibold tabular-nums">{formatMoney(Number(e.amount), currency)}</p>
                    {canWrite ? (
                      <>
                        <button type="button" onClick={() => setEditing(e)} aria-label={`Modifier ${e.label}`} className="grid size-10 place-items-center rounded-lg text-muted hover:bg-black/5 hover:text-ink dark:hover:bg-white/5">
                          <Pencil className="size-4" />
                        </button>
                        <button type="button" onClick={() => setDeleting(e)} aria-label={`Supprimer ${e.label}`} className="grid size-10 place-items-center rounded-lg text-red-500 hover:bg-red-500/10">
                          <Trash2 className="size-4" />
                        </button>
                      </>
                    ) : null}
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}

      <Dialog open={editing !== null} onClose={() => setEditing(null)} title="Modifier la dépense">
        {editing ? (
          <ExpenseForm
            key={editing.id}
            initial={editing}
            rates={rates}
            currency={currency}
            submitLabel="Enregistrer"
            onCancel={() => setEditing(null)}
            onSubmit={(v) => {
              update.mutate({ id: editing.id, ...v }, { onError });
              setEditing(null);
            }}
          />
        ) : null}
      </Dialog>

      <Dialog open={deleting !== null} onClose={() => setDeleting(null)} title="Supprimer la dépense ?">
        <p className="mb-4 text-sm text-muted">
          « {deleting?.label} » ({deleting ? formatMoney(Number(deleting.amount), currency) : ''}) sera retirée du chantier et de votre marge.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeleting(null)}>
            Annuler
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              if (deleting) remove.mutate(deleting.id, { onError });
              setDeleting(null);
            }}
          >
            Supprimer
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
