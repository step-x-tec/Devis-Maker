'use client';

import * as React from 'react';
import Link from 'next/link';
import { Ban, CheckCheck, Pencil, Printer, RotateCw, Trash2, X } from 'lucide-react';
import { Badge, Button, Card, Field, Input, useToast } from '@devispro/ui';
import {
  AMENDMENT_SIGN_LABEL,
  AMENDMENT_STATUS_LABEL,
  amendmentLineAmount,
  formatDate,
  formatMoney,
  friendlyError,
  isAmendmentDeletable,
  isAmendmentEditable,
  toIsoDate,
  type AmendmentStatus,
} from '@devispro/core';
import { useDeleteAmendment, useSetAmendmentStatus, useUpdateAmendment, type AmendmentItemRow, type AmendmentRow } from '@/lib/amendment-queries';
import { AMENDMENT_STATUS_ICON } from '@/lib/icons';
import { ConfirmDialog } from '../confirm-dialog';
import { LinesEditor } from './lines-editor';
import type { BaseItemChoice } from './line-form';

type Confirm = 'accept' | 'reject' | 'void' | 'delete' | null;

const TONE: Record<AmendmentStatus, 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'brand'> = {
  draft: 'neutral',
  accepted: 'success',
  rejected: 'danger',
  void: 'neutral',
};

/**
 * Un avenant : brouillon (lignes modifiables) → accepté (accord du client marqué à la main ; figé, entre dans le marché)
 * ou refusé (repris en brouillon si le client revient) → annulé. Numéro et montants viennent de la base.
 */
export function AmendmentCard({
  amendment,
  items,
  baseItems,
  currency,
  tenantId,
  quoteId,
  canWrite,
  invoiced,
  defaultOpen,
}: {
  amendment: AmendmentRow;
  items: AmendmentItemRow[];
  baseItems: BaseItemChoice[];
  currency: string;
  tenantId: string;
  quoteId: string;
  canWrite: boolean;
  /** Il existe des factures (hors solde prévu) : l'accord ou l'annulation ne doit pas faire passer le marché sous ce montant. */
  invoiced: boolean;
  defaultOpen: boolean;
}) {
  const toast = useToast();
  const setStatus = useSetAmendmentStatus(quoteId);
  const del = useDeleteAmendment(quoteId);
  const update = useUpdateAmendment(quoteId);
  const [confirm, setConfirmRaw] = React.useState<Confirm>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [editingHead, setEditingHead] = React.useState(false);
  const [title, setTitle] = React.useState(amendment.title);
  const [reason, setReason] = React.useState(amendment.reason ?? '');
  const [issuedOn, setIssuedOn] = React.useState(amendment.issued_on);
  const [acceptedOn, setAcceptedOn] = React.useState(() => toIsoDate());
  const [open, setOpen] = React.useState(defaultOpen);
  const setConfirm = (c: Confirm) => {
    setError(null);
    setConfirmRaw(c);
  };

  const status = amendment.status as AmendmentStatus;
  const draft = isAmendmentEditable(status);
  const total = amendment.total;
  const pending = setStatus.isPending || del.isPending;
  const negative = total < 0;
  const progressed = items.some((i) => i.pct > 0 || i.qty_purchased > 0 || i.qty_used > 0);

  function run() {
    setError(null);
    const done = () => setConfirm(null);
    const fail = (err: unknown) => setError(friendlyError(err));
    if (confirm === 'accept') setStatus.mutate({ id: amendment.id, status: 'accepted', accepted_on: acceptedOn }, { onSuccess: () => (toast.success('Avenant accepté : le marché est mis à jour.'), done()), onError: fail });
    if (confirm === 'reject') setStatus.mutate({ id: amendment.id, status: 'rejected' }, { onSuccess: done, onError: fail });
    if (confirm === 'void') setStatus.mutate({ id: amendment.id, status: 'void' }, { onSuccess: () => (toast.success('Avenant annulé.'), done()), onError: fail });
    if (confirm === 'delete') del.mutate(amendment.id, { onSuccess: done, onError: fail });
  }

  function saveHead(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return setError('Donnez un titre à l’avenant.');
    setError(null);
    update.mutate(
      { id: amendment.id, title: title.trim(), reason: reason.trim() || null, issued_on: issuedOn },
      { onSuccess: () => setEditingHead(false), onError: (err) => setError(friendlyError(err)) },
    );
  }

  return (
    <Card className={status === 'void' || status === 'rejected' ? 'space-y-3 opacity-80' : 'space-y-3'}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="break-words font-semibold">
            {amendment.number} · {amendment.title}
          </p>
          <p className="text-xs text-muted">
            {amendment.accepted_on ? `Accepté par le client le ${formatDate(amendment.accepted_on)}` : `Du ${formatDate(amendment.issued_on)}`}
            {amendment.reason && !editingHead ? ` · ${amendment.reason}` : ''}
          </p>
        </div>
        <Badge tone={TONE[status]} icon={AMENDMENT_STATUS_ICON[status]}>
          {AMENDMENT_STATUS_LABEL[status]}
        </Badge>
      </div>

      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className={negative ? 'text-xl font-semibold tabular-nums text-red-700 dark:text-red-300' : 'text-xl font-semibold tabular-nums'}>{formatMoney(total, currency)} TTC</p>
        <p className="text-xs text-muted tabular-nums">
          {formatMoney(amendment.subtotal, currency)} HT · TVA {formatMoney(amendment.tax_amount, currency)}
        </p>
      </div>

      {editingHead && draft ? (
        <form onSubmit={saveHead} className="grid gap-3 sm:grid-cols-2" noValidate>
          <Field label="Titre" htmlFor={`t-${amendment.id}`} className="sm:col-span-2">
            <Input id={`t-${amendment.id}`} value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label="Date de l’avenant" htmlFor={`d-${amendment.id}`}>
            <Input id={`d-${amendment.id}`} type="date" value={issuedOn} onChange={(e) => setIssuedOn(e.target.value)} />
          </Field>
          <Field label="Motif (facultatif)" htmlFor={`r-${amendment.id}`} className="sm:col-span-2">
            <textarea id={`r-${amendment.id}`} value={reason} rows={2} maxLength={2000} onChange={(e) => setReason(e.target.value)} className="block w-full rounded-xl border border-line bg-surface px-3 py-2 text-base text-ink sm:text-sm" />
          </Field>
          <div className="flex gap-2 sm:col-span-2">
            <Button type="submit" size="sm" loading={update.isPending}>
              Enregistrer
            </Button>
            <Button type="button" size="sm" variant="ghost" icon={X} onClick={() => setEditingHead(false)}>
              Annuler
            </Button>
          </div>
        </form>
      ) : null}
      {error && !confirm ? (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      ) : null}

      <div>
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="text-sm font-medium text-brand-700 underline underline-offset-2 dark:text-brand-300">
          {open ? 'Masquer les lignes' : `Voir les lignes (${items.length})`}
        </button>
      </div>

      {open ? (
        draft ? (
          <LinesEditor tenantId={tenantId} quoteId={quoteId} amendmentId={amendment.id} items={items} baseItems={baseItems} currency={currency} canWrite={canWrite} />
        ) : (
          <ul className="space-y-1.5">
            {items.map((it) => (
              <li key={it.id} className="flex items-start justify-between gap-3 text-sm">
                <span className="min-w-0 break-words">
                  <span className={it.sign === -1 ? 'mr-1.5 text-red-700 dark:text-red-300' : 'mr-1.5 text-emerald-700 dark:text-emerald-300'}>{AMENDMENT_SIGN_LABEL[it.sign === -1 ? '-1' : '1']}</span>
                  {it.label} <span className="text-muted">· {it.qty.toLocaleString('fr-FR', { maximumFractionDigits: 3 })} {it.unit}</span>
                </span>
                <span className="shrink-0 tabular-nums">{formatMoney(amendmentLineAmount({ qty: it.qty, unit_price: it.unit_price, sign: it.sign }), currency)}</span>
              </li>
            ))}
          </ul>
        )
      ) : null}

      <div className="flex flex-wrap gap-2">
        {draft && canWrite ? (
          <>
            <Button size="sm" icon={CheckCheck} disabled={items.length === 0} onClick={() => setConfirm('accept')}>
              Le client a accepté
            </Button>
            <Button size="sm" variant="secondary" icon={Pencil} onClick={() => (setError(null), setEditingHead((v) => !v))}>
              Titre et motif
            </Button>
            <Button size="sm" variant="ghost" icon={X} onClick={() => setConfirm('reject')}>
              Refusé par le client
            </Button>
            <Button size="sm" variant="ghost" icon={Trash2} onClick={() => setConfirm('delete')}>
              Supprimer
            </Button>
          </>
        ) : null}
        {status === 'rejected' && canWrite ? (
          <>
            <Button size="sm" variant="secondary" icon={RotateCw} loading={setStatus.isPending} onClick={() => setStatus.mutate({ id: amendment.id, status: 'draft' })}>
              Reprendre en brouillon
            </Button>
            {isAmendmentDeletable(status) ? (
              <Button size="sm" variant="ghost" icon={Trash2} onClick={() => setConfirm('delete')}>
                Supprimer
              </Button>
            ) : null}
          </>
        ) : null}
        {status === 'accepted' && canWrite ? (
          <Button size="sm" variant="ghost" icon={Ban} onClick={() => setConfirm('void')}>
            Annuler l’avenant
          </Button>
        ) : null}
        <Link href={`/devis/${quoteId}/avenants/${amendment.id}/print`} className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line px-3 text-sm font-medium hover:bg-black/5 sm:h-9 dark:hover:bg-white/5">
          <Printer className="size-4" aria-hidden /> Imprimer / PDF
        </Link>
        {draft && canWrite && items.length === 0 ? <p className="self-center text-xs text-muted">Ajoutez au moins une ligne pour pouvoir l’accepter.</p> : null}
      </div>

      <ConfirmDialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        onConfirm={run}
        loading={pending}
        error={error}
        tone={confirm === 'delete' ? 'danger' : 'warning'}
        title={
          confirm === 'accept'
            ? 'Le client a accepté cet avenant ?'
            : confirm === 'reject'
              ? 'Marquer cet avenant comme refusé ?'
              : confirm === 'void'
                ? 'Annuler cet avenant ?'
                : 'Supprimer cet avenant ?'
        }
        confirmLabel={confirm === 'accept' ? 'Confirmer l’accord' : confirm === 'reject' ? 'Marquer refusé' : confirm === 'void' ? 'Annuler l’avenant' : 'Supprimer l’avenant'}
        cancelLabel="Retour"
      >
        {confirm === 'accept' ? (
          <>
            <p>
              Le marché passe de <strong>devis + avenants acceptés</strong> à ce montant plus <strong className="tabular-nums">{formatMoney(total, currency)}</strong> TTC. L’avenant est ensuite figé.
            </p>
            <p className="text-muted">
              Le plafond de facturation suit le nouveau marché{invoiced ? ' (il ne peut pas descendre sous ce qui est déjà facturé)' : ''}. Les lignes en plus apparaissent dans le suivi du chantier.
            </p>
            <Field label="Date de l’accord du client" htmlFor={`a-${amendment.id}`}>
              <Input id={`a-${amendment.id}`} type="date" value={acceptedOn} max={toIsoDate()} min={amendment.issued_on} onChange={(e) => setAcceptedOn(e.target.value)} />
            </Field>
          </>
        ) : confirm === 'reject' ? (
          <p>L’avenant sort du marché. Vous pourrez le reprendre en brouillon si le client revient.</p>
        ) : confirm === 'void' ? (
          <>
            <p>
              <strong>{amendment.number}</strong> sort du marché ({formatMoney(total, currency)} TTC retiré) et ne pourra plus être rétabli.
            </p>
            {progressed ? (
              <p className="text-amber-700 dark:text-amber-300">
                Des travaux sont déjà enregistrés sur ses lignes : remettez d’abord leur avancement à 0 dans le suivi du chantier.
              </p>
            ) : (
              <p className="text-muted">Son numéro reste réservé, jamais réutilisé. Si le client l’a déjà reçu, prévenez-le.</p>
            )}
          </>
        ) : (
          <p>Cet avenant n’a pas été accepté : il disparaît avec ses lignes.</p>
        )}
      </ConfirmDialog>
    </Card>
  );
}
