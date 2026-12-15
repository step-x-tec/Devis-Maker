'use client';

import * as React from 'react';
import { ChevronDown, StickyNote } from 'lucide-react';
import { Card, Progress, cn } from '@devispro/ui';
import { clampPct, formatMoney, pctFromQuantity, progressMode, stockStatus } from '@devispro/core';
import type { QuoteItemRow } from '@/lib/queries';
import type { ProgressRow } from '@/lib/project-queries';
import type { PhaseRow, ProgressFields, StepRow } from '@/lib/progress-queries';
import { LineDetails, QtyField, StockNotes } from './line-details';
import { LineSteps } from './line-steps';

export interface StepHandlers {
  add: (itemId: string, label: string, position: number) => void;
  toggle: (s: StepRow) => void;
  rename: (s: StepRow, label: string) => void;
  remove: (s: StepRow) => void;
}

const num = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 3 });

/** Une ligne du chantier : % en un geste (raccourcis choisis ou étapes), détails repliables. */
export function ProgressLine({
  item,
  row,
  steps,
  phases,
  amount,
  currency,
  quickPcts,
  canWrite,
  onSetPct,
  onFields,
  stepHandlers,
}: {
  item: QuoteItemRow;
  row: ProgressRow;
  steps: StepRow[];
  phases: PhaseRow[];
  amount: number;
  currency: string;
  quickPcts: readonly number[];
  canWrite: boolean;
  onSetPct: (itemId: string, pct: number) => void;
  onFields: (itemId: string, fields: ProgressFields, label: string) => void;
  stepHandlers: StepHandlers;
}) {
  const [open, setOpen] = React.useState(false);
  const panelId = `line-${item.id}`;
  const pct = Number(row.pct);
  const fromSteps = steps.length > 0;
  const isLabor = item.kind === 'labor';
  const planned = item.pct != null ? null : Number(item.qty);
  const showSupplies = !isLabor && planned !== null;
  const bought = Number(row.qty_purchased);
  const used = Number(row.qty_used);
  const doneSteps = steps.filter((s) => s.done).length;
  const mode = progressMode({ hasSteps: fromSteps, isPctLabor: item.pct != null, plannedQty: Number(item.qty) });
  const byQuantity = mode === 'quantity';
  const stock = byQuantity && !isLabor && planned !== null ? stockStatus(planned, bought, used) : null;

  const detailsToggle = (
    <button
      type="button"
      onClick={() => setOpen((o) => !o)}
      aria-expanded={open}
      aria-controls={panelId}
      className="ml-auto inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-left text-sm font-medium text-brand-700 hover:bg-black/5 dark:text-brand-300 dark:hover:bg-white/10"
    >
      <ChevronDown aria-hidden className={cn('size-4 shrink-0 transition-transform', open && 'rotate-180')} />
      <span>Détails</span>
      <span className="flex min-w-0 items-center gap-x-2 text-xs font-normal text-muted">
        {steps.length > 0 ? (
          <span>
            {doneSteps}/{steps.length} étape{steps.length > 1 ? 's' : ''}
          </span>
        ) : null}
        {showSupplies && !byQuantity && (bought > 0 || used > 0) ? (
          <span>
            {item.client_supplied ? 'reçu' : 'acheté'} {num(bought)} · utilisé {num(used)} {item.unit}
          </span>
        ) : null}
        {row.note ? <StickyNote aria-label="Note enregistrée" className="size-3.5" /> : null}
        {row.done_on ? <span>fait le {new Date(`${row.done_on}T00:00:00`).toLocaleDateString('fr-FR')}</span> : null}
      </span>
    </button>
  );

  return (
    <Card className="space-y-1.5 p-3 sm:p-3">
      {/* Désignation, quantités (si le % se calcule seul) et avancement sur une même ligne dès que la place le permet */}
      <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
        <div className="order-1 min-w-0 flex-1 basis-40">
          <p className="font-medium leading-snug">{item.label}</p>
          <p className="mt-0.5 text-xs text-muted">
            {isLabor ? "Main d'œuvre · " : ''}
            {item.pct != null ? `${Number(item.pct).toLocaleString('fr-FR')} % des articles` : `${num(Number(item.qty))} ${item.unit}`} · {formatMoney(amount, currency)}
          </p>
          <div className="mt-1.5">
            <Progress value={pct} label={`Avancement : ${item.label}`} />
          </div>
        </div>
        {byQuantity ? (
          <div className="order-3 grid basis-full grid-cols-2 gap-2 sm:order-2 sm:w-72 sm:basis-auto">
            {isLabor ? null : (
              <QtyField
                id={`${panelId}-bought`}
                label={`${item.client_supplied ? 'Reçu du client' : 'Acheté'} (${item.unit})`}
                value={bought}
                disabled={!canWrite}
                onCommit={(n) => onFields(item.id, { qty_purchased: n }, item.client_supplied ? 'Quantité reçue du client' : 'Quantité achetée')}
              />
            )}
            <QtyField
              id={`${panelId}-used`}
              label={`${isLabor ? 'Fait' : 'Utilisé'} (${item.unit})`}
              value={used}
              disabled={!canWrite}
              onCommit={(n) => onFields(item.id, { qty_used: n, pct: pctFromQuantity(Number(item.qty), n) }, isLabor ? 'Quantité faite' : 'Quantité utilisée')}
            />
          </div>
        ) : null}
        <p className={cn('order-2 w-16 shrink-0 pb-1 text-right text-base font-semibold tabular-nums sm:order-3', pct >= 100 && 'text-emerald-600 dark:text-emerald-400')}>{pct.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} %</p>
      </div>

      {byQuantity ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {stock && planned !== null ? <StockNotes lead={`Prévu : ${num(planned)} ${item.unit} · % = ${isLabor ? 'fait' : 'utilisé'} ÷ prévu`} stock={stock} unit={item.unit} purchased={bought} planned={planned} /> : <p className="text-xs text-muted">Prévu : {num(Number(item.qty))} {item.unit} · % = {isLabor ? 'fait' : 'utilisé'} ÷ prévu</p>}
          {detailsToggle}
        </div>
      ) : null}

      {canWrite && mode === 'manual' ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {quickPcts.map((step) => (
            <button
              key={step}
              type="button"
              onClick={() => onSetPct(item.id, step)}
              aria-pressed={pct === step}
              aria-label={step === 100 ? `${item.label} : terminé (100 %)` : `${item.label} : ${step} %`}
              className={cn(
                'h-9 min-w-11 rounded-lg border px-2.5 text-sm font-medium tabular-nums transition-colors',
                pct === step ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-surface text-ink hover:bg-black/5 dark:hover:bg-white/5',
              )}
            >
              {step === 100 ? 'Fait' : `${step} %`}
            </button>
          ))}
          <label className="ml-1 inline-flex items-center gap-1.5 text-xs text-muted">
            Autre
            <input
              // `key` : l'affichage suit la valeur enregistrée quand on utilise les boutons
              key={pct}
              type="text"
              inputMode="decimal"
              defaultValue={String(pct)}
              aria-label={`Avancement libre de ${item.label} en %`}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              onBlur={(e) => {
                const n = Number(e.currentTarget.value.replace(',', '.'));
                if (e.currentTarget.value.trim() === '' || !Number.isFinite(n)) {
                  e.currentTarget.value = String(pct);
                  return;
                }
                if (clampPct(n) !== pct) onSetPct(item.id, n);
                else e.currentTarget.value = String(pct);
              }}
              className="h-9 w-14 rounded-lg border border-line bg-surface px-2 text-center text-base text-ink focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30 sm:text-sm"
            />
            %
          </label>
          {detailsToggle}
        </div>
      ) : null}
      {!byQuantity && !(canWrite && mode === 'manual') ? <div className="flex">{detailsToggle}</div> : null}
      {fromSteps ? (
        <p className="text-xs text-muted">
          Calculé d’après les étapes : {doneSteps}/{steps.length} faite{doneSteps > 1 ? 's' : ''}.
        </p>
      ) : null}

      {open ? (
        <div id={panelId} className="space-y-5 border-t border-line pt-4">
          <LineSteps
            lineLabel={item.label}
            steps={steps}
            canWrite={canWrite}
            onAdd={(label) => stepHandlers.add(item.id, label, (steps.at(-1)?.position ?? 0) + 1)}
            onToggle={stepHandlers.toggle}
            onRename={stepHandlers.rename}
            onRemove={stepHandlers.remove}
          />
          <LineDetails
            idBase={panelId}
            lineLabel={item.label}
            unit={item.unit}
            planned={planned}
            showSupplies={showSupplies && !byQuantity}
            clientSupplied={!!item.client_supplied}
            row={row}
            phases={phases}
            canWrite={canWrite}
            onChange={(fields, label) => onFields(item.id, fields, label)}
          />
        </div>
      ) : null}
    </Card>
  );
}
