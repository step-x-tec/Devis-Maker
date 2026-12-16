'use client';

import * as React from 'react';
import { AlertTriangle, CloudUpload, Eye, RotateCw, TriangleAlert, Undo2, WifiOff } from 'lucide-react';
import { Button, Dialog } from '@devispro/ui';
import { ConfirmDialog } from '../confirm-dialog';
import { discardOp, flushOutbox, retryOp, useOutbox, type OutboxOp } from '@/lib/outbox';
import { useQueryClient } from '@tanstack/react-query';
import { useOnline } from './use-online';

const bar = 'no-print sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-20 mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border px-3 py-2 text-sm font-medium lg:top-3';

/**
 * État de la connexion et des envois, toujours honnête :
 *  - hors connexion (avec le nombre de modifications gardées sur l'appareil) ;
 *  - envoi en cours ;
 *  - modifications refusées par le serveur, à traiter.
 */
export function OfflineBanner() {
  const online = useOnline();
  const { pending, failed, flushing, ops } = useOutbox();
  const qc = useQueryClient();
  const [open, setOpen] = React.useState(false);

  const failedOps = ops.filter((o) => o.status === 'failed');

  return (
    <>
      {!online && (
        <div role="status" className={`${bar} border-amber-600/40 bg-amber-500/15 text-amber-900 dark:text-amber-200`}>
          <WifiOff className="size-4 shrink-0" aria-hidden />
          <span>
            Hors connexion — vos données sont celles de cet appareil.
            {pending > 0 && ` ${pending} modification${pending > 1 ? 's seront envoyées' : ' sera envoyée'} au retour du réseau.`}
          </span>
        </div>
      )}
      {online && pending > 0 && (
        <div role="status" className={`${bar} border-line bg-surface text-ink`}>
          <CloudUpload className={`size-4 shrink-0 ${flushing ? 'animate-pulse text-brand-600' : 'text-muted'}`} aria-hidden />
          <span>{flushing ? 'Envoi' : 'En attente d’envoi'} : {pending} modification{pending > 1 ? 's' : ''}</span>
          {!flushing && (
            <Button icon={RotateCw} size="sm" variant="secondary" onClick={() => void flushOutbox({ onDone: (n) => n > 0 && void qc.invalidateQueries() })}>
              Réessayer maintenant
            </Button>
          )}
        </div>
      )}
      {failed > 0 && (
        <div role="alert" className={`${bar} border-red-700/40 bg-red-600/10 text-red-900 dark:text-red-200`}>
          <AlertTriangle className="size-4 shrink-0" aria-hidden />
          <span>
            {failed} modification{failed > 1 ? 's n’ont' : ' n’a'} pas pu être enregistrée{failed > 1 ? 's' : ''}.
          </span>
          <Button icon={Eye} size="sm" variant="secondary" onClick={() => setOpen(true)}>
            Voir
          </Button>
        </div>
      )}
      <Dialog open={open && failed > 0} onClose={() => setOpen(false)} icon={TriangleAlert} title="Modifications refusées">
        <p className="mb-3 text-sm text-muted">
          Le serveur a refusé ces modifications (droits insuffisants, devis déjà accepté…). Elles ne sont pas perdues tant que vous ne les abandonnez pas.
        </p>
        <ul className="space-y-2">
          {failedOps.map((o) => (
            <FailedRow key={o.key} op={o} onDone={() => void qc.invalidateQueries()} />
          ))}
        </ul>
      </Dialog>
    </>
  );
}

function FailedRow({ op, onDone }: { op: OutboxOp; onDone: () => void }) {
  const [ask, setAsk] = React.useState(false);
  return (
    <li className="border border-line p-3">
      <p className="text-sm font-semibold">{op.label}</p>
      <p className="mb-2 text-sm text-red-700 dark:text-red-300">{op.error}</p>
      <div className="flex gap-2">
        <Button icon={RotateCw} size="sm" variant="secondary" onClick={() => void retryOp(op.key)}>
          Réessayer
        </Button>
        <Button icon={Undo2} size="sm" variant="secondary" onClick={() => setAsk(true)}>
          Abandonner
        </Button>
      </div>
      <ConfirmDialog
        open={ask}
        onClose={() => setAsk(false)}
        title="Abandonner cette modification ?"
        confirmLabel="Abandonner"
        cancelLabel="Garder"
        onConfirm={() => {
          setAsk(false);
          void discardOp(op.key).then(onDone);
        }}
      >
        <p>
          <strong>{op.label}</strong> ne sera jamais envoyée au serveur.
        </p>
        <p className="text-muted">La modification est supprimée de cet appareil. Pour la refaire, il faudra la saisir de nouveau.</p>
      </ConfirmDialog>
    </li>
  );
}
