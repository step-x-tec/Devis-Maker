'use client';

import * as React from 'react';
import Link from 'next/link';
import { Ban, Banknote, FileCheck2, Printer, Send, Trash2 } from 'lucide-react';
import { Badge, Button, Card, Progress, cn, useToast } from '@devispro/ui';
import { CONFIRM_WORDS, INVOICE_MODE_LABEL, INVOICE_STATE_LABEL, PAYMENT_METHOD_LABEL, formatDate, formatMoney, friendlyError, invoiceMessage, invoiceState, reminderMessage, whatsappNumber, whatsappUrl, type PaymentMethod } from '@devispro/core';
import type { InvoiceRow, PaymentRow } from '@/lib/billing-queries';
import { useDeleteInvoice, useDeletePayment, useSetInvoiceStatus, useUpdateInvoice } from '@/lib/billing-queries';
import { useTenant } from '../tenant-context';
import { ConfirmDialog } from '../confirm-dialog';
import { STATE_TONE } from './state-tone';
import { INVOICE_STATE_ICON } from '@/lib/icons';

type Confirm = 'issue' | 'void' | 'delete' | null;

export function InvoiceCard({
  invoice,
  payments,
  currency,
  today,
  canWrite,
  tenantId,
  quoteId,
  onPay,
  contact,
}: {
  invoice: InvoiceRow;
  payments: PaymentRow[];
  currency: string;
  today: string;
  canWrite: boolean;
  tenantId: string;
  quoteId: string;
  onPay: (invoice: InvoiceRow) => void;
  /** Le client du devis et les moyens de paiement de l'entreprise : repris dans le message WhatsApp. */
  contact: { name: string | null; phone: string | null; payInfo: string | null };
}) {
  const toast = useToast();
  const { canDelete, tenantName, country } = useTenant();
  const [payToDelete, setPayToDelete] = React.useState<PaymentRow | null>(null);
  const [payError, setPayError] = React.useState<string | null>(null);
  const setStatus = useSetInvoiceStatus(tenantId, quoteId);
  const del = useDeleteInvoice(tenantId, quoteId);
  const update = useUpdateInvoice(tenantId, quoteId);
  const delPay = useDeletePayment(tenantId, quoteId);
  const [confirm, setConfirmRaw] = React.useState<Confirm>(null);
  const [error, setError] = React.useState<string | null>(null);
  // Chaque ouverture ou fermeture de la confirmation repart sans ancienne erreur
  const setConfirm = (c: Confirm) => {
    setError(null);
    setConfirmRaw(c);
  };

  const state = invoiceState(invoice, today);
  const remaining = Math.max(0, Math.round(invoice.total * 100 - invoice.paid * 100) / 100);
  const pctPaid = invoice.total > 0 ? Math.min(100, Math.round((invoice.paid / invoice.total) * 100)) : 0;
  const issued = invoice.status === 'issued';
  const planned = invoice.status === 'planned';

  /** Facture à l'heure : « Envoyer » ; échéance dépassée : « Relancer » (reste dû et jours de retard). Message relu par l'utilisateur dans WhatsApp. */
  const overdue = state === 'overdue' && invoice.due_on !== null;
  function sendWhatsApp() {
    const base = { company: tenantName, client: contact.name, number: invoice.number ?? invoice.label, currency, payInfo: contact.payInfo };
    const daysLate = invoice.due_on ? Math.max(1, Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${invoice.due_on}T00:00:00Z`)) / 86_400_000)) : 0;
    const text = overdue
      ? reminderMessage({ ...base, due: remaining, daysLate })
      : invoiceMessage({ ...base, label: invoice.label, total: invoice.total, dueOn: invoice.due_on ? formatDate(invoice.due_on) : null });
    window.open(whatsappUrl(whatsappNumber(contact.phone, country), text), '_blank', 'noopener');
  }

  function run() {
    setError(null);
    const done = () => setConfirm(null);
    const fail = (err: unknown) => setError(friendlyError(err));
    if (confirm === 'issue') setStatus.mutate({ id: invoice.id, status: 'issued' }, { onSuccess: () => (toast.success('Facture émise.'), done()), onError: fail });
    if (confirm === 'void') setStatus.mutate({ id: invoice.id, status: 'void' }, { onSuccess: () => (toast.success('Facture annulée.'), done()), onError: fail });
    if (confirm === 'delete') del.mutate(invoice.id, { onSuccess: done, onError: fail });
  }

  const pending = setStatus.isPending || del.isPending;
  const title = invoice.number ? `${invoice.number} · ${invoice.label}` : invoice.label;
  const detail =
    invoice.mode === 'percent' && invoice.pct !== null
      ? `${invoice.pct.toLocaleString('fr-FR')} % du devis`
      : invoice.mode === 'fixed'
        ? INVOICE_MODE_LABEL.fixed
        : INVOICE_MODE_LABEL.balance;

  return (
    <Card id={`facture-${invoice.id}`} className={cn('scroll-mt-24 space-y-3', state === 'void' && 'opacity-60')}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="break-words font-semibold">{title}</p>
          <p className="text-xs text-muted">
            {detail}
            {invoice.issued_on ? ` · émise le ${formatDate(invoice.issued_on)}` : ''}
          </p>
        </div>
        <Badge tone={STATE_TONE[state]} icon={INVOICE_STATE_ICON[state]}>{INVOICE_STATE_LABEL[state]}</Badge>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
        <div>
          <p className="text-xl font-semibold tabular-nums">{formatMoney(invoice.total, currency)}</p>
          <p className="text-xs text-muted tabular-nums">
            {formatMoney(invoice.net, currency)} HT + {formatMoney(invoice.tax, currency)} TVA
          </p>
        </div>
        {issued || planned ? (
          <label className="flex items-center gap-2 text-xs text-muted">
            Échéance
            <input
              type="date"
              defaultValue={invoice.due_on ?? ''}
              key={`${invoice.id}-${invoice.due_on ?? ''}`}
              disabled={!canWrite}
              onBlur={(e) => {
                const v = e.target.value || null;
                if (v === invoice.due_on) return;
                update.mutate({ id: invoice.id, patch: { due_on: v } }, { onError: (err) => toast.error(friendlyError(err)) });
              }}
              className="h-11 rounded-xl border border-line bg-surface px-2 text-base text-ink sm:h-9 sm:rounded-lg sm:text-sm"
            />
          </label>
        ) : null}
      </div>

      {issued ? (
        <div className="space-y-1.5">
          <Progress value={pctPaid} label={`Encaissé : ${invoice.label}`} />
          <p className="text-xs text-muted tabular-nums">
            Encaissé {formatMoney(invoice.paid, currency)} · reste {formatMoney(remaining, currency)}
          </p>
        </div>
      ) : null}

      {payments.length > 0 ? (
        <ul className="divide-y divide-line rounded-xl border border-line text-sm" aria-label="Paiements reçus">
          {payments.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <span className="min-w-0">
                <span className="font-medium tabular-nums">{formatMoney(p.amount, currency)}</span>
                <span className="text-muted">
                  {' '}
                  · {formatDate(p.paid_on)} · {PAYMENT_METHOD_LABEL[p.method as PaymentMethod]}
                  {p.provider ? ` (${p.provider})` : ''}
                  {p.reference ? ` · ${p.reference}` : ''}
                </span>
              </span>
              {canDelete ? (
                <button
                  type="button"
                  aria-label={`Supprimer le paiement de ${formatMoney(p.amount, currency)} du ${formatDate(p.paid_on)}`}
                  onClick={() => {
                    setPayError(null);
                    setPayToDelete(p);
                  }}
                  className="-my-1 rounded-lg p-3 text-muted hover:bg-red-500/10 hover:text-red-600"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {planned && canWrite ? (
          <>
            {invoice.total > 0 ? (
              <Button icon={FileCheck2} size="sm" onClick={() => setConfirm('issue')}>
                Émettre la facture
              </Button>
            ) : (
              <p className="self-center text-xs text-muted">Rien à facturer : le reste du devis est déjà couvert par les autres paiements. Supprimez ce paiement prévu.</p>
            )}
            <Button size="sm" variant="ghost" onClick={() => setConfirm('delete')}>
              <Trash2 className="size-4" aria-hidden /> Supprimer
            </Button>
          </>
        ) : null}
        {issued ? (
          <>
            <Link href={`/factures/${invoice.id}/print`} className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line px-3 text-sm font-medium hover:bg-black/5 sm:h-9 dark:hover:bg-white/5">
              <Printer className="size-4" aria-hidden /> Imprimer / PDF
            </Link>
            {remaining > 0 ? (
              <Button icon={Send} size="sm" variant="secondary" onClick={sendWhatsApp}>
                {overdue ? 'Relancer sur WhatsApp' : 'Envoyer sur WhatsApp'}
              </Button>
            ) : null}
            {canWrite && remaining > 0 ? (
              <Button size="sm" onClick={() => onPay(invoice)}>
                <Banknote className="size-4" aria-hidden /> Encaisser
              </Button>
            ) : null}
            {canWrite && invoice.paid === 0 ? (
              <Button icon={Ban} size="sm" variant="ghost" onClick={() => setConfirm('void')}>
                Annuler la facture
              </Button>
            ) : null}
          </>
        ) : null}
      </div>

      <ConfirmDialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        onConfirm={run}
        loading={pending}
        error={error}
        tone={confirm === 'issue' ? 'warning' : 'danger'}
        title={confirm === 'issue' ? 'Émettre cette facture ?' : confirm === 'void' ? 'Annuler cette facture émise ?' : 'Supprimer ce paiement prévu ?'}
        confirmLabel={confirm === 'issue' ? 'Émettre la facture' : confirm === 'void' ? 'Annuler la facture' : 'Supprimer ce paiement'}
        cancelLabel="Retour"
        typed={confirm === 'void' ? { word: CONFIRM_WORDS.void } : undefined}
      >
        {confirm === 'issue' ? (
          <>
            <p>Un numéro lui est attribué et son montant ne pourra plus changer.</p>
            <p className="text-muted">Vous pourrez l’annuler tant qu’aucun paiement n’est enregistré.</p>
          </>
        ) : confirm === 'void' ? (
          <>
            <p>
              La facture <strong>{title}</strong> ({formatMoney(invoice.total, currency)}) sera annulée et ne pourra plus être rétablie.
            </p>
            <p className="text-muted">Son numéro reste réservé, jamais réutilisé. Le montant redevient facturable sur le devis. Si le client l’a déjà reçue, prévenez-le.</p>
          </>
        ) : (
          <p>Ce paiement prévu n’a pas encore été émis : il disparaît de la liste. Aucune facture n’existe encore.</p>
        )}
      </ConfirmDialog>

      <ConfirmDialog
        open={payToDelete !== null}
        onClose={() => setPayToDelete(null)}
        onConfirm={() => {
          if (!payToDelete) return;
          setPayError(null);
          delPay.mutate(payToDelete.id, {
            onSuccess: () => (setPayToDelete(null), toast.success('Encaissement supprimé.')),
            onError: (err) => setPayError(friendlyError(err)),
          });
        }}
        loading={delPay.isPending}
        error={payError}
        title="Supprimer cet encaissement ?"
        confirmLabel="Supprimer l’encaissement"
        cancelLabel="Retour"
      >
        {payToDelete ? (
          <>
            <p>
              L’encaissement de <strong className="tabular-nums">{formatMoney(payToDelete.amount, currency)}</strong> du {formatDate(payToDelete.paid_on)} (
              {PAYMENT_METHOD_LABEL[payToDelete.method as PaymentMethod]}) sera supprimé.
            </p>
            <p className="text-muted">Le montant encaissé et le reste à payer de la facture seront recalculés. La suppression est enregistrée dans le journal d’audit.</p>
          </>
        ) : null}
      </ConfirmDialog>
    </Card>
  );
}
