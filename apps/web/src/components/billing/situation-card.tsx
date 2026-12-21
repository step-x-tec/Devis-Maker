'use client';

import * as React from 'react';
import { HardHat, Plus } from 'lucide-react';
import { Button, Card, Field, Input } from '@devispro/ui';
import { SITUATION_REASON, computeSituation, formatMoney, friendlyError, lastRetentionPct, nextSituationNumber } from '@devispro/core';
import { useAddInvoice, type InvoiceRow } from '@/lib/billing-queries';

const num = (s: string) => Number(s.replace(/\s/g, '').replace(',', '.'));

/**
 * Facture de situation : propose le montant des travaux EXÉCUTÉS (avancement du chantier) moins la retenue de garantie et moins ce qui est
 * déjà facturé. Crée une tranche « montant fixe » planifiée : on relit, puis on l'émet comme les autres. La base garde l'autorité du plafond.
 */
export function SituationCard({
  tenantId,
  userId,
  quoteId,
  currency,
  quoteTotal,
  invoices,
  progress,
}: {
  tenantId: string;
  userId: string;
  quoteId: string;
  currency: string;
  quoteTotal: number;
  invoices: InvoiceRow[];
  progress: { earnedHT: number; progressPct: number; tvaRate: number };
}) {
  const add = useAddInvoice(tenantId, userId, quoteId);
  const number = React.useMemo(() => nextSituationNumber(invoices), [invoices]);
  const [retention, setRetention] = React.useState(() => String(lastRetentionPct(invoices) || ''));
  const [due, setDue] = React.useState('');
  const [error, setError] = React.useState('');
  // Identifiant tiré une fois par saisie : un double clic ne crée pas deux situations
  const newId = React.useRef(crypto.randomUUID());

  const live = invoices.filter((i) => i.status !== 'void');
  // Le solde prévu « flotte » : il ne compte pas dans ce qui est déjà facturé
  const billed = live.filter((i) => !(i.status === 'planned' && i.mode === 'balance')).reduce((sum, i) => sum + Math.round(i.total * 100), 0) / 100;
  const position = invoices.reduce((m, i) => Math.max(m, i.position), 0) + 1;

  const result = computeSituation({
    earnedHT: progress.earnedHT,
    progressPct: progress.progressPct,
    tvaRate: progress.tvaRate,
    quoteTotal,
    retentionPct: retention.trim() === '' ? 0 : num(retention),
    billed,
    number,
    currency,
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!result.ok) return setError(SITUATION_REASON[result.reason]);
    setError('');
    const s = result.situation;
    add.mutate(
      { label: s.label, mode: 'fixed', pct: null, requested: s.amount, due_on: due || null, id: newId.current, position, notes: s.notes },
      {
        onSuccess: () => {
          newId.current = crypto.randomUUID();
          setDue('');
        },
        onError: (err) => setError(friendlyError(err)),
      },
    );
  }

  return (
    <Card id="facturer-avancement" className="scroll-mt-24 space-y-4">
      <div>
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <HardHat className="size-4 text-brand-600" aria-hidden /> Facturer l’avancement
        </h2>
        <p className="text-sm text-muted">
          Facture de situation n° {number} : les travaux déjà exécutés ({progress.progressPct.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} % du chantier), moins la retenue de garantie et ce qui est déjà facturé. Vous
          relisez avant d’émettre.
        </p>
      </div>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2" noValidate>
        <Field label="Retenue de garantie (%)" htmlFor="sit-ret" hint="Gardée par le client jusqu’à la réception. Laissez vide s’il n’y en a pas ; le solde la facture.">
          <Input id="sit-ret" inputMode="decimal" value={retention} onChange={(e) => setRetention(e.target.value)} placeholder="0" />
        </Field>
        <Field label="Échéance (facultatif)" htmlFor="sit-due">
          <Input id="sit-due" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        </Field>
        <div className="text-sm sm:col-span-2" aria-live="polite">
          {result.ok ? (
            <ul className="space-y-0.5 text-muted">
              <li>
                Travaux exécutés (TTC) : <span className="tabular-nums text-ink">{formatMoney(result.situation.worked, currency)}</span>
              </li>
              {result.situation.retention > 0 ? (
                <li>
                  Retenue de garantie : <span className="tabular-nums text-ink">− {formatMoney(result.situation.retention, currency)}</span>
                </li>
              ) : null}
              {result.situation.billed > 0 ? (
                <li>
                  Déjà facturé : <span className="tabular-nums text-ink">− {formatMoney(result.situation.billed, currency)}</span>
                </li>
              ) : null}
              <li>
                Cette situation : <strong className="tabular-nums text-ink">{formatMoney(result.situation.amount, currency)}</strong> TTC
              </li>
            </ul>
          ) : (
            <p className="text-muted">{SITUATION_REASON[result.reason]}</p>
          )}
        </div>
        {error ? (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400 sm:col-span-2">
            {error}
          </p>
        ) : null}
        <div className="sm:col-span-2">
          <Button type="submit" loading={add.isPending} disabled={!result.ok}>
            <Plus className="size-4" aria-hidden /> Prévoir la situation n° {number}
          </Button>
        </div>
      </form>
    </Card>
  );
}
