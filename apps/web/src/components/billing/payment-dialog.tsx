'use client';

import * as React from 'react';
import { Button, Dialog, Field, Input, Select, useToast } from '@devispro/ui';
import {
  MOBILE_MONEY_PROVIDERS,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABEL,
  PAYMENT_REFERENCE_LABEL,
  formatMoney,
  friendlyError,
  paymentInputSchema,
  toIsoDate,
  type PaymentMethod,
} from '@devispro/core';
import type { InvoiceRow } from '@/lib/billing-queries';
import { useAddPayment } from '@/lib/billing-queries';

const num = (s: string) => Number(s.replace(/\s/g, '').replace(',', '.'));
const cents = (n: number) => Math.round(n * 100);

/** Enregistre un encaissement (manuel) : date, moyen, montant — le reste à payer est proposé d'office. */
export function PaymentDialog({
  invoice,
  currency,
  tenantId,
  userId,
  quoteId,
  onClose,
}: {
  invoice: InvoiceRow | null;
  currency: string;
  tenantId: string;
  userId: string;
  quoteId: string;
  onClose: () => void;
}) {
  const toast = useToast();
  const add = useAddPayment(tenantId, userId, quoteId);
  const [method, setMethod] = React.useState<PaymentMethod>('cash');
  const [amount, setAmount] = React.useState('');
  const [date, setDate] = React.useState(toIsoDate());
  const [provider, setProvider] = React.useState('');
  const [reference, setReference] = React.useState('');
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  // Identifiant tiré une fois par ouverture : un double clic n'enregistre pas deux fois le même paiement
  const newId = React.useRef(crypto.randomUUID());

  const remaining = invoice ? Math.max(0, (cents(invoice.total) - cents(invoice.paid)) / 100) : 0;

  // Chaque ouverture repart d'un formulaire propre, avec le reste à payer
  React.useEffect(() => {
    if (!invoice) return;
    newId.current = crypto.randomUUID();
    setMethod('cash');
    setAmount(String(remaining));
    setDate(toIsoDate());
    setProvider('');
    setReference('');
    setErrors({});
  }, [invoice?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!invoice) return;
    const parsed = paymentInputSchema.safeParse({
      paid_on: date,
      method,
      amount: num(amount),
      provider: provider.trim() || null,
      reference: reference.trim() || null,
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0] ?? 'form')] ??= issue.message;
      return setErrors(next);
    }
    if (cents(parsed.data.amount) > cents(remaining)) {
      return setErrors({ amount: `Le montant dépasse le reste à payer (${formatMoney(remaining, currency)}).` });
    }
    setErrors({});
    add.mutate(
      { ...parsed.data, id: newId.current, invoiceId: invoice.id },
      {
        onSuccess: () => {
          toast.success('Paiement enregistré.');
          onClose();
        },
        onError: (err) => setErrors({ form: friendlyError(err) }),
      },
    );
  }

  return (
    <Dialog open={invoice !== null} onClose={onClose} title={invoice ? `Encaisser · ${invoice.number ?? invoice.label}` : 'Encaisser'}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <p className="text-sm text-muted">
          Reste à payer : <strong className="tabular-nums text-ink">{formatMoney(remaining, currency)}</strong>. L'enregistrement est manuel : DevisPro ne débite rien.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Moyen de paiement" htmlFor="pay-method" error={errors.method}>
            <Select id="pay-method" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {PAYMENT_METHOD_LABEL[m]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Montant reçu" htmlFor="pay-amount" error={errors.amount}>
            <Input id="pay-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="Date" htmlFor="pay-date" error={errors.paid_on}>
            <Input id="pay-date" type="date" value={date} max={toIsoDate()} onChange={(e) => setDate(e.target.value)} />
          </Field>
          {method === 'mobile_money' || method === 'bank_transfer' ? (
            <Field label={method === 'mobile_money' ? 'Opérateur' : 'Banque (facultatif)'} htmlFor="pay-provider" error={errors.provider}>
              {method === 'mobile_money' ? (
                <>
                  <Input id="pay-provider" list="mm-providers" value={provider} maxLength={40} onChange={(e) => setProvider(e.target.value)} placeholder="Orange Money, Wave…" />
                  <datalist id="mm-providers">
                    {MOBILE_MONEY_PROVIDERS.map((p) => (
                      <option key={p} value={p} />
                    ))}
                  </datalist>
                </>
              ) : (
                <Input id="pay-provider" value={provider} maxLength={40} onChange={(e) => setProvider(e.target.value)} />
              )}
            </Field>
          ) : null}
          <Field label={PAYMENT_REFERENCE_LABEL[method]} htmlFor="pay-ref" error={errors.reference} className={method === 'mobile_money' || method === 'bank_transfer' ? '' : 'sm:col-span-1'}>
            <Input id="pay-ref" value={reference} maxLength={120} onChange={(e) => setReference(e.target.value)} />
          </Field>
        </div>
        {errors.form ? (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {errors.form}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" loading={add.isPending}>
            Enregistrer le paiement
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
