'use client';

import * as React from 'react';
import { Field, Input, Select, Textarea, cn } from '@devispro/ui';
import { stockStatus, type StockStatus } from '@devispro/core';
import type { PhaseRow, ProgressFields } from '@/lib/progress-queries';
import type { ProgressRow } from '@/lib/project-queries';

const fmt = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 3 });

/** Champ numérique enregistré à la sortie du champ ; une saisie invalide restaure la valeur enregistrée. */
export function QtyField({ id, label, value, disabled, onCommit }: { id: string; label: string; value: number; disabled: boolean; onCommit: (n: number) => void }) {
  return (
    <Field label={label} htmlFor={id}>
      <Input
        id={id}
        key={value}
        type="text"
        inputMode="decimal"
        className="!h-9"
        defaultValue={String(value)}
        disabled={disabled}
        onFocus={(e) => e.currentTarget.select()}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        onBlur={(e) => {
          const raw = e.currentTarget.value.trim().replace(',', '.');
          const n = Number(raw);
          if (raw === '' || !Number.isFinite(n) || n < 0 || n > 999_999_999) {
            e.currentTarget.value = String(value);
            return;
          }
          const v = Math.round(n * 1000) / 1000;
          if (v !== value) onCommit(v);
          else e.currentTarget.value = String(value);
        }}
      />
    </Field>
  );
}

/** Ce que disent les quantités : stock sur place, reste à acheter, surplus. Calculé, jamais saisi. */
export function StockNotes({ stock, unit, purchased, planned, lead }: { stock: StockStatus; unit: string; purchased: number; planned: number; lead?: string }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs" aria-live="polite">
      {lead ? <li className="text-muted">{lead}</li> : null}
      <li className={cn('text-muted', stock.inStock < 0 && 'font-medium text-red-700 dark:text-red-300')}>
        {stock.inStock < 0 ? `Utilisé en trop : ${fmt(-stock.inStock)} ${unit} de plus que l’acheté` : `En stock sur le chantier : ${fmt(stock.inStock)} ${unit}`}
      </li>
      <li className="text-muted">{stock.toBuy > 0 ? `Reste à acheter : ${fmt(stock.toBuy)} ${unit}` : purchased > 0 ? 'Tout le prévu est acheté' : 'Rien d’acheté pour l’instant'}</li>
      {stock.overBought ? <li className="font-medium text-amber-700 dark:text-amber-300">Acheté au-delà du prévu : {fmt(purchased - planned)} {unit} de surplus</li> : null}
    </ul>
  );
}

/** Fournitures (acheté / utilisé), note, date de réalisation et phase d'une ligne. */
export function LineDetails({
  idBase,
  lineLabel,
  unit,
  planned,
  showSupplies,
  clientSupplied = false,
  row,
  phases,
  canWrite,
  onChange,
}: {
  idBase: string;
  lineLabel: string;
  unit: string;
  /** Quantité prévue au devis (null : pas de quantité, ex. main d'œuvre en %). */
  planned: number | null;
  showSupplies: boolean;
  /** Matériel apporté par le client : « acheté » se lit « reçu du client ». */
  clientSupplied?: boolean;
  row: ProgressRow;
  phases: PhaseRow[];
  canWrite: boolean;
  onChange: (fields: ProgressFields, label: string) => void;
}) {
  const purchased = Number(row.qty_purchased);
  const used = Number(row.qty_used);
  const stock = planned !== null ? stockStatus(planned, purchased, used) : null;

  return (
    <div className="space-y-4">
      {showSupplies && planned !== null ? (
        <section aria-label={`Fournitures de ${lineLabel}`} className="space-y-2">
          <h4 className="text-[13px] font-semibold">
            Fournitures <span className="font-normal text-muted">· prévu au devis : {fmt(planned)} {unit}</span>
          </h4>
          <div className="grid grid-cols-2 gap-3">
            <QtyField id={`${idBase}-bought`} label={`${clientSupplied ? 'Reçu du client' : 'Acheté'} (${unit})`} value={purchased} disabled={!canWrite} onCommit={(n) => onChange({ qty_purchased: n }, clientSupplied ? 'Quantité reçue du client' : 'Quantité achetée')} />
            <QtyField id={`${idBase}-used`} label={`Utilisé (${unit})`} value={used} disabled={!canWrite} onCommit={(n) => onChange({ qty_used: n }, 'Quantité utilisée')} />
          </div>
          {stock ? <StockNotes stock={stock} unit={unit} purchased={purchased} planned={planned ?? 0} /> : null}
        </section>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Réalisée le" htmlFor={`${idBase}-date`}>
          <Input
            id={`${idBase}-date`}
            type="date"
            min="2000-01-01"
            value={row.done_on ?? ''}
            disabled={!canWrite}
            onChange={(e) => onChange({ done_on: e.target.value || null }, 'Date de réalisation')}
          />
        </Field>
        {phases.length > 0 ? (
          <Field label="Phase" htmlFor={`${idBase}-phase`}>
            <Select id={`${idBase}-phase`} value={row.phase_id ?? ''} disabled={!canWrite} onChange={(e) => onChange({ phase_id: e.target.value || null }, 'Phase de la ligne')}>
              <option value="">— Sans phase —</option>
              {phases.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
      </div>

      <Field label="Note" htmlFor={`${idBase}-note`}>
        <Textarea
          id={`${idBase}-note`}
          key={row.note ?? ''}
          defaultValue={row.note ?? ''}
          rows={2}
          maxLength={500}
          disabled={!canWrite}
          placeholder="Ex. béton livré lundi, attente du ferrailleur…"
          onBlur={(e) => {
            const v = e.currentTarget.value.trim();
            if (v !== (row.note ?? '')) onChange({ note: v || null }, 'Note de ligne');
          }}
        />
      </Field>
    </div>
  );
}
