'use client';

import * as React from 'react';
import { Card, Progress, cn } from '@devispro/ui';
import { PROGRESS_STEPS, clampPct, computeLineAmounts, formatMoney, orderLines } from '@devispro/core';
import { useTenant } from '../tenant-context';
import { useProgress, useSetProgress, type ProgressRow } from '@/lib/project-queries';
import type { QuoteItemRow } from '@/lib/queries';

/** Avancement ligne par ligne : un geste (0 / 25 / 50 / 75 / 100 %) ou une valeur libre. Enregistré instantanément. */
export function ProgressPanel({ projectId, items, initialProgress }: { projectId: string; items: QuoteItemRow[]; initialProgress: ProgressRow[] }) {
  const { currency, canWrite } = useTenant();
  const { data: progress = [] } = useProgress(projectId, initialProgress);
  const set = useSetProgress(projectId);
  const pctByItem = React.useMemo(() => new Map(progress.map((p) => [p.item_id, Number(p.pct)])), [progress]);

  function setPct(itemId: string, pct: number) {
    if (!canWrite) return;
    set.mutate({ itemId, pct: clampPct(pct) });
  }

  // Articles d'abord, puis main d'œuvre ; le montant d'une main d'œuvre en % dépend des articles (même calcul que le devis)
  const ordered = React.useMemo(() => orderLines(items), [items]);
  const amountById = React.useMemo(() => {
    const { amounts } = computeLineAmounts(items.map((i) => ({ qty: Number(i.qty), unit_price: Number(i.unit_price), kind: i.kind, pct: i.pct == null ? null : Number(i.pct) })));
    return new Map(items.map((i, idx) => [i.id, amounts[idx]!]));
  }, [items]);

  if (items.length === 0) return <p className="py-10 text-center text-sm text-muted">Ce devis n'a aucune ligne.</p>;

  return (
    <ul className="space-y-2.5">
      {ordered.map((it) => {
        const pct = pctByItem.get(it.id) ?? 0;
        return (
          <li key={it.id}>
            <Card className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium leading-snug">{it.label}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    {it.kind === 'labor' ? "Main d'œuvre · " : ''}
                    {it.pct != null ? `${Number(it.pct).toLocaleString('fr-FR')} % des articles` : `${Number(it.qty).toLocaleString('fr-FR')} ${it.unit}`} · {formatMoney(amountById.get(it.id) ?? 0, currency)}
                  </p>
                </div>
                <p className={cn('shrink-0 text-lg font-semibold tabular-nums', pct >= 100 && 'text-emerald-600 dark:text-emerald-400')}>
                  {pct.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} %
                </p>
              </div>
              <Progress value={pct} label={`Avancement : ${it.label}`} />
              {canWrite ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  {PROGRESS_STEPS.map((step) => (
                    <button
                      key={step}
                      type="button"
                      onClick={() => setPct(it.id, step)}
                      aria-pressed={pct === step}
                      aria-label={step === 100 ? `${it.label} : terminé (100 %)` : `${it.label} : ${step} %`}
                      className={cn(
                        'h-10 min-w-12 rounded-lg border px-3 text-sm font-medium tabular-nums transition-colors',
                        pct === step ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-surface text-ink hover:bg-black/5 dark:hover:bg-white/5',
                      )}
                    >
                      {step === 100 ? 'Fait' : `${step} %`}
                    </button>
                  ))}
                  <label className="ml-auto inline-flex items-center gap-1.5 text-xs text-muted">
                    Autre
                    <input
                      // `key` : l'affichage suit la valeur enregistrée quand on utilise les boutons
                      key={pct}
                      type="text"
                      inputMode="decimal"
                      defaultValue={String(pct)}
                      aria-label={`Avancement libre de ${it.label} en %`}
                      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                      onBlur={(e) => {
                        const n = Number(e.currentTarget.value.replace(',', '.'));
                        if (e.currentTarget.value.trim() === '' || !Number.isFinite(n)) {
                          e.currentTarget.value = String(pct);
                          return;
                        }
                        if (clampPct(n) !== pct) setPct(it.id, n);
                        else e.currentTarget.value = String(pct);
                      }}
                      className="h-10 w-16 rounded-lg border border-line bg-surface px-2 text-center text-base text-ink focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30 sm:text-sm"
                    />
                    %
                  </label>
                </div>
              ) : null}
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
