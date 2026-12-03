'use client';

import * as React from 'react';
import { HardHat, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button, Card, Dialog, EmptyState, Field, Input, Select, useToast } from '@devispro/ui';
import { formatMoney, friendlyError, laborRateSchema } from '@devispro/core';
import { useTenant } from '../tenant-context';
import {
  useCreateLaborRate,
  useDeleteLaborRate,
  useLaborRates,
  useUpdateLaborRate,
  type LaborRateRow,
} from '@/lib/queries';

const COMMON_TRADES = ['Chef de chantier', 'Maçon', 'Manœuvre', 'Ferrailleur', 'Électricien', 'Plombier', 'Carreleur', 'Peintre', 'Menuisier', 'Soudeur'];
const UNIT_LABEL = { j: 'jour', h: 'heure' } as const;

/** Taux de main d'œuvre de l'entreprise : copiés dans les sous-détails de prix (un taux modifié ne change pas les devis déjà établis). */
export function LaborRatesPanel({ initialRates }: { initialRates: LaborRateRow[] }) {
  const { tenantId, currency, canWrite } = useTenant();
  const toast = useToast();
  const { data: rates = [] } = useLaborRates(tenantId, initialRates);
  const create = useCreateLaborRate(tenantId);
  const update = useUpdateLaborRate(tenantId);
  const remove = useDeleteLaborRate(tenantId);

  const [editing, setEditing] = React.useState<LaborRateRow | 'new' | null>(null);
  const [preset, setPreset] = React.useState('');
  const [deleting, setDeleting] = React.useState<LaborRateRow | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const editingRate = editing && editing !== 'new' ? editing : null;

  function open(trade = '') {
    setPreset(trade);
    setEditing('new');
  }

  function close() {
    setEditing(null);
    setErrors({});
  }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const parsed = laborRateSchema.safeParse({
      trade: f.get('trade'),
      unit: f.get('unit'),
      rate: String(f.get('rate') ?? '0').replace(',', '.'),
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      setErrors(next);
      return;
    }
    setErrors({});
    const done = { onError: (err: unknown) => toast.error(friendlyError(err)) };
    if (editingRate) update.mutate({ id: editingRate.id, ...parsed.data }, done);
    else create.mutate({ id: crypto.randomUUID(), ...parsed.data }, done);
    setEditing(null);
  }

  return (
    <>
      <Card className="mb-4 space-y-3">
        <p className="text-sm text-muted">
          Enregistrez le coût de vos ouvriers par métier. Dans le <strong className="text-ink">détail du prix</strong> d'une ligne de devis, un clic ajoute la main d'œuvre au bon taux ; le taux est copié, donc le modifier ici ne change pas les devis déjà faits.
        </p>
        {canWrite ? (
          <Button onClick={() => open()}>
            <Plus className="size-4" aria-hidden /> Nouveau taux
          </Button>
        ) : null}
      </Card>

      {rates.length === 0 ? (
        <EmptyState
          icon={<HardHat className="size-8" />}
          title="Aucun taux enregistré"
          description="Commencez par vos métiers les plus courants, puis renseignez le coût d'une journée ou d'une heure."
          action={
            canWrite ? (
              <div className="flex flex-wrap justify-center gap-2">
                {COMMON_TRADES.slice(0, 5).map((t) => (
                  <Button key={t} variant="secondary" onClick={() => open(t)}>
                    {t}
                  </Button>
                ))}
              </div>
            ) : undefined
          }
        />
      ) : (
        <ul className="space-y-2.5">
          {rates.map((r) => (
            <li key={r.id}>
              <Card className="flex items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="truncate font-medium">{r.trade}</p>
                  <p className="text-xs text-muted">
                    {formatMoney(Number(r.rate), currency)} / {UNIT_LABEL[r.unit]}
                  </p>
                </div>
                {canWrite ? (
                  <div className="flex shrink-0 gap-1">
                    <button type="button" onClick={() => setEditing(r)} aria-label={`Modifier ${r.trade}`} className="grid size-10 place-items-center rounded-lg text-muted hover:bg-black/5 hover:text-ink dark:hover:bg-white/5">
                      <Pencil className="size-4" />
                    </button>
                    <button type="button" onClick={() => setDeleting(r)} aria-label={`Supprimer ${r.trade}`} className="grid size-10 place-items-center rounded-lg text-red-500 hover:bg-red-500/10">
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                ) : null}
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={editing !== null} onClose={close} title={editingRate ? 'Modifier le taux' : 'Nouveau taux de main d\'œuvre'}>
        <form key={editingRate?.id ?? `new-${preset}`} onSubmit={submit} noValidate className="space-y-3">
          <Field label="Métier" htmlFor="l-trade" error={errors.trade}>
            <Input id="l-trade" name="trade" list="l-trades" defaultValue={editingRate?.trade ?? preset} maxLength={80} autoFocus required placeholder="Maçon, Électricien…" />
            <datalist id="l-trades">
              {COMMON_TRADES.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Par" htmlFor="l-unit" error={errors.unit}>
              <Select id="l-unit" name="unit" defaultValue={editingRate?.unit ?? 'j'}>
                <option value="j">Jour</option>
                <option value="h">Heure</option>
              </Select>
            </Field>
            <Field label={`Taux (${currency})`} htmlFor="l-rate" error={errors.rate}>
              <Input id="l-rate" name="rate" inputMode="decimal" defaultValue={editingRate ? String(editingRate.rate) : ''} placeholder="0" />
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={close}>
              Annuler
            </Button>
            <Button type="submit" loading={create.isPending || update.isPending}>
              Enregistrer
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog open={deleting !== null} onClose={() => setDeleting(null)} title="Supprimer le taux ?">
        <p className="mb-4 text-sm text-muted">« {deleting?.trade} » sera retiré. Les devis déjà créés ne sont pas modifiés.</p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeleting(null)}>
            Annuler
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              if (deleting) remove.mutate(deleting.id, { onError: (err) => toast.error(friendlyError(err)) });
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
