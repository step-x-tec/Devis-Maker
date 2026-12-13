'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import { Layers, SlidersHorizontal } from 'lucide-react';
import { Button, Progress } from '@devispro/ui';
import { clampPct, computeLineAmounts, effectiveQuickPcts, orderLines, summarizePhases } from '@devispro/core';
import { useTenant } from '../tenant-context';
import { useProgress, useSetProgress, useUpdateProject, type ProgressRow, type ProjectRow } from '@/lib/project-queries';
import { usePhases, useStepActions, useSteps, useUpdateProgressFields, type PhaseRow, type StepRow } from '@/lib/progress-queries';
import type { QuoteItemRow } from '@/lib/queries';
import { ProgressLine } from './progress-line';

// Fenêtres ouvertes rarement : chargées à la demande pour garder la page légère
const PhasesDialog = dynamic(() => import('./phases-dialog').then((m) => m.PhasesDialog));
const QuickPctsDialog = dynamic(() => import('./quick-pcts-dialog').then((m) => m.QuickPctsDialog));

/**
 * Avancement ligne par ligne, personnalisable : boutons de % au choix, étapes par ligne, phases,
 * fournitures achetées / utilisées, notes et dates. Tout s'enregistre instantanément.
 */
export function ProgressPanel({
  project,
  items,
  initialProgress,
  initialPhases,
  initialSteps,
}: {
  project: ProjectRow;
  items: QuoteItemRow[];
  initialProgress: ProgressRow[];
  initialPhases: PhaseRow[];
  initialSteps: StepRow[];
}) {
  const { tenantId, currency, canWrite } = useTenant();
  const projectId = project.id;
  const { data: progress = [] } = useProgress(projectId, initialProgress);
  const { data: phases = [] } = usePhases(projectId, initialPhases);
  const { data: steps = [] } = useSteps(projectId, initialSteps);
  const setPct = useSetProgress(projectId);
  const setFields = useUpdateProgressFields(projectId);
  const stepActions = useStepActions(tenantId, projectId);
  const updateProject = useUpdateProject(tenantId, projectId);
  const [phasesOpen, setPhasesOpen] = React.useState(false);
  const [pctsOpen, setPctsOpen] = React.useState(false);

  const rowByItem = React.useMemo(() => new Map(progress.map((p) => [p.item_id, p])), [progress]);
  const stepsByItem = React.useMemo(() => {
    const m = new Map<string, StepRow[]>();
    for (const s of steps) m.set(s.item_id, [...(m.get(s.item_id) ?? []), s]);
    return m;
  }, [steps]);
  const quickPcts = effectiveQuickPcts(project.quick_pcts);

  // Articles d'abord, puis main d'œuvre ; le montant d'une main d'œuvre en % dépend des articles (même calcul que le devis)
  const ordered = React.useMemo(() => orderLines(items), [items]);
  const amountById = React.useMemo(() => {
    const { amounts } = computeLineAmounts(items.map((i) => ({ qty: Number(i.qty), unit_price: Number(i.unit_price), kind: i.kind, pct: i.pct == null ? null : Number(i.pct), client_supplied: i.client_supplied })));
    return new Map(items.map((i, idx) => [i.id, amounts[idx]!]));
  }, [items]);

  const groups = React.useMemo(() => {
    const summaries = summarizePhases(
      phases,
      ordered.map((it) => ({ phaseId: rowByItem.get(it.id)?.phase_id ?? null, amount: amountById.get(it.id) ?? 0, pct: Number(rowByItem.get(it.id)?.pct ?? 0) })),
    );
    return summaries.map((g) => ({
      ...g,
      items: ordered.filter((it) => {
        const pid = rowByItem.get(it.id)?.phase_id ?? null;
        return g.id === null ? pid === null || !phases.some((p) => p.id === pid) : pid === g.id;
      }),
    }));
  }, [phases, ordered, rowByItem, amountById]);

  if (items.length === 0) return <p className="py-10 text-center text-sm text-muted">Ce devis n'a aucune ligne.</p>;

  const renderLine = (it: QuoteItemRow) => {
    const row = rowByItem.get(it.id);
    if (!row) return null;
    return (
      <li key={it.id}>
        <ProgressLine
          item={it}
          row={row}
          steps={stepsByItem.get(it.id) ?? []}
          phases={phases}
          amount={amountById.get(it.id) ?? 0}
          currency={currency}
          quickPcts={quickPcts}
          canWrite={canWrite}
          onSetPct={(itemId, pct) => canWrite && setPct.mutate({ itemId, pct: clampPct(pct) })}
          onFields={(itemId, fields, label) => canWrite && setFields.mutate({ itemId, fields, label })}
          stepHandlers={stepActions}
        />
      </li>
    );
  };

  return (
    <div className="space-y-4">
      {canWrite ? (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => setPhasesOpen(true)}>
            <Layers className="size-4" aria-hidden /> Phases{phases.length > 0 ? ` (${phases.length})` : ''}
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setPctsOpen(true)}>
            <SlidersHorizontal className="size-4" aria-hidden /> Boutons de %
          </Button>
        </div>
      ) : null}

      {phases.length === 0 ? (
        <ul className="space-y-2.5">{ordered.map(renderLine)}</ul>
      ) : (
        <div className="space-y-6">
          {groups.map((g) => (
            <section key={g.id ?? 'none'} aria-label={g.name} className="space-y-2.5">
              <header className="border-l-4 border-l-brand-600 bg-black/[0.03] px-3 py-2 dark:bg-white/[0.04]">
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="truncate text-sm font-semibold">{g.name}</h3>
                  <p className="shrink-0 text-sm font-semibold tabular-nums">{g.pct.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} %</p>
                </div>
                <p className="text-xs text-muted">
                  {g.finished}/{g.lines} ligne{g.lines > 1 ? 's' : ''} terminée{g.finished > 1 ? 's' : ''}
                </p>
                <div className="mt-1.5">
                  <Progress value={g.pct} label={`Avancement de la phase ${g.name}`} />
                </div>
              </header>
              {g.items.length > 0 ? <ul className="space-y-2.5">{g.items.map(renderLine)}</ul> : <p className="px-1 text-xs text-muted">Aucune ligne dans cette phase. Rangez-en depuis leurs « Détails ».</p>}
            </section>
          ))}
        </div>
      )}

      {phasesOpen ? <PhasesDialog open={phasesOpen} projectId={projectId} phases={phases} onClose={() => setPhasesOpen(false)} /> : null}
      {pctsOpen ? <QuickPctsDialog open={pctsOpen} current={quickPcts} onClose={() => setPctsOpen(false)} onSave={(value) => updateProject.mutate({ quick_pcts: value })} /> : null}
    </div>
  );
}
