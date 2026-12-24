'use client';

import * as React from 'react';
import Link from 'next/link';
import { FileDiff } from 'lucide-react';
import { Badge, Card, Progress, cn } from '@devispro/ui';
import { clampPct, effectiveQuickPcts, formatMoney } from '@devispro/core';
import { useQuoteAmendments } from '@/lib/amendment-queries';
import { useSetAmendmentProgress } from '@/lib/amendment-queries';
import type { QuoteAmendments } from '@/lib/amendment-data';

const num = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 3 });

/**
 * Avenants ACCEPTÉS d'un chantier : les plus-values se suivent comme des lignes du devis (% en un geste) ; les moins-values
 * sont seulement listées (elles réduisent le marché, elles n'ont pas d'avancement). Un avenant non accepté n'apparaît pas ici.
 */
export function AmendmentProgress({
  quoteId,
  currency,
  canWrite,
  quickPctsSetting,
  initial,
}: {
  quoteId: string;
  currency: string;
  canWrite: boolean;
  quickPctsSetting: number[] | null;
  initial: QuoteAmendments;
}) {
  const { data = initial } = useQuoteAmendments(quoteId, initial);
  const setProgress = useSetAmendmentProgress(quoteId);
  const quickPcts = effectiveQuickPcts(quickPctsSetting);
  const accepted = data.amendments.filter((a) => a.status === 'accepted');
  if (accepted.length === 0) return null;

  return (
    <section aria-label="Avenants du chantier" className="mt-6 space-y-3">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <FileDiff className="size-4 text-muted" aria-hidden /> Avenants acceptés
      </h2>
      {accepted.map((a) => {
        const lines = data.items.filter((i) => i.amendment_id === a.id);
        return (
          <Card key={a.id} className="p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium">
                {a.number} · {a.title}
              </p>
              <Link href={`/devis/${quoteId}/avenants`} className="text-xs font-medium text-brand-700 hover:underline dark:text-brand-300">
                Voir l’avenant
              </Link>
            </div>
            <ul className="mt-2 divide-y divide-line">
              {lines.map((l) => {
                const plus = l.sign === 1;
                const pct = Number(l.pct);
                return (
                  <li key={l.id} className="py-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="min-w-0 text-sm">
                        {l.label}{' '}
                        <span className="text-xs text-muted">
                          {num(Number(l.qty))} {l.unit}
                        </span>
                      </p>
                      {plus ? (
                        <span className="text-xs tabular-nums text-muted">{formatMoney(Number(l.qty) * Number(l.unit_price), currency)} HT</span>
                      ) : (
                        <Badge tone="warning">Moins-value : déduite du marché</Badge>
                      )}
                    </div>
                    {plus ? (
                      <div className="mt-1.5 space-y-1.5">
                        <Progress value={pct} label={`Avancement : ${l.label}`} />
                        <div className="flex flex-wrap items-center gap-1.5">
                          {quickPcts.map((q) => (
                            <button
                              key={q}
                              type="button"
                              disabled={!canWrite}
                              aria-pressed={Math.round(pct) === q}
                              onClick={() => setProgress.mutate({ id: l.id, fields: { pct: clampPct(q) } })}
                              className={cn(
                                'min-h-8 rounded-md border px-2.5 text-xs font-medium tabular-nums transition-colors disabled:opacity-50',
                                Math.round(pct) === q ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-surface hover:bg-black/5 dark:hover:bg-white/10',
                              )}
                            >
                              {q} %
                            </button>
                          ))}
                          <span className="ml-auto text-xs tabular-nums text-muted">{Math.round(pct)} %</span>
                        </div>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </Card>
        );
      })}
    </section>
  );
}
