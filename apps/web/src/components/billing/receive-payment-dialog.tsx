'use client';

import { Banknote, Save, X } from 'lucide-react';
import * as React from 'react';
import { Button, Dialog, Field, Input, Select, SuggestInput, useToast } from '@devispro/ui';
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
import { useReceivePayment } from '@/lib/billing-queries';

const num = (s: string) => Number(s.replace(/\s/g, '').replace(',', '.'));
const MM_SUGGESTIONS = MOBILE_MONEY_PROVIDERS.map((value) => ({ value }));
const PURPOSES = ['Acompte', 'Main d’œuvre', 'Paiement du matériel', 'Situation de travaux', 'Solde'].map((value) => ({ value }));

/**
 * « J'ai reçu un paiement » : l'artisan note la somme reçue, sans préparer de facture. En coulisse, une facture ponctuelle
 * est créée, émise (numérotée) et payée d'un seul bloc ; elle apparaît ensuite dans la facturation du devis.
 */
export function ReceivePaymentDialog({
  open,
  currency,
  tenantId,
  quoteId,
  toInvoice,
  onClose,
}: {
  open: boolean;
  currency: string;
  tenantId: string;
  quoteId: string;
  /** Reste du devis (TTC) qui n'a pas encore de facture émise : simple repère. */
  toInvoice: number;
  onClose: () => void;
}) {
  const toast = useToast();
  const receive = useReceivePayment(tenantId, quoteId);
  const [purpose, setPurpose] = React.useState('');
  const [method, setMethod] = React.useState<PaymentMethod>('cash');
  const [amount, setAmount] = React.useState('');
  const [date, setDate] = React.useState(toIsoDate());
  const [provider, setProvider] = React.useState('');
  const [reference, setReference] = React.useState('');
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  // Identifiant tiré une fois par ouverture : un double clic ou un envoi rejoué n'enregistre pas deux fois le même paiement
  const newId = React.useRef(crypto.randomUUID());

  React.useEffect(() => {
    if (!open) return;
    newId.current = crypto.randomUUID();
    setPurpose('');
    setMethod('cash');
    setAmount('');
    setDate(toIsoDate());
    setProvider('');
    setReference('');
    setErrors({});
  }, [open]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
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
    setErrors({});
    receive.mutate(
      { ...parsed.data, id: newId.current, label: purpose.trim() },
      {
        onSuccess: () => {
          toast.success('Paiement enregistré. Une facture payée a été créée.');
          onClose();
        },
        onError: (err) => setErrors({ form: friendlyError(err) }),
      },
    );
  }

  const withProvider = method === 'mobile_money' || method === 'bank_transfer';
  return (
    <Dialog open={open} onClose={onClose} icon={Banknote} title="J’ai reçu un paiement">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <p className="text-sm text-muted">
          Notez l’argent reçu du client. Une facture payée est créée pour ce montant et reste visible dans la facturation du devis. Il reste{' '}
          <strong className="tabular-nums text-ink">{formatMoney(toInvoice, currency)}</strong> à facturer sur ce devis.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Pour quoi ?" htmlFor="rp-purpose" hint="Facultatif" className="sm:col-span-2">
            <SuggestInput id="rp-purpose" value={purpose} maxLength={120} minChars={0} suggestions={PURPOSES} onValueChange={setPurpose} placeholder="Acompte, main d’œuvre…" />
          </Field>
          <Field label="Montant reçu" htmlFor="rp-amount" error={errors.amount}>
            <Input id="rp-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
          </Field>
          <Field label="Date" htmlFor="rp-date" error={errors.paid_on}>
            <Input id="rp-date" type="date" value={date} max={toIsoDate()} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Moyen de paiement" htmlFor="rp-method" error={errors.method}>
            <Select id="rp-method" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {PAYMENT_METHOD_LABEL[m]}
                </option>
              ))}
            </Select>
          </Field>
          {withProvider ? (
            <Field label={method === 'mobile_money' ? 'Opérateur' : 'Banque (facultatif)'} htmlFor="rp-provider" error={errors.provider}>
              {method === 'mobile_money' ? (
                <SuggestInput id="rp-provider" value={provider} maxLength={40} minChars={0} suggestions={MM_SUGGESTIONS} onValueChange={setProvider} placeholder="Orange Money, Wave…" />
              ) : (
                <Input id="rp-provider" value={provider} maxLength={40} onChange={(e) => setProvider(e.target.value)} />
              )}
            </Field>
          ) : null}
          <Field label={PAYMENT_REFERENCE_LABEL[method]} htmlFor="rp-ref" error={errors.reference}>
            <Input id="rp-ref" value={reference} maxLength={120} onChange={(e) => setReference(e.target.value)} />
          </Field>
        </div>
        {errors.form ? (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {errors.form}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button icon={X} variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button icon={Save} type="submit" loading={receive.isPending}>
            Enregistrer le paiement
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
