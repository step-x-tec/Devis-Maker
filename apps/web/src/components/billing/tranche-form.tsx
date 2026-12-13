'use client';

import * as React from 'react';
import { Plus } from 'lucide-react';
import { Button, Card, Field, Input, Select, cn } from '@devispro/ui';
import { INVOICE_MODE_LABEL, INVOICE_MODES, formatMoney, friendlyError, invoiceInputSchema, previewInvoice, type InvoiceMode } from '@devispro/core';
import type { InvoiceRow } from '@/lib/billing-queries';
import { useAddInvoice } from '@/lib/billing-queries';

const num = (s: string) => Number(s.replace(/\s/g, '').replace(',', '.'));

/** Raccourcis : un acompte ou le solde se crée en un geste. */
const PRESETS: Array<{ label: string; mode: InvoiceMode; pct?: number }> = [
  { label: 'Acompte à la commande', mode: 'percent', pct: 30 },
  { label: 'Situation intermédiaire', mode: 'percent', pct: 40 },
  { label: 'Solde à la livraison', mode: 'balance' },
];

/**
 * Ajout d'un paiement prévu (acompte, situation de travaux, solde). L'aperçu reprend le calcul de la base (`previewInvoice`) : le montant
 * affiché est celui qui sera enregistré. Le solde ne peut exister qu'une fois.
 */
export function TrancheForm({
  tenantId,
  userId,
  quoteId,
  currency,
  quoteTotal,
  quoteTax,
  invoices,
}: {
  tenantId: string;
  userId: string;
  quoteId: string;
  currency: string;
  quoteTotal: number;
  quoteTax: number;
  invoices: InvoiceRow[];
}) {
  const add = useAddInvoice(tenantId, userId, quoteId);
  const [label, setLabel] = React.useState('');
  const [mode, setMode] = React.useState<InvoiceMode>('percent');
  const [value, setValue] = React.useState('');
  const [due, setDue] = React.useState('');
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  // Identifiant tiré une fois par saisie : un double clic ne peut pas créer deux paiements
  const newId = React.useRef(crypto.randomUUID());

  const live = invoices.filter((i) => i.status !== 'void');
  const hasBalance = live.some((i) => i.mode === 'balance');
  // Le solde prévu « flotte » : il ne compte pas quand on calcule une autre tranche
  const others = live.filter((i) => !(i.status === 'planned' && i.mode === 'balance')).map((i) => ({ total: i.total, net: i.net }));
  // Le solde existe déjà (ajouté à l'instant) : le formulaire ne doit pas rester sur un type qui n'est plus proposé
  React.useEffect(() => {
    if (hasBalance && mode === 'balance') setMode('percent');
  }, [hasBalance, mode]);
  const position = invoices.reduce((m, i) => Math.max(m, i.position), 0) + 1;

  const preview = previewInvoice({
    quoteTotal,
    quoteTax,
    mode,
    pct: mode === 'percent' ? num(value) : null,
    requested: mode === 'fixed' ? num(value) : null,
    others,
  });
  const entered = mode === 'balance' || value.trim() !== '';

  function applyPreset(p: (typeof PRESETS)[number]) {
    setLabel(p.label);
    setMode(p.mode);
    setValue(p.pct ? String(p.pct) : '');
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = invoiceInputSchema.safeParse({
      label,
      mode,
      pct: mode === 'percent' ? num(value) : null,
      requested: mode === 'fixed' ? num(value) : null,
      due_on: due || null,
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0] ?? 'form')] ??= issue.message;
      if (next.pct) next.value = next.pct;
      if (next.requested) next.value = next.requested;
      return setErrors(next);
    }
    if (!preview) return setErrors({ value: 'Ce paiement dépasse ce qu’il reste à facturer sur le devis.' });
    setErrors({});
    add.mutate(
      { ...parsed.data, id: newId.current, position },
      {
        onSuccess: () => {
          newId.current = crypto.randomUUID();
          setLabel('');
          setValue('');
          setDue('');
          setMode('percent');
        },
        onError: (err) => setErrors({ form: friendlyError(err) }),
      },
    );
  }

  return (
    <Card id="nouveau-paiement" className="scroll-mt-24 space-y-4">
      <div>
        <h2 className="text-base font-semibold">Prévoir un paiement</h2>
        <p className="text-sm text-muted">Un acompte, une situation de travaux ou le solde. Ce n’est pas encore une facture : vous l’émettez plus tard.</p>
      </div>
      <div className="flex flex-wrap gap-2" aria-label="Raccourcis">
        {PRESETS.filter((p) => !(p.mode === 'balance' && hasBalance)).map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => applyPreset(p)}
            className="rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:border-brand-500/50 hover:text-ink"
          >
            {p.label}
            {p.pct ? ` · ${p.pct} %` : ''}
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2" noValidate>
        <Field label="Libellé" htmlFor="tr-label" error={errors.label} className="sm:col-span-2">
          <Input id="tr-label" value={label} maxLength={120} onChange={(e) => setLabel(e.target.value)} placeholder="Acompte à la commande" />
        </Field>
        <Field label="Type" htmlFor="tr-mode">
          <Select
            id="tr-mode"
            value={mode}
            onChange={(e) => {
              setMode(e.target.value as InvoiceMode);
              setValue('');
            }}
          >
            {INVOICE_MODES.filter((m) => m !== 'balance' || !hasBalance).map((m) => (
              <option key={m} value={m}>
                {INVOICE_MODE_LABEL[m]}
              </option>
            ))}
          </Select>
        </Field>
        {mode === 'balance' ? (
          <Field label="Montant" htmlFor="tr-value" hint="Tout ce qu’il reste à facturer, recalculé automatiquement.">
            <Input id="tr-value" value={preview ? formatMoney(preview.total, currency) : '—'} readOnly disabled />
          </Field>
        ) : (
          <Field label={mode === 'percent' ? 'Pourcentage du devis TTC' : `Montant TTC (${currency})`} htmlFor="tr-value" error={errors.value}>
            <Input id="tr-value" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder={mode === 'percent' ? '30' : '200000'} />
          </Field>
        )}
        <Field label="Échéance (facultatif)" htmlFor="tr-due" error={errors.due_on}>
          <Input id="tr-due" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        </Field>
        <div className={cn('flex items-end text-sm', entered && !preview ? 'text-red-600 dark:text-red-400' : 'text-muted')} aria-live="polite">
          {preview ? (
            <span>
              Montant : <strong className="tabular-nums text-ink">{formatMoney(preview.total, currency)}</strong> TTC ({formatMoney(preview.net, currency)} HT + {formatMoney(preview.tax, currency)} TVA)
            </span>
          ) : entered ? (
            <span>Montant impossible : il dépasse le reste à facturer.</span>
          ) : (
            <span>Le montant s’affiche ici.</span>
          )}
        </div>
        {errors.form ? (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400 sm:col-span-2">
            {errors.form}
          </p>
        ) : null}
        <div className="sm:col-span-2">
          <Button type="submit" loading={add.isPending}>
            <Plus className="size-4" aria-hidden /> Ajouter ce paiement
          </Button>
        </div>
      </form>
    </Card>
  );
}
