'use client';

import * as React from 'react';
import { Check, X } from 'lucide-react';
import { Button, Field, Input, Select, cn } from '@devispro/ui';
import { COMPONENT_KINDS, COMPONENT_KIND_LABELS, expenseSchema, lineAmount, toIsoDate, type ComponentKind, type ExpenseInput } from '@devispro/core';
import type { ExpenseRow } from '@/lib/project-queries';
import type { LaborRateRow } from '@/lib/queries';
import { KIND_ICON } from '@/lib/icons';

interface Draft {
  kind: ComponentKind;
  label: string;
  amount: string;
  qty: string;
  unit: string;
  supplier: string;
  incurred_on: string;
  rateId: string;
}

const fresh = (): Draft => ({ kind: 'material', label: '', amount: '', qty: '', unit: '', supplier: '', incurred_on: toIsoDate(), rateId: '' });
const fromRow = (e: ExpenseRow): Draft => ({
  kind: e.kind,
  label: e.label,
  amount: String(e.amount),
  qty: e.qty === null ? '' : String(e.qty),
  unit: e.unit ?? '',
  supplier: e.supplier ?? '',
  incurred_on: e.incurred_on,
  rateId: '',
});
const num = (s: string) => Number(s.replace(/\s/g, '').replace(',', '.'));

/**
 * Saisie d'une dépense : nature, libellé, montant — et c'est tout. Date (aujourd'hui), fournisseur et quantité
 * sont facultatifs. Pour la main d'œuvre, choisir un ouvrier et un nombre de jours calcule le montant.
 * Après un ajout, le formulaire se vide et garde la nature choisie pour enchaîner les saisies.
 */
export function ExpenseForm({
  initial,
  rates,
  currency,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: ExpenseRow;
  rates: LaborRateRow[];
  currency: string;
  submitLabel: string;
  onSubmit: (v: ExpenseInput) => void;
  onCancel?: () => void;
}) {
  const [d, setD] = React.useState<Draft>(() => (initial ? fromRow(initial) : fresh()));
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const labelRef = React.useRef<HTMLInputElement>(null);
  const showDetails = initial ? Boolean(initial.supplier || initial.qty !== null) : d.incurred_on !== toIsoDate();
  const amountRef = React.useRef<HTMLInputElement>(null);
  const patch = (p: Partial<Draft>) => setD((prev) => ({ ...prev, ...p }));

  function applyLabor(rateId: string, qtyStr: string) {
    const rate = rates.find((r) => r.id === rateId);
    if (!rate) {
      patch({ rateId, qty: qtyStr });
      return;
    }
    const q = num(qtyStr);
    patch({
      rateId,
      qty: qtyStr,
      label: d.label.trim() === '' || rates.some((r) => r.trade === d.label) ? rate.trade : d.label,
      unit: rate.unit,
      amount: qtyStr.trim() !== '' && Number.isFinite(q) && q > 0 ? String(lineAmount(q, Number(rate.rate))) : d.amount,
    });
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = expenseSchema.safeParse({
      incurred_on: d.incurred_on,
      kind: d.kind,
      label: d.label,
      amount: d.amount.trim() === '' ? 0 : num(d.amount),
      qty: d.qty.trim() === '' ? '' : num(d.qty),
      unit: d.unit,
      supplier: d.supplier,
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      setErrors(next);
      return;
    }
    setErrors({});
    onSubmit(parsed.data);
    if (!initial) {
      // On garde nature et date pour enchaîner (ex. reçus d'hier) ; si la date n'est pas celle d'aujourd'hui, le bloc « Date… » reste ouvert pour qu'elle soit visible.
      setD({ ...fresh(), kind: d.kind, incurred_on: d.incurred_on });
      labelRef.current?.focus();
    }
  }

  const laborRates = rates.filter((r) => r.unit === 'j' || r.unit === 'h');

  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Nature de la dépense">
        {COMPONENT_KINDS.map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={d.kind === k}
            onClick={() => patch({ kind: k, rateId: k === 'labor' ? d.rateId : '' })}
            className={cn(
              'inline-flex h-10 items-center gap-2 rounded-lg border px-4 text-sm font-medium transition-colors',
              d.kind === k ? 'border-ink bg-ink text-surface' : 'border-line bg-surface text-muted hover:text-ink',
            )}
          >
            {React.createElement(KIND_ICON[k], { className: 'size-4 shrink-0', 'aria-hidden': true })}
            {COMPONENT_KIND_LABELS[k]}
          </button>
        ))}
      </div>

      {d.kind === 'labor' && laborRates.length > 0 ? (
        <div className="grid grid-cols-[1fr_6rem] gap-2 rounded-xl bg-brand-500/5 p-3">
          <Field label="Ouvrier (taux enregistré)" htmlFor="x-rate">
            <Select id="x-rate" value={d.rateId} onChange={(e) => applyLabor(e.target.value, d.qty)}>
              <option value="">— Saisie libre —</option>
              {laborRates.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.trade} · {Number(r.rate).toLocaleString('fr-FR')} {currency}/{r.unit === 'j' ? 'jour' : 'h'}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={rates.find((r) => r.id === d.rateId)?.unit === 'h' ? 'Heures' : 'Jours'} htmlFor="x-days" error={errors.qty}>
            <Input id="x-days" inputMode="decimal" value={d.qty} onChange={(e) => applyLabor(d.rateId, e.target.value)} placeholder="3" />
          </Field>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-[1fr_11rem]">
        <Field label="Libellé" htmlFor="x-label" error={errors.label}>
          <Input
            id="x-label"
            ref={labelRef}
            value={d.label}
            onChange={(e) => patch({ label: e.target.value })}
            maxLength={200}
            placeholder={d.kind === 'labor' ? 'Maçon, 3 jours' : d.kind === 'equipment' ? 'Location bétonnière' : 'Ciment 20 sacs'}
            autoFocus={!initial}
            enterKeyHint="next"
            onKeyDown={(e) => {
              // « Suivant » du clavier mobile : passer au montant au lieu d'envoyer le formulaire
              if (e.key === 'Enter') {
                e.preventDefault();
                amountRef.current?.focus();
              }
            }}
          />
        </Field>
        <Field label={`Montant (${currency})`} htmlFor="x-amount" error={errors.amount}>
          <Input id="x-amount" ref={amountRef} inputMode="decimal" value={d.amount} onChange={(e) => patch({ amount: e.target.value })} placeholder="0" enterKeyHint="done" />
        </Field>
      </div>

      <details open={showDetails} className="group rounded-xl border border-line px-3 py-2">
        <summary className="cursor-pointer select-none text-sm text-muted group-open:mb-3">Date, fournisseur, quantité (facultatif)</summary>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Date" htmlFor="x-date" error={errors.incurred_on}>
            <Input id="x-date" type="date" value={d.incurred_on} onChange={(e) => patch({ incurred_on: e.target.value })} />
          </Field>
          <Field label="Fournisseur / équipe" htmlFor="x-sup" error={errors.supplier}>
            <Input id="x-sup" value={d.supplier} onChange={(e) => patch({ supplier: e.target.value })} maxLength={120} />
          </Field>
          {d.kind !== 'labor' || laborRates.length === 0 ? (
            <>
              <Field label="Quantité" htmlFor="x-qty" error={errors.qty}>
                <Input id="x-qty" inputMode="decimal" value={d.qty} onChange={(e) => patch({ qty: e.target.value })} />
              </Field>
              <Field label="Unité" htmlFor="x-unit" error={errors.unit}>
                <Input id="x-unit" value={d.unit} onChange={(e) => patch({ unit: e.target.value })} maxLength={20} placeholder="sac, m³, j…" />
              </Field>
            </>
          ) : null}
        </div>
      </details>

      <div className="flex justify-end gap-2">
        {onCancel ? (
          <Button icon={X} variant="secondary" onClick={onCancel}>
            Annuler
          </Button>
        ) : null}
        <Button type="submit">
          <Check className="size-4" aria-hidden /> {submitLabel}
        </Button>
      </div>
    </form>
  );
}
