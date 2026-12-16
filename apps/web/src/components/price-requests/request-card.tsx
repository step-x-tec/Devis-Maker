'use client';

import * as React from 'react';
import { CheckCheck, Link2, Link2Off, Trash2 } from 'lucide-react';
import { Badge, Button, Card, Input, useToast } from '@devispro/ui';
import {
  PRICE_REQUEST_STATE_LABEL,
  applyMarkup,
  formatDate,
  formatMoney,
  friendlyError,
  parseMarkup,
  priceRequestState,
  type PriceRequestState,
} from '@devispro/core';
import {
  useApplyPriceRequest,
  useDeletePriceRequest,
  useRevokePriceRequest,
  useRotatePriceRequest,
  type PriceRequestLineRow,
  type PriceRequestRow,
} from '@/lib/price-request-queries';
import { ConfirmDialog } from '../confirm-dialog';
import type { ShareInfo } from './share-link-dialog';
import { PRICE_REQUEST_STATE_ICON } from '@/lib/icons';

type Confirm = 'apply' | 'revoke' | 'rotate' | 'delete' | null;

const TONE: Record<PriceRequestState, 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'brand'> = {
  open: 'info',
  expired: 'warning',
  submitted: 'brand',
  applied: 'success',
  revoked: 'neutral',
};

/** Une demande : en attente → réponse reçue → prix appliqués au devis (ou révoquée / expirée). */
export function RequestCard({
  request,
  lines,
  currentPrices,
  currency,
  quoteId,
  canWrite,
  onShare,
}: {
  request: PriceRequestRow;
  lines: PriceRequestLineRow[];
  currentPrices: ReadonlyMap<string, number>;
  currency: string;
  quoteId: string;
  canWrite: boolean;
  onShare: (info: ShareInfo) => void;
}) {
  const toast = useToast();
  const apply = useApplyPriceRequest(quoteId);
  const revoke = useRevokePriceRequest(quoteId);
  const rotate = useRotatePriceRequest(quoteId);
  const del = useDeletePriceRequest(quoteId);
  const [confirm, setConfirmRaw] = React.useState<Confirm>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [markup, setMarkup] = React.useState(String(request.markup_pct));
  const setConfirm = (c: Confirm) => {
    setError(null);
    setMarkup(String(request.markup_pct));
    setConfirmRaw(c);
  };

  const state = priceRequestState(request);
  const priced = lines.filter((l) => l.supplier_price !== null);
  const m = parseMarkup(markup);
  const pending = apply.isPending || revoke.isPending || rotate.isPending || del.isPending;

  function run() {
    setError(null);
    const fail = (err: unknown) => setError(friendlyError(err));
    const done = () => setConfirm(null);
    if (confirm === 'apply') {
      if (m === null) return setError('Marge de 0 à 1000 %, 2 décimales au plus.');
      apply.mutate({ id: request.id, markup: m }, { onSuccess: (n) => (toast.success(`${n} ligne${n > 1 ? 's' : ''} du devis mise${n > 1 ? 's' : ''} à jour.`), done()), onError: fail });
    }
    if (confirm === 'revoke') revoke.mutate(request.id, { onSuccess: () => (toast.success('Demande révoquée : le lien ne fonctionne plus.'), done()), onError: fail });
    if (confirm === 'delete') del.mutate(request.id, { onSuccess: done, onError: fail });
    if (confirm === 'rotate')
      rotate.mutate(
        { id: request.id, days: 14 },
        {
          onSuccess: (token) => {
            done();
            onShare({ token, supplier: request.supplier_name, title: request.title, expiresAt: new Date(Date.now() + 14 * 86_400_000).toISOString() });
          },
          onError: fail,
        },
      );
  }

  const showTable = state === 'submitted' || state === 'applied';

  return (
    <Card className={state === 'revoked' ? 'space-y-3 opacity-60' : 'space-y-3'}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="break-words font-semibold">{request.supplier_name}</p>
          <p className="break-words text-sm text-muted">{request.title}</p>
          <p className="text-xs text-muted">
            {lines.length} ligne{lines.length > 1 ? 's' : ''} · créée le {formatDate(request.created_at)}
            {state === 'open' ? ` · lien valable jusqu'au ${formatDate(request.expires_at)}` : ''}
            {state === 'expired' ? ` · expiré le ${formatDate(request.expires_at)}` : ''}
          </p>
        </div>
        <Badge tone={TONE[state]} icon={PRICE_REQUEST_STATE_ICON[state]}>{PRICE_REQUEST_STATE_LABEL[state]}</Badge>
      </div>

      {showTable ? (
        <>
          <p className="text-sm text-muted">
            Réponse de <strong className="text-ink">{request.responder_name}</strong> le {formatDate(request.submitted_at ?? request.updated_at)}
            {request.offer_valid_until ? ` · offre valable jusqu'au ${formatDate(request.offer_valid_until)}` : ''}.
            {request.responder_comment ? <span className="mt-1 block whitespace-pre-line text-ink">« {request.responder_comment} »</span> : null}
          </p>
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full min-w-[34rem] text-sm">
              <thead className="bg-black/5 text-left text-xs text-muted dark:bg-white/5">
                <tr>
                  <th className="px-3 py-2 font-medium">Ligne</th>
                  <th className="px-3 py-2 text-right font-medium">Qté</th>
                  <th className="px-3 py-2 text-right font-medium">Votre prix</th>
                  <th className="px-3 py-2 text-right font-medium">Prix reçu</th>
                  <th className="px-3 py-2 text-right font-medium">Avec marge</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {lines.map((l) => {
                  const mine = l.item_id ? currentPrices.get(l.item_id) : undefined;
                  const margin = state === 'applied' ? request.markup_pct : (m ?? request.markup_pct);
                  return (
                    <tr key={l.id}>
                      <td className="px-3 py-2">
                        <span className="break-words">{l.label}</span>
                        {l.supplier_note ? <span className="block text-xs text-muted">{l.supplier_note}</span> : null}
                        {l.item_id === null ? <span className="block text-xs text-amber-700 dark:text-amber-300">Ligne supprimée du devis</span> : null}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                        {l.qty} {l.unit}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-muted">{mine !== undefined && mine > 0 ? formatMoney(mine, currency) : '—'}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{l.supplier_price !== null ? formatMoney(l.supplier_price, currency) : <span className="text-muted">pas de prix</span>}</td>
                      <td className="px-3 py-2 text-right font-medium tabular-nums">{l.supplier_price !== null ? formatMoney(applyMarkup(l.supplier_price, margin), currency) : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {state === 'applied' ? (
            <p className="text-sm text-muted">
              Appliqué le {formatDate(request.applied_at ?? request.updated_at)} avec {request.markup_pct} % de marge.
            </p>
          ) : null}
        </>
      ) : request.note ? (
        <p className="whitespace-pre-line text-sm text-muted">{request.note}</p>
      ) : null}

      {canWrite ? (
        <div className="flex flex-wrap gap-2">
          {state === 'submitted' ? (
            <Button icon={CheckCheck} size="sm" onClick={() => setConfirm('apply')} disabled={priced.length === 0}>
              Appliquer les prix au devis
            </Button>
          ) : null}
          {state === 'open' || state === 'expired' ? (
            <Button size="sm" variant={state === 'expired' ? 'primary' : 'secondary'} onClick={() => setConfirm('rotate')}>
              <Link2 className="size-4" aria-hidden /> {state === 'expired' ? 'Nouveau lien (prolonger)' : 'Nouveau lien'}
            </Button>
          ) : null}
          {state === 'open' ? (
            <Button icon={Link2Off} size="sm" variant="ghost" onClick={() => setConfirm('revoke')}>
              Révoquer le lien
            </Button>
          ) : null}
          <Button size="sm" variant="ghost" onClick={() => setConfirm('delete')}>
            <Trash2 className="size-4" aria-hidden /> Supprimer
          </Button>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        onConfirm={run}
        loading={pending}
        error={error}
        tone={confirm === 'apply' || confirm === 'rotate' ? 'warning' : 'danger'}
        title={
          confirm === 'apply'
            ? 'Appliquer ces prix au devis ?'
            : confirm === 'rotate'
              ? 'Générer un nouveau lien ?'
              : confirm === 'revoke'
                ? 'Révoquer ce lien ?'
                : 'Supprimer cette demande de prix ?'
        }
        confirmLabel={confirm === 'apply' ? 'Appliquer les prix' : confirm === 'rotate' ? 'Générer le lien' : confirm === 'revoke' ? 'Révoquer le lien' : 'Supprimer la demande'}
        cancelLabel="Retour"
      >
        {confirm === 'apply' ? (
          <>
            <p>
              {priced.length} ligne{priced.length > 1 ? 's' : ''} du devis prendr{priced.length > 1 ? 'ont' : 'a'} le prix du fournisseur, marge comprise. Vos prix actuels de ces lignes seront remplacés (les sous-détails de prix aussi) et les totaux recalculés.
            </p>
            <label className="mt-2 block text-sm">
              Marge ajoutée au prix du fournisseur (%)
              <Input inputMode="decimal" value={markup} onChange={(e) => setMarkup(e.target.value)} className="mt-1 w-32" aria-label="Marge en pourcentage" />
            </label>
            <p className="text-muted">Les prix « avec marge » du tableau se mettent à jour pendant la saisie. Ne s'applique qu'une fois ; un devis accepté reste verrouillé.</p>
          </>
        ) : confirm === 'rotate' ? (
          <>
            <p>Un nouveau lien, valable 14 jours, sera créé. <strong>L'ancien cessera de fonctionner</strong> : si {request.supplier_name} l'a déjà ouvert, il devra utiliser le nouveau.</p>
          </>
        ) : confirm === 'revoke' ? (
          <p>{request.supplier_name} ne pourra plus répondre avec ce lien. Cette action ne se rattrape pas ; vous pourrez créer une nouvelle demande.</p>
        ) : (
          <>
            <p>
              La demande à <strong>{request.supplier_name}</strong> et les prix reçus seront supprimés. Le lien cessera de fonctionner.
            </p>
            {state === 'submitted' ? <p className="text-muted">Les prix reçus n'ont pas encore été appliqués au devis.</p> : null}
          </>
        )}
      </ConfirmDialog>
    </Card>
  );
}
