'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import { Layers, SlidersHorizontal } from 'lucide-react';
import { Button, Progress, Select } from '@devispro/ui';
import { clampPct, computeLineAmounts, effectiveQuickPcts, makeMatcher, orderLines, summarizePhases } from '@devispro/core';
import { useTenant } from '../tenant-context';
import { useProgress, useSetProgress, useUpdateProject, type ProgressRow, type ProjectRow } from '@/lib/project-queries';
import { usePhases, useStepActions, useSteps, useUpdateProgressFields, type PhaseRow, type StepRow } from '@/lib/progress-queries';
import type { QuoteItemRow } from '@/lib/queries';
import { ProgressLine } from './progress-line';
import { SearchField } from '../search-field';
import { ToolbarSlot } from './toolbar-slot';

// Fenêtres ouvertes rarement : chargées à la demande pour garder la page légère
const PhasesDialog = dynamic(() => import('./phases-dialog').then((m) => m.PhasesDialog));
const QuickPctsDialog = dynamic(() => import('./quick-pcts-dialog').then((m) => m.QuickPctsDialog));

/**
 * Avancement ligne par ligne, personnalisable : boutons de % au choix, étapes par ligne, phases,
 * fournitures achetées / utilisées, notes et dates. Tout s'enregistre instantanément.
 */
export function ProgressPanel({
  toolbar,
  project,
  items,
  initialProgress,
  initialPhases,
  initialSteps,
}: {
  /** Emplacement des outils dans l'en-tête fixe. */
  toolbar: HTMLElement | null;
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
  const [search, setSearch] = React.useState('');
  const [filter, setFilter] = React.useState<'all' | 'todo' | 'doing' | 'done'>('all');
  const deferredSearch = React.useDeferredValue(search);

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

  // Recherche (sans accents ni majuscules) et filtre d'état : les lignes cachées gardent leur place dans les totaux de phase
  const visible = React.useMemo(() => {
    const match = makeMatcher(deferredSearch);
    return ordered.filter((it) => {
      const pct = Number(rowByItem.get(it.id)?.pct ?? 0);
      if (filter === 'todo' && pct > 0) return false;
      if (filter === 'doing' && (pct <= 0 || pct >= 100)) return false;
      if (filter === 'done' && pct < 100) return false;
      return match(it.label, it.unit);
    });
  }, [ordered, rowByItem, deferredSearch, filter]);

  const groups = React.useMemo(() => {
    const summaries = summarizePhases(
      phases,
      ordered.map((it) => ({ phaseId: rowByItem.get(it.id)?.phase_id ?? null, amount: amountById.get(it.id) ?? 0, pct: Number(rowByItem.get(it.id)?.pct ?? 0) })),
    );
    return summaries.map((g) => ({
      ...g,
      items: visible.filter((it) => {
        const pid = rowByItem.get(it.id)?.phase_id ?? null;
        return g.id === null ? pid === null || !phases.some((p) => p.id === pid) : pid === g.id;
      }),
    }));
  }, [phases, ordered, visible, rowByItem, amountById]);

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

  const filtering = deferredSearch.trim() !== '' || filter !== 'all';
  return (
    <div className="space-y-3">
      <ToolbarSlot slot={toolbar}>
        <SearchField className="min-w-0 flex-1" value={search} onChange={setSearch} placeholder="Chercher une ligne du chantier…" label="Chercher une ligne du chantier" />
        <Select aria-label="Afficher" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} className="!h-10 !w-auto shrink-0">
          <option value="all">Toutes</option>
          <option value="todo">À faire</option>
          <option value="doing">En cours</option>
          <option value="done">Terminées</option>
        </Select>
        {canWrite ? (
          <>
            <Button size="sm" variant="secondary" className="!h-10 shrink-0 !px-2.5" onClick={() => setPhasesOpen(true)} aria-label="Phases" title="Phases du chantier">
              <Layers className="size-4" aria-hidden /> <span className="hidden 2xl:inline">Phases{phases.length > 0 ? ` (${phases.length})` : ''}</span>
            </Button>
            <Button size="sm" variant="secondary" className="!h-10 shrink-0 !px-2.5" onClick={() => setPctsOpen(true)} aria-label="Boutons de pourcentage" title="Boutons de pourcentage">
              <SlidersHorizontal className="size-4" aria-hidden /> <span className="hidden 2xl:inline">Boutons de %</span>
            </Button>
          </>
        ) : null}
      </ToolbarSlot>
      {filtering ? (
        <p className="text-xs text-muted">
          {visible.length} ligne{visible.length > 1 ? 's' : ''} sur {ordered.length}
          {visible.length === 0 ? ' : aucune ne correspond.' : ''}
        </p>
      ) : null}

      {phases.length === 0 ? (
        <ul className="space-y-2">{visible.map(renderLine)}</ul>
      ) : (
        <div className="space-y-6">
          {groups.filter((g) => !filtering || g.items.length > 0).map((g) => (
            <section key={g.id ?? 'none'} aria-label={g.name} className="space-y-2">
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
              {g.items.length > 0 ? <ul className="space-y-2">{g.items.map(renderLine)}</ul> : <p className="px-1 text-xs text-muted">Aucune ligne dans cette phase. Rangez-en depuis leurs « Détails ».</p>}
            </section>
          ))}
        </div>
      )}

      {phasesOpen ? <PhasesDialog open={phasesOpen} projectId={projectId} phases={phases} onClose={() => setPhasesOpen(false)} /> : null}
      {pctsOpen ? <QuickPctsDialog open={pctsOpen} current={quickPcts} onClose={() => setPctsOpen(false)} onSave={(value) => updateProject.mutate({ quick_pcts: value })} /> : null}
    </div>
  );
}
