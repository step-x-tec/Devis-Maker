'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRightLeft, Ban, FileCheck2, Printer, Trash2 } from 'lucide-react';
import { Badge, Button, Card, useToast } from '@devispro/ui';
import { PROFORMA_STATUS_LABEL, formatDate, formatMoney, friendlyError, type ProformaStatus } from '@devispro/core';
import { useConvertProforma, useDeleteProforma, useSetProformaStatus, useUpdateProforma, type ProformaRow } from '@/lib/proforma-queries';
import { ConfirmDialog } from '../confirm-dialog';
import { PROFORMA_STATUS_ICON } from '@/lib/icons';

type Confirm = 'issue' | 'void' | 'delete' | 'convert' | null;

const TONE: Record<ProformaStatus, 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'brand'> = {
  draft: 'neutral',
  issued: 'info',
  converted: 'success',
  void: 'neutral',
};

/** Une pro forma : brouillon (modifiable) → émise (figée, numérotée) → convertie en facture ou annulée. */
export function ProformaCard({
  proforma,
  currency,
  quoteId,
  quoteAccepted,
  canWrite,
}: {
  proforma: ProformaRow;
  currency: string;
  quoteId: string;
  quoteAccepted: boolean;
  canWrite: boolean;
}) {
  const toast = useToast();
  const setStatus = useSetProformaStatus(quoteId);
  const del = useDeleteProforma(quoteId);
  const update = useUpdateProforma(quoteId);
  const convert = useConvertProforma(quoteId);
  const [confirm, setConfirmRaw] = React.useState<Confirm>(null);
  const [error, setError] = React.useState<string | null>(null);
  const setConfirm = (c: Confirm) => {
    setError(null);
    setConfirmRaw(c);
  };
  // Identifiant de la facture tiré une fois par ouverture de la confirmation : un double clic ne crée pas deux factures
  const invoiceId = React.useRef(crypto.randomUUID());

  const status = proforma.status as ProformaStatus;
  const draft = status === 'draft';
  const issued = status === 'issued';
  const title = proforma.number ?? 'Brouillon de pro forma';
  const pending = setStatus.isPending || del.isPending || convert.isPending;

  function run() {
    setError(null);
    const done = () => setConfirm(null);
    const fail = (err: unknown) => setError(friendlyError(err));
    if (confirm === 'issue') setStatus.mutate({ id: proforma.id, status: 'issued' }, { onSuccess: () => (toast.success('Pro forma émise.'), done()), onError: fail });
    if (confirm === 'void') setStatus.mutate({ id: proforma.id, status: 'void' }, { onSuccess: () => (toast.success('Pro forma annulée.'), done()), onError: fail });
    if (confirm === 'delete') del.mutate(proforma.id, { onSuccess: done, onError: fail });
    if (confirm === 'convert')
      convert.mutate(
        { id: proforma.id, invoiceId: invoiceId.current },
        {
          onSuccess: () => {
            invoiceId.current = crypto.randomUUID();
            toast.success('Paiement prévu créé : émettez-le depuis la facturation.');
            done();
          },
          onError: fail,
        },
      );
  }

  return (
    <Card className={status === 'void' ? 'space-y-3 opacity-60' : 'space-y-3'}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="break-words font-semibold">{title}</p>
          <p className="text-xs text-muted">
            {proforma.issued_on ? `Émise le ${formatDate(proforma.issued_on)}` : `Créée le ${formatDate(proforma.created_at)}`}
            {proforma.valid_until && !draft ? ` · valable jusqu'au ${formatDate(proforma.valid_until)}` : ''}
          </p>
        </div>
        <Badge tone={TONE[status]} icon={PROFORMA_STATUS_ICON[status]}>{PROFORMA_STATUS_LABEL[status]}</Badge>
      </div>

      {proforma.total !== null ? (
        <p className="text-xl font-semibold tabular-nums">{formatMoney(proforma.total, currency)}</p>
      ) : (
        <p className="text-sm text-muted">Le montant sera figé à l'émission, d'après le devis à ce moment-là.</p>
      )}

      {draft ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs text-muted">
            Valable jusqu'au
            <input
              type="date"
              defaultValue={proforma.valid_until ?? ''}
              key={`${proforma.id}-v-${proforma.valid_until ?? ''}`}
              disabled={!canWrite}
              onBlur={(e) => {
                const v = e.target.value || null;
                if (v !== proforma.valid_until) update.mutate({ id: proforma.id, patch: { valid_until: v } }, { onError: (err) => toast.error(friendlyError(err)) });
              }}
              className="block h-11 w-full rounded-xl border border-line bg-surface px-2 text-base text-ink sm:h-9 sm:rounded-lg sm:text-sm"
            />
          </label>
          <label className="space-y-1 text-xs text-muted sm:col-span-2">
            Note affichée sur le document
            <textarea
              defaultValue={proforma.notes ?? ''}
              key={`${proforma.id}-n-${proforma.notes ?? ''}`}
              disabled={!canWrite}
              rows={2}
              maxLength={1000}
              onBlur={(e) => {
                const v = e.target.value.trim() || null;
                if (v !== proforma.notes) update.mutate({ id: proforma.id, patch: { notes: v } }, { onError: (err) => toast.error(friendlyError(err)) });
              }}
              className="block w-full rounded-xl border border-line bg-surface px-3 py-2 text-base text-ink sm:text-sm"
            />
          </label>
        </div>
      ) : proforma.notes ? (
        <p className="whitespace-pre-line text-sm text-muted">{proforma.notes}</p>
      ) : null}

      {status === 'converted' ? (
        <p className="text-sm">
          Convertie en facture.{' '}
          <Link href={`/devis/${quoteId}/facturation`} className="font-medium text-brand-700 underline dark:text-brand-300">
            Voir la facturation
          </Link>
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {draft && canWrite ? (
          <>
            <Button icon={FileCheck2} size="sm" onClick={() => setConfirm('issue')}>
              Émettre la pro forma
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirm('delete')}>
              <Trash2 className="size-4" aria-hidden /> Supprimer
            </Button>
          </>
        ) : null}
        {!draft ? (
          <Link href={`/proformas/${proforma.id}/print`} className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line px-3 text-sm font-medium hover:bg-black/5 sm:h-9 dark:hover:bg-white/5">
            <Printer className="size-4" aria-hidden /> Imprimer / PDF
          </Link>
        ) : null}
        {issued && canWrite ? (
          <>
            {quoteAccepted ? (
              <Button size="sm" onClick={() => setConfirm('convert')}>
                <ArrowRightLeft className="size-4" aria-hidden /> Convertir en facture
              </Button>
            ) : (
              <p className="self-center text-xs text-muted">Quand le devis sera accepté, vous pourrez la convertir en facture.</p>
            )}
            <Button icon={Ban} size="sm" variant="ghost" onClick={() => setConfirm('void')}>
              Annuler la pro forma
            </Button>
          </>
        ) : null}
      </div>

      <ConfirmDialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        onConfirm={run}
        loading={pending}
        error={error}
        tone={confirm === 'issue' || confirm === 'convert' ? 'warning' : 'danger'}
        title={
          confirm === 'issue'
            ? 'Émettre cette pro forma ?'
            : confirm === 'convert'
              ? 'Convertir cette pro forma en facture ?'
              : confirm === 'void'
                ? 'Annuler cette pro forma ?'
                : 'Supprimer ce brouillon ?'
        }
        confirmLabel={confirm === 'issue' ? 'Émettre la pro forma' : confirm === 'convert' ? 'Créer le paiement à facturer' : confirm === 'void' ? 'Annuler la pro forma' : 'Supprimer le brouillon'}
        cancelLabel="Retour"
      >
        {confirm === 'issue' ? (
          <>
            <p>Un numéro lui est attribué. Les lignes, les prix, vos coordonnées et celles du client sont figés tels qu'ils sont maintenant.</p>
            <p className="text-muted">Si vous modifiez le devis ensuite, cette pro forma ne changera pas : annulez-la et émettez-en une nouvelle.</p>
          </>
        ) : confirm === 'convert' ? (
          <>
            <p>
              Un paiement à facturer de <strong className="tabular-nums">{formatMoney(proforma.total ?? 0, currency)}</strong> sera créé dans la facturation du devis, sans être émis.
            </p>
            <p className="text-muted">Vous l'émettrez vous-même depuis la facturation. La pro forma passe en « convertie ».</p>
          </>
        ) : confirm === 'void' ? (
          <>
            <p>
              La pro forma <strong>{title}</strong> sera annulée et ne pourra plus être rétablie.
            </p>
            <p className="text-muted">Son numéro reste réservé, jamais réutilisé. Si le client l'a déjà reçue, prévenez-le.</p>
          </>
        ) : (
          <p>Ce brouillon n'a pas été émis : il disparaît.</p>
        )}
      </ConfirmDialog>
    </Card>
  );
}
