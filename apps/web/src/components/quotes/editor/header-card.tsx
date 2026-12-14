import * as React from 'react';
import { Card, Field, Input, Select, Textarea } from '@devispro/ui';
import { QUOTE_STATUS_LABEL, type QuoteStatus } from '@devispro/core';
import type { ClientRow } from '@/lib/queries';
import { ConfirmDialog } from '../../confirm-dialog';
import { ClientPicker } from '../../clients/client-picker';
import type { Head } from './types';

/** Carte « en-tête » : titre, client, statut, TVA, remise, validité, notes. Présentationnelle : l'état vit dans l'éditeur. */
export function HeaderCard({
  head,
  clients,
  canWrite,
  editable,
  locked,
  hasProject,
  onField,
  onBlur,
  statusRequest,
  onStatusRequestDone,
}: {
  head: Head;
  clients: ClientRow[];
  canWrite: boolean;
  editable: boolean;
  locked: boolean;
  /** Un chantier existe : le devis doit rester « accepté » (sinon le serveur refuse le changement). */
  hasProject: boolean;
  onField: <K extends keyof Head>(key: K, value: Head[K], immediate?: boolean) => void;
  onBlur: () => void;
  /** Demande venue d'ailleurs (bouton « Étape suivante ») : passe par la même confirmation que le choix du statut. */
  statusRequest?: QuoteStatus | null;
  onStatusRequestDone?: () => void;
}) {
  // Accepter un devis le verrouille ; le rouvrir demande aussi de réfléchir (le client a pu déjà s'engager dessus)
  const [pendingStatus, setPendingStatus] = React.useState<QuoteStatus | null>(null);
  const changeStatus = (next: QuoteStatus) => {
    if (next === head.status) return;
    if (next === 'accepted' || head.status === 'accepted') setPendingStatus(next);
    else onField('status', next, true);
  };
  React.useEffect(() => {
    if (!statusRequest) return;
    changeStatus(statusRequest);
    onStatusRequestDone?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusRequest]);
  return (
    <Card className="mb-4 space-y-3">
      <Field label="Titre" htmlFor="title">
        <Input id="title" value={head.title} disabled={!canWrite} onChange={(e) => onField('title', e.target.value)} onBlur={onBlur} aria-invalid={head.title.trim() === ''} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Client" htmlFor="client" className="col-span-2 sm:col-span-1">
          <ClientPicker id="client" value={head.client_id} clients={clients} disabled={!canWrite || locked} onChange={(v) => onField('client_id', v, true)} />
        </Field>
        <Field label="Statut" htmlFor="status" className="col-span-2 sm:col-span-1" hint={hasProject ? 'Un chantier est lié à ce devis : supprimez-le d’abord pour changer le statut.' : undefined}>
          <Select id="status" value={head.status} disabled={!canWrite || hasProject} onChange={(e) => changeStatus(e.target.value as QuoteStatus)}>
            {(Object.keys(QUOTE_STATUS_LABEL) as QuoteStatus[]).map((s) => (
              <option key={s} value={s}>
                {QUOTE_STATUS_LABEL[s]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="TVA (%)" htmlFor="tva">
          <Input id="tva" inputMode="decimal" value={head.tva_rate} disabled={!editable} onChange={(e) => onField('tva_rate', e.target.value)} />
        </Field>
        <Field label="Remise (%)" htmlFor="discount">
          <Input id="discount" inputMode="decimal" value={head.discount_pct} disabled={!editable} onChange={(e) => onField('discount_pct', e.target.value)} />
        </Field>
        <Field label="Valable jusqu'au" htmlFor="valid" className="col-span-2 sm:col-span-1">
          <Input id="valid" type="date" value={head.valid_until} disabled={!canWrite} onChange={(e) => onField('valid_until', e.target.value, true)} />
        </Field>
      </div>
      <Field label="Notes (conditions, délais…)" htmlFor="notes">
        <Textarea id="notes" rows={3} value={head.notes} disabled={!canWrite} onChange={(e) => onField('notes', e.target.value)} onBlur={onBlur} />
      </Field>
      <ConfirmDialog
        open={pendingStatus !== null}
        onClose={() => setPendingStatus(null)}
        tone="warning"
        title={pendingStatus === 'accepted' ? 'Marquer ce devis comme accepté ?' : 'Rouvrir ce devis accepté ?'}
        confirmLabel={pendingStatus === 'accepted' ? 'Accepter le devis' : `Passer en « ${pendingStatus ? QUOTE_STATUS_LABEL[pendingStatus] : ''} »`}
        cancelLabel="Retour"
        onConfirm={() => {
          if (pendingStatus) onField('status', pendingStatus, true);
          setPendingStatus(null);
        }}
      >
        {pendingStatus === 'accepted' ? (
          <>
            <p>Le devis devient la référence du contrat : le client, la TVA, la remise, la devise et les lignes ne pourront plus être modifiés.</p>
            <p className="text-muted">Vous pourrez ensuite démarrer un chantier et planifier des factures.</p>
          </>
        ) : (
          <>
            <p>Le devis redevient modifiable. Si le client l’a déjà accepté, ses montants ne doivent plus changer sans son accord.</p>
            <p className="text-muted">Impossible tant qu’un chantier ou une facture non annulée existe sur ce devis.</p>
          </>
        )}
      </ConfirmDialog>
    </Card>
  );
}
