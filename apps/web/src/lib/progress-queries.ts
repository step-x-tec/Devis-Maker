'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Row } from '@devispro/db';
import { clampPct, friendlyError, stepsPct } from '@devispro/core';
import { useToast } from '@devispro/ui';
import { useOptimisticList } from './queries';
import { fetchAll } from './paginate';
import { writeOrThrow } from './outbox';
import { supabaseBrowser } from './supabase/client';
import { projectKeys, type ProgressRow } from './project-queries';

export type PhaseRow = Row<'project_phases'>;
export type StepRow = Row<'progress_steps'>;

/* ───────────── Phases ───────────── */
export function usePhases(projectId: string, initialData?: PhaseRow[]) {
  return useQuery({
    queryKey: projectKeys.phases(projectId),
    queryFn: () =>
      fetchAll<PhaseRow>((from, to) =>
        supabaseBrowser().from('project_phases').select('*').eq('project_id', projectId).order('position').order('created_at').order('id').range(from, to),
      ),
    initialData,
  });
}

const byPosition = (a: { position: number; created_at: string }, b: { position: number; created_at: string }) => a.position - b.position || a.created_at.localeCompare(b.created_at);

export function useAddPhase(tenantId: string, projectId: string) {
  const toast = useToast();
  return useOptimisticList<PhaseRow, { id: string; name: string; position: number }>(
    projectKeys.phases(projectId),
    (v) => writeOrThrow({ table: 'project_phases', action: 'insert', values: { ...v, tenant_id: tenantId, project_id: projectId }, scope: `project:${projectId}`, label: `Phase : ${v.name}` }),
    (old, v) => [...old, { ...v, tenant_id: tenantId, project_id: projectId, created_at: new Date().toISOString() }].sort(byPosition),
    (e) => toast.error(friendlyError(e)),
  );
}

export function useRenamePhase(projectId: string) {
  const toast = useToast();
  return useOptimisticList<PhaseRow, { id: string; name: string }>(
    projectKeys.phases(projectId),
    (v) => writeOrThrow({ table: 'project_phases', action: 'update', values: { name: v.name }, match: { column: 'id', value: v.id }, scope: `project:${projectId}`, label: 'Phase : renommage' }),
    (old, v) => old.map((p) => (p.id === v.id ? { ...p, name: v.name } : p)),
    (e) => toast.error(friendlyError(e)),
  );
}

/** Supprime la phase ; ses lignes redeviennent « sans phase » (la base s'en charge, on le reflète tout de suite). */
export function useDeletePhase(projectId: string) {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (id: string) => writeOrThrow({ table: 'project_phases', action: 'delete', match: { column: 'id', value: id }, scope: `project:${projectId}`, label: 'Phase : suppression' }),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: projectKeys.phases(projectId) });
      const prevPhases = qc.getQueryData<PhaseRow[]>(projectKeys.phases(projectId));
      const prevProgress = qc.getQueryData<ProgressRow[]>(projectKeys.progress(projectId));
      qc.setQueryData<PhaseRow[]>(projectKeys.phases(projectId), (old = []) => old.filter((p) => p.id !== id));
      qc.setQueryData<ProgressRow[]>(projectKeys.progress(projectId), (old = []) => old.map((r) => (r.phase_id === id ? { ...r, phase_id: null } : r)));
      return { prevPhases, prevProgress };
    },
    onError: (e, _id, ctx) => {
      if (ctx?.prevPhases) qc.setQueryData(projectKeys.phases(projectId), ctx.prevPhases);
      if (ctx?.prevProgress) qc.setQueryData(projectKeys.progress(projectId), ctx.prevProgress);
      toast.error(friendlyError(e));
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: projectKeys.phases(projectId) });
      void qc.invalidateQueries({ queryKey: projectKeys.progress(projectId) });
    },
  });
}

/* ───────────── Champs libres d'une ligne (note, date, quantités, phase) ───────────── */
export type ProgressFields = Partial<Pick<ProgressRow, 'note' | 'done_on' | 'pct' | 'qty_purchased' | 'qty_used' | 'phase_id'>>;

export function useUpdateProgressFields(projectId: string) {
  const qc = useQueryClient();
  const toast = useToast();
  const key = projectKeys.progress(projectId);
  return useMutation({
    scope: { id: `set-progress-${projectId}` },
    mutationFn: (v: { itemId: string; fields: ProgressFields; label: string }) =>
      writeOrThrow({ table: 'item_progress', action: 'update', values: v.fields, match: { column: 'item_id', value: v.itemId }, scope: `project:${projectId}`, label: v.label }),
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<ProgressRow[]>(key);
      qc.setQueryData<ProgressRow[]>(key, (old = []) => old.map((p) => (p.item_id === v.itemId ? { ...p, ...v.fields } : p)));
      return { prev };
    },
    onError: (e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev);
      toast.error(friendlyError(e));
    },
    onSettled: () => {
      if (qc.isMutating({ mutationKey: undefined, predicate: (m) => m.options.scope?.id === `set-progress-${projectId}` }) <= 1) void qc.invalidateQueries({ queryKey: key });
    },
  });
}

/* ───────────── Étapes d'une ligne ───────────── */
export function useSteps(projectId: string, initialData?: StepRow[]) {
  return useQuery({
    queryKey: projectKeys.steps(projectId),
    queryFn: () =>
      fetchAll<StepRow>((from, to) =>
        supabaseBrowser().from('progress_steps').select('*').eq('project_id', projectId).order('item_id').order('position').order('created_at').order('id').range(from, to),
      ),
    initialData,
  });
}

/**
 * Écrit une étape (ajout, coche, renommage, suppression) puis REFLÈTE tout de suite le % déduit des étapes
 * (même calcul que la base) ; la lecture finale est celle du serveur.
 */
export function useStepActions(tenantId: string, projectId: string) {
  const qc = useQueryClient();
  const toast = useToast();
  const stepsKey = projectKeys.steps(projectId);
  const progressKey = projectKeys.progress(projectId);

  function reflect(itemId: string, next: (old: StepRow[]) => StepRow[]) {
    const steps = next(qc.getQueryData<StepRow[]>(stepsKey) ?? []);
    qc.setQueryData<StepRow[]>(stepsKey, steps);
    const pct = stepsPct(steps.filter((s) => s.item_id === itemId));
    if (pct !== null) qc.setQueryData<ProgressRow[]>(progressKey, (old = []) => old.map((p) => (p.item_id === itemId ? { ...p, pct: clampPct(pct) } : p)));
  }

  const run = useMutation({
    scope: { id: `steps-${projectId}` },
    mutationFn: async (v: { write: Parameters<typeof writeOrThrow>[0]; itemId: string; apply: (old: StepRow[]) => StepRow[] }) => writeOrThrow(v.write),
    onMutate: async (v) => {
      await Promise.all([qc.cancelQueries({ queryKey: stepsKey }), qc.cancelQueries({ queryKey: progressKey })]);
      const prev = { steps: qc.getQueryData<StepRow[]>(stepsKey), progress: qc.getQueryData<ProgressRow[]>(progressKey) };
      reflect(v.itemId, v.apply);
      return prev;
    },
    onError: (e, _v, ctx) => {
      if (ctx?.steps) qc.setQueryData(stepsKey, ctx.steps);
      if (ctx?.progress) qc.setQueryData(progressKey, ctx.progress);
      toast.error(friendlyError(e));
    },
    onSettled: () => {
      if (qc.isMutating({ predicate: (m) => m.options.scope?.id === `steps-${projectId}` }) <= 1) {
        void qc.invalidateQueries({ queryKey: stepsKey });
        void qc.invalidateQueries({ queryKey: progressKey });
      }
    },
  });

  const scope = `project:${projectId}`;
  return {
    pending: run.isPending,
    add(itemId: string, label: string, position: number) {
      const id = crypto.randomUUID();
      const row: StepRow = { id, tenant_id: tenantId, project_id: projectId, item_id: itemId, label, position, done: false, created_at: new Date().toISOString() };
      run.mutate({
        itemId,
        write: { table: 'progress_steps', action: 'insert', values: { id, tenant_id: tenantId, project_id: projectId, item_id: itemId, label, position }, scope, label: `Étape : ${label}` },
        apply: (old) => [...old, row],
      });
    },
    toggle(step: StepRow) {
      run.mutate({
        itemId: step.item_id,
        write: { table: 'progress_steps', action: 'update', values: { done: !step.done }, match: { column: 'id', value: step.id }, scope, label: `Étape : ${step.done ? 'décochée' : 'cochée'}` },
        apply: (old) => old.map((s) => (s.id === step.id ? { ...s, done: !s.done } : s)),
      });
    },
    rename(step: StepRow, label: string) {
      run.mutate({
        itemId: step.item_id,
        write: { table: 'progress_steps', action: 'update', values: { label }, match: { column: 'id', value: step.id }, scope, label: 'Étape : renommage' },
        apply: (old) => old.map((s) => (s.id === step.id ? { ...s, label } : s)),
      });
    },
    remove(step: StepRow) {
      run.mutate({
        itemId: step.item_id,
        write: { table: 'progress_steps', action: 'delete', match: { column: 'id', value: step.id }, scope, label: 'Étape : suppression' },
        apply: (old) => old.filter((s) => s.id !== step.id),
      });
    },
  };
}
