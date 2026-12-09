'use client';

import * as React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Input, cn } from '@devispro/ui';
import { MAX_STEPS_PER_ITEM } from '@devispro/core';
import type { StepRow } from '@/lib/progress-queries';

/** Étapes d'une ligne (ex. coffrage → ferraillage → coulage) : cocher une étape fait avancer la ligne. */
export function LineSteps({
  lineLabel,
  steps,
  canWrite,
  onAdd,
  onToggle,
  onRename,
  onRemove,
}: {
  lineLabel: string;
  steps: StepRow[];
  canWrite: boolean;
  onAdd: (label: string) => void;
  onToggle: (s: StepRow) => void;
  onRename: (s: StepRow, label: string) => void;
  onRemove: (s: StepRow) => void;
}) {
  const [draft, setDraft] = React.useState('');
  const full = steps.length >= MAX_STEPS_PER_ITEM;

  function add(e: React.FormEvent) {
    e.preventDefault();
    const label = draft.trim();
    if (!label || full) return;
    onAdd(label.slice(0, 120));
    setDraft('');
  }

  return (
    <section aria-label={`Étapes de ${lineLabel}`} className="space-y-2">
      <h4 className="text-[13px] font-semibold">
        Étapes <span className="font-normal text-muted">{steps.length > 0 ? `· ${steps.filter((s) => s.done).length}/${steps.length} faites` : '· facultatif'}</span>
      </h4>
      {steps.length > 0 ? (
        <ul className="divide-y divide-line border border-line">
          {steps.map((s) => (
            <li key={s.id} className="flex items-center gap-1 pl-1 pr-1">
              <label className={cn('flex min-h-11 flex-1 cursor-pointer items-center gap-3 px-2 py-1', !canWrite && 'cursor-default')}>
                <input type="checkbox" checked={s.done} disabled={!canWrite} onChange={() => onToggle(s)} className="size-5 shrink-0 accent-[var(--color-brand-600)]" aria-label={`${s.label} : ${s.done ? 'faite' : 'à faire'}`} />
                {canWrite ? (
                  <input
                    key={s.label}
                    defaultValue={s.label}
                    maxLength={120}
                    aria-label="Nom de l'étape"
                    onClick={(e) => e.preventDefault()}
                    onBlur={(e) => {
                      const v = e.currentTarget.value.trim();
                      if (!v) e.currentTarget.value = s.label;
                      else if (v !== s.label) onRename(s, v);
                    }}
                    onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                    className={cn('min-w-0 flex-1 bg-transparent py-1 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/30', s.done && 'text-muted line-through')}
                  />
                ) : (
                  <span className={cn('flex-1 text-sm', s.done && 'text-muted line-through')}>{s.label}</span>
                )}
              </label>
              {canWrite ? (
                <button type="button" onClick={() => onRemove(s)} aria-label={`Retirer l'étape ${s.label}`} className="grid size-11 shrink-0 place-items-center text-muted hover:bg-red-500/10 hover:text-red-600 sm:size-9">
                  <Trash2 className="size-4" aria-hidden />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {canWrite ? (
        <form onSubmit={add} className="flex gap-2">
          <Input aria-label={`Nouvelle étape pour ${lineLabel}`} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={steps.length === 0 ? 'Ex. Coffrage' : 'Ajouter une étape'} maxLength={120} disabled={full} enterKeyHint="done" />
          <button type="submit" disabled={!draft.trim() || full} aria-label="Ajouter l'étape" className="grid size-11 shrink-0 place-items-center border border-line bg-surface hover:bg-black/5 disabled:opacity-40 dark:hover:bg-white/5">
            <Plus className="size-4" aria-hidden />
          </button>
        </form>
      ) : null}
      {steps.length > 0 ? <p className="text-xs text-muted">Le pourcentage de la ligne découle des étapes cochées.</p> : null}
      {full ? <p className="text-xs text-muted">{MAX_STEPS_PER_ITEM} étapes au plus par ligne.</p> : null}
    </section>
  );
}
