import { Card, Field, Input, Select, Textarea } from '@devispro/ui';
import { QUOTE_STATUS_LABEL, type QuoteStatus } from '@devispro/core';
import type { ClientRow } from '@/lib/queries';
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
}) {
  return (
    <Card className="mb-4 space-y-3">
      <Field label="Titre" htmlFor="title">
        <Input id="title" value={head.title} disabled={!canWrite} onChange={(e) => onField('title', e.target.value)} onBlur={onBlur} aria-invalid={head.title.trim() === ''} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Client" htmlFor="client" className="col-span-2 sm:col-span-1">
          <Select id="client" value={head.client_id} disabled={!canWrite || locked} onChange={(e) => onField('client_id', e.target.value, true)}>
            <option value="">— Sans client —</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Statut" htmlFor="status" className="col-span-2 sm:col-span-1" hint={hasProject ? 'Un chantier est lié à ce devis : supprimez-le d’abord pour changer le statut.' : undefined}>
          <Select id="status" value={head.status} disabled={!canWrite || hasProject} onChange={(e) => onField('status', e.target.value as QuoteStatus, true)}>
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
    </Card>
  );
}
