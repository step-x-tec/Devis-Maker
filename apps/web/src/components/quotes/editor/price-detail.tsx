'use client';

import * as React from 'react';
import { Calculator, Check, Eraser, HardHat, Plus, Trash2, X } from 'lucide-react';
import { Button, Dialog, Input, Select, useToast } from '@devispro/ui';
import {
  COMPONENT_KINDS,
  COMPONENT_KIND_LABELS,
  MAX_COMPONENTS,
  breakdownSchema,
  computeBreakdown,
  formatMoney,
  laborComponent,
  type Breakdown,
  type ComponentKind,
} from '@devispro/core';
import type { LaborRateRow } from '@/lib/queries';
import { num, type Draft } from './types';

interface CompDraft {
  id: string;
  kind: ComponentKind;
  label: string;
  unit: string;
  qty: string;
  cost: string;
}

const DEFAULT_PCT = '10';
const fromBreakdown = (b: Breakdown | null): CompDraft[] =>
  (b?.components ?? []).map((c) => ({ id: crypto.randomUUID(), kind: c.kind, label: c.label, unit: c.unit, qty: String(c.qty), cost: String(c.cost) }));

/**
 * Détail du prix d'UNE ligne : déboursé (matériaux, main d'œuvre, matériel, divers) → frais généraux → marge → prix unitaire.
 * Les quantités s'entendent « pour 1 unité de la ligne ». Appliquer écrit le prix unitaire calculé ; la base ne lit que ce prix.
 */
export function PriceDetail({
  line,
  currency,
  rates,
  editable,
  onApply,
  onClose,
}: {
  line: Draft;
  currency: string;
  rates: readonly LaborRateRow[];
  editable: boolean;
  onApply: (breakdown: Breakdown | null, unitPrice: number) => void;
  onClose: () => void;
}) {
  const toast = useToast();
  const [comps, setComps] = React.useState<CompDraft[]>(() => fromBreakdown(line.breakdown));
  const [fg, setFg] = React.useState(line.breakdown ? String(line.breakdown.fg_pct) : DEFAULT_PCT);
  const [margin, setMargin] = React.useState(line.breakdown ? String(line.breakdown.margin_pct) : DEFAULT_PCT);

  const toBreakdown = React.useCallback(
    (): Breakdown => ({
      v: 1,
      fg_pct: Math.min(100, num(fg)),
      margin_pct: Math.min(100, num(margin)),
      components: comps.map((c) => ({ kind: c.kind, label: c.label.trim() || COMPONENT_KIND_LABELS[c.kind], unit: c.unit.trim() || 'u', qty: num(c.qty), cost: num(c.cost) })),
    }),
    [comps, fg, margin],
  );
  const result = React.useMemo(() => computeBreakdown(toBreakdown()), [toBreakdown]);

  const patch = (id: string, p: Partial<CompDraft>) => setComps((l) => l.map((c) => (c.id === id ? { ...c, ...p } : c)));
  const full = comps.length >= MAX_COMPONENTS;
  const add = (c: Omit<CompDraft, 'id'>) => setComps((l) => (l.length >= MAX_COMPONENTS ? l : [...l, { ...c, id: crypto.randomUUID() }]));

  function apply() {
    const b = toBreakdown();
    if (b.components.length === 0) return toast.error('Ajoutez au moins un élément, ou retirez le détail.');
    const parsed = breakdownSchema.safeParse(b);
    if (!parsed.success) return toast.error(parsed.error.issues[0]?.message ?? 'Détail invalide');
    onApply(parsed.data, result.unitPrice);
    onClose();
  }

  const money = (n: number) => formatMoney(n, currency);

  return (
    <Dialog open onClose={onClose} icon={Calculator} title={`Détail du prix — ${line.label.trim() || 'ligne'}`}>
      <p className="mb-3 text-xs text-muted">
        Pour <strong className="text-ink">1 {line.unit || 'u'}</strong> de cette ligne : listez ce qu'il faut, puis ajoutez vos frais généraux et votre marge.
      </p>

      {comps.length === 0 ? <p className="mb-3 rounded-xl bg-black/5 p-3 text-sm text-muted dark:bg-white/5">Aucun élément pour l'instant.</p> : null}
      <ul className="mb-3 space-y-2">
        {comps.map((c) => (
          <li key={c.id} className="grid grid-cols-[1fr_4rem_4rem_6rem_auto] items-center gap-1.5 rounded-xl border border-line p-2">
            <span className="col-span-5 text-xs font-medium text-muted">{COMPONENT_KIND_LABELS[c.kind]}</span>
            <Input aria-label="Désignation" value={c.label} disabled={!editable} onChange={(e) => patch(c.id, { label: e.target.value })} maxLength={120} />
            <Input aria-label="Quantité" inputMode="decimal" value={c.qty} disabled={!editable} onChange={(e) => patch(c.id, { qty: e.target.value })} />
            <Input aria-label="Unité" value={c.unit} disabled={!editable} onChange={(e) => patch(c.id, { unit: e.target.value })} maxLength={20} />
            <Input aria-label={`Coût unitaire (${currency})`} inputMode="decimal" value={c.cost} disabled={!editable} onChange={(e) => patch(c.id, { cost: e.target.value })} />
            {editable ? (
              <button type="button" aria-label="Retirer cet élément" onClick={() => setComps((l) => l.filter((x) => x.id !== c.id))} className="grid size-9 place-items-center rounded-lg text-red-500 hover:bg-red-500/10">
                <Trash2 className="size-4" />
              </button>
            ) : (
              <span />
            )}
            <p className="col-span-5 text-right text-xs text-muted tabular-nums">= {money(computeBreakdown({ v: 1, fg_pct: 0, margin_pct: 0, components: [{ kind: c.kind, label: 'x', unit: 'u', qty: num(c.qty), cost: num(c.cost) }] }).direct)}</p>
          </li>
        ))}
      </ul>

      {editable ? (
        <div className="mb-4 flex flex-wrap gap-2">
          {COMPONENT_KINDS.filter((k) => k !== 'labor').map((k) => (
            <Button key={k} variant="secondary" size="sm" disabled={full} onClick={() => add({ kind: k, label: '', unit: 'u', qty: '1', cost: '0' })}>
              <Plus className="size-4" aria-hidden /> {COMPONENT_KIND_LABELS[k]}
            </Button>
          ))}
          <Select
            aria-label="Ajouter de la main d'œuvre"
            value=""
            disabled={full}
            onChange={(e) => {
              const r = rates.find((x) => x.id === e.target.value);
              if (r) add({ ...laborComponent({ trade: r.trade, unit: r.unit, rate: Number(r.rate) }, 1), qty: '1', cost: String(r.rate) });
            }}
            className="h-9 w-auto min-w-44 text-sm"
          >
            <option value="">{rates.length === 0 ? "Main d'œuvre (créez des taux dans Articles)" : "＋ Main d'œuvre (taux enregistrés)"}</option>
            {rates.map((r) => (
              <option key={r.id} value={r.id}>
                {r.trade} — {money(Number(r.rate))} / {r.unit === 'j' ? 'jour' : 'heure'}
              </option>
            ))}
          </Select>
          {rates.length === 0 ? (
            <Button variant="secondary" size="sm" disabled={full} onClick={() => add({ kind: 'labor', label: '', unit: 'j', qty: '1', cost: '0' })}>
              <HardHat className="size-4" aria-hidden /> Main d'œuvre libre
            </Button>
          ) : null}
        </div>
      ) : null}

      <dl className="mb-4 space-y-1.5 rounded-xl bg-black/5 p-3 text-sm dark:bg-white/5">
        {COMPONENT_KINDS.filter((k) => result.byKind[k] > 0).map((k) => (
          <div key={k} className="flex justify-between text-muted">
            <dt>{COMPONENT_KIND_LABELS[k]}</dt>
            <dd className="tabular-nums">{money(result.byKind[k])}</dd>
          </div>
        ))}
        <div className="flex justify-between font-medium">
          <dt>Déboursé sec</dt>
          <dd className="tabular-nums">{money(result.direct)}</dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="flex items-center gap-2">
            Frais généraux
            <Input aria-label="Frais généraux en %" className="h-8 w-16 text-right" inputMode="decimal" value={fg} disabled={!editable} onChange={(e) => setFg(e.target.value)} /> %
          </dt>
          <dd className="tabular-nums">{money(result.overhead)}</dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="flex items-center gap-2">
            Marge
            <Input aria-label="Marge en %" className="h-8 w-16 text-right" inputMode="decimal" value={margin} disabled={!editable} onChange={(e) => setMargin(e.target.value)} /> %
          </dt>
          <dd className="tabular-nums">{money(result.margin)}</dd>
        </div>
        <div className="flex justify-between border-t border-line pt-2 text-base font-semibold">
          <dt>Prix unitaire de vente</dt>
          <dd className="tabular-nums">{money(result.unitPrice)}</dd>
        </div>
        {result.coefficient > 0 ? <p className="text-right text-xs text-muted">Coefficient de vente : {result.coefficient.toLocaleString('fr-FR')}</p> : null}
      </dl>

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" icon={X} onClick={onClose}>
          {editable ? 'Annuler' : 'Fermer'}
        </Button>
        {editable && line.breakdown ? (
          <Button icon={Eraser}
            variant="ghost"
            onClick={() => {
              onApply(null, num(line.unit_price));
              onClose();
            }}
          >
            Retirer le détail
          </Button>
        ) : null}
        {editable ? <Button icon={Check} onClick={apply}>Appliquer le prix</Button> : null}
      </div>
    </Dialog>
  );
}
