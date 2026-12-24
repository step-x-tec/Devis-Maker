'use client';

import * as React from 'react';
import { Plus, Save, X } from 'lucide-react';
import { Button, Field, Input, Select } from '@devispro/ui';
import { AMENDMENT_SIGN_LABEL, amendmentLineAmount, amendmentLineSchema, formatMoney } from '@devispro/core';
import type { AmendmentLineValues } from '@/lib/amendment-queries';

const num = (s: string) => Number(s.replace(/\s/g, '').replace(',', '.'));

export interface BaseItemChoice {
  id: string;
  label: string;
}

/**
 * Une ligne d'avenant : plus-value (travaux en plus) ou moins-value (travaux retirés, avec, si on veut, la ligne du devis concernée).
 * Le montant affiché est celui que la base calculera (arrondi au centime, signe compris).
 */
export function LineForm({
  initial,
  baseItems,
  currency,
  saving,
  error,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: AmendmentLineValues;
  baseItems: BaseItemChoice[];
  currency: string;
  saving: boolean;
  error: string | null;
  submitLabel: string;
  onSubmit: (v: AmendmentLineValues) => void;
  onCancel?: () => void;
}) {
  const uid = React.useId();
  const [sign, setSign] = React.useState<1 | -1>(initial?.sign ?? 1);
  const [label, setLabel] = React.useState(initial?.label ?? '');
  const [unit, setUnit] = React.useState(initial?.unit ?? 'u');
  const [qty, setQty] = React.useState(initial ? String(initial.qty).replace('.', ',') : '1');
  const [price, setPrice] = React.useState(initial ? String(initial.unit_price).replace('.', ',') : '');
  const [base, setBase] = React.useState(initial?.base_item_id ?? '');
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  const amount = amendmentLineAmount({ qty: num(qty) || 0, unit_price: num(price) || 0, sign });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = amendmentLineSchema.safeParse({ label, unit: unit || 'u', qty: num(qty), unit_price: num(price), sign, base_item_id: sign === -1 && base ? base : null });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0] ?? 'form')] ??= issue.message;
      return setErrors(next);
    }
    setErrors({});
    onSubmit(parsed.data);
    if (!initial) {
      setLabel('');
      setPrice('');
      setQty('1');
      setBase('');
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-3 rounded-xl border border-line bg-black/[0.02] p-3 sm:grid-cols-6 dark:bg-white/[0.03]" noValidate>
      <Field label="Nature" htmlFor={`${uid}-sign`} className="sm:col-span-2">
        <Select id={`${uid}-sign`} value={String(sign)} onChange={(e) => setSign(e.target.value === '-1' ? -1 : 1)}>
          <option value="1">{AMENDMENT_SIGN_LABEL['1']} (travaux en plus)</option>
          <option value="-1">{AMENDMENT_SIGN_LABEL['-1']} (travaux retirés)</option>
        </Select>
      </Field>
      <Field label="Désignation" htmlFor={`${uid}-label`} error={errors.label} className="sm:col-span-4">
        <Input id={`${uid}-label`} value={label} maxLength={300} onChange={(e) => setLabel(e.target.value)} placeholder={sign === 1 ? 'Dalle de la terrasse' : 'Carrelage du séjour non posé'} />
      </Field>
      <Field label="Quantité" htmlFor={`${uid}-qty`} error={errors.qty} className="sm:col-span-2">
        <Input id={`${uid}-qty`} inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} />
      </Field>
      <Field label="Unité" htmlFor={`${uid}-unit`} error={errors.unit} className="sm:col-span-1">
        <Input id={`${uid}-unit`} value={unit} maxLength={20} onChange={(e) => setUnit(e.target.value)} />
      </Field>
      <Field label={`Prix unitaire HT (${currency})`} htmlFor={`${uid}-price`} error={errors.unit_price} className="sm:col-span-3">
        <Input id={`${uid}-price`} inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
      </Field>
      {sign === -1 && baseItems.length > 0 ? (
        <Field label="Ligne du devis concernée (facultatif)" htmlFor={`${uid}-base`} error={errors.base_item_id} className="sm:col-span-6">
          <Select id={`${uid}-base`} value={base} onChange={(e) => setBase(e.target.value)}>
            <option value="">Aucune en particulier</option>
            {baseItems.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-6">
        <p className={sign === -1 ? 'text-sm font-semibold tabular-nums text-red-700 dark:text-red-300' : 'text-sm font-semibold tabular-nums'} aria-live="polite">
          {formatMoney(amount, currency)} HT
        </p>
        <div className="flex gap-2">
          {onCancel ? (
            <Button type="button" variant="ghost" size="sm" icon={X} onClick={onCancel}>
              Annuler
            </Button>
          ) : null}
          <Button type="submit" size="sm" icon={initial ? Save : Plus} loading={saving}>
            {submitLabel}
          </Button>
        </div>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-red-700 sm:col-span-6 dark:text-red-300">
          {error}
        </p>
      ) : null}
    </form>
  );
}
