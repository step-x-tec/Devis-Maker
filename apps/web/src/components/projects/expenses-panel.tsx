'use client';

import * as React from 'react';
import { Pencil, Plus, Trash2, Wallet } from 'lucide-react';
import { Badge, Button, Card, Dialog, EmptyState } from '@devispro/ui';
import { COMPONENT_KIND_LABELS, formatDate, formatMoney, makeMatcher, type ExpenseInput } from '@devispro/core';
import { useTenant } from '../tenant-context';
import { ConfirmDialog } from '../confirm-dialog';
import { ExpenseForm } from './expense-form';
import { SearchField } from '../search-field';
import { ToolbarSlot } from './toolbar-slot';
import { useCreateExpense, useDeleteExpense, useExpenses, useUpdateExpense, type ExpenseRow } from '@/lib/project-queries';
import { useLaborRates, type LaborRateRow } from '@/lib/queries';
import { KIND_ICON } from '@/lib/icons';

const KIND_TONE = { material: 'info', labor: 'brand', equipment: 'warning', other: 'neutral' } as const;

/** Dépenses réelles du chantier (hors taxes) : saisie rapide en haut, historique en dessous. */
export function ExpensesPanel({ toolbar, projectId, initialExpenses, initialRates }: { toolbar: HTMLElement | null; projectId: string; initialExpenses: ExpenseRow[]; initialRates: LaborRateRow[] }) {
  const { tenantId, userId, currency, canWrite } = useTenant();
  const { data: expenses = [] } = useExpenses(projectId, initialExpenses);
  const { data: rates = [] } = useLaborRates(tenantId, initialRates);
  const create = useCreateExpense(tenantId, projectId, userId);
  const update = useUpdateExpense(projectId);
  const remove = useDeleteExpense(projectId);
  const [editing, setEditing] = React.useState<ExpenseRow | null>(null);
  const [deleting, setDeleting] = React.useState<ExpenseRow | null>(null);
  const [adding, setAdding] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const deferred = React.useDeferredValue(search);
  const shown = React.useMemo(() => {
    const match = makeMatcher(deferred);
    return expenses.filter((e) => match(e.label, e.supplier, COMPONENT_KIND_LABELS[e.kind], e.incurred_on));
  }, [expenses, deferred]);

  const total = React.useMemo(() => expenses.reduce((s, e) => s + Math.round(Number(e.amount) * 100), 0) / 100, [expenses]);

  return (
    <div className="space-y-3">
      <ToolbarSlot slot={toolbar}>
        {expenses.length > 0 ? <SearchField className="min-w-0 flex-1" value={search} onChange={setSearch} placeholder="Chercher une dépense (libellé, fournisseur…)" label="Chercher une dépense" /> : <div className="flex-1" />}
        {canWrite ? (
          <Button className="!h-10 shrink-0" onClick={() => setAdding(true)}>
            <Plus className="size-4" aria-hidden /> Ajouter <span className="hidden sm:inline">une dépense</span>
          </Button>
        ) : null}
      </ToolbarSlot>

      {expenses.length === 0 ? (
        <EmptyState
          art="invoices"
          title="Aucune dépense saisie"
          description="Notez ce que vous achetez et payez sur ce chantier (matériaux, ouvriers, location…) pour connaître votre marge réelle à tout moment."
        />
      ) : (
        <>
          <div className="flex items-baseline justify-between px-1">
            <p className="text-sm text-muted">
              {deferred.trim() ? `${shown.length} sur ${expenses.length}` : expenses.length} dépense{shown.length > 1 ? 's' : ''}
            </p>
            <p className="text-sm">
              Total : <strong className="tabular-nums">{formatMoney(total, currency)}</strong>
            </p>
          </div>
          {shown.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">Aucune dépense ne correspond.</p>
          ) : (
            <Card className="p-0 sm:p-0">
              <ul className="divide-y divide-line">
                {shown.map((e) => (
                  <li key={e.id} className="flex items-center gap-2 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{e.label}</p>
                      <p className="flex min-w-0 flex-wrap items-center gap-x-2 text-xs text-muted">
                        <Badge tone={KIND_TONE[e.kind]} icon={KIND_ICON[e.kind]}>{COMPONENT_KIND_LABELS[e.kind]}</Badge>
                        <span>{formatDate(e.incurred_on)}</span>
                        {e.qty !== null ? <span>{`${Number(e.qty).toLocaleString('fr-FR')} ${e.unit ?? ''}`.trim()}</span> : null}
                        {e.supplier ? <span className="truncate">{e.supplier}</span> : null}
                      </p>
                    </div>
                    <p className="shrink-0 text-right text-sm font-semibold tabular-nums">{formatMoney(Number(e.amount), currency)}</p>
                    {canWrite ? (
                      <div className="flex shrink-0">
                        <button type="button" onClick={() => setEditing(e)} aria-label={`Modifier ${e.label}`} className="grid size-10 place-items-center rounded-lg text-muted hover:bg-black/5 hover:text-ink sm:size-8 dark:hover:bg-white/5">
                          <Pencil className="size-4" />
                        </button>
                        <button type="button" onClick={() => setDeleting(e)} aria-label={`Supprimer ${e.label}`} className="grid size-10 place-items-center rounded-lg text-red-500 hover:bg-red-500/10 sm:size-8">
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}

      <Dialog open={adding} onClose={() => setAdding(false)} icon={Wallet} title="Ajouter une dépense">
        {adding ? (
          <ExpenseForm
            rates={rates}
            currency={currency}
            submitLabel="Ajouter"
            onCancel={() => setAdding(false)}
            onSubmit={(v: ExpenseInput) => {
              create.mutate({ id: crypto.randomUUID(), ...v });
              setAdding(false);
            }}
          />
        ) : null}
      </Dialog>

      <Dialog open={editing !== null} onClose={() => setEditing(null)} icon={Pencil} title="Modifier la dépense">
        {editing ? (
          <ExpenseForm
            key={editing.id}
            initial={editing}
            rates={rates}
            currency={currency}
            submitLabel="Enregistrer"
            onCancel={() => setEditing(null)}
            onSubmit={(v) => {
              update.mutate({ id: editing.id, ...v });
              setEditing(null);
            }}
          />
        ) : null}
      </Dialog>

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title="Supprimer la dépense ?"
        confirmLabel="Supprimer la dépense"
        onConfirm={() => {
          if (deleting) remove.mutate(deleting.id);
          setDeleting(null);
        }}
      >
        <p>
          <strong>{deleting?.label}</strong> ({deleting ? formatMoney(Number(deleting.amount), currency) : ''}) sera retirée du chantier.
        </p>
        <p className="text-muted">Le coût réel et la marge du chantier seront recalculés.</p>
      </ConfirmDialog>
    </div>
  );
}
