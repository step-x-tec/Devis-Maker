'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Row } from '@devispro/db';
import { friendlyError, type ExpenseInput, type ProjectInput } from '@devispro/core';
import { useToast } from '@devispro/ui';
import { throwIf, useOptimisticList } from './queries';
import { fetchAll } from './paginate';
import { loadProjectsProgress } from './projects-progress';
import { writeOrThrow } from './outbox';
import { supabaseBrowser } from './supabase/client';

export type ProjectRow = Row<'projects'>;
export type ProgressRow = Row<'item_progress'>;
export type ExpenseRow = Row<'project_expenses'>;

export const projectKeys = {
  list: (tenantId: string) => ['projects', tenantId] as const,
  one: (id: string) => ['project', id] as const,
  progress: (projectId: string) => ['progress', projectId] as const,
  expenses: (projectId: string) => ['expenses', projectId] as const,
  phases: (projectId: string) => ['phases', projectId] as const,
  steps: (projectId: string) => ['steps', projectId] as const,
};

/** Un UPDATE/DELETE bloqué par la sécurité (droits, autre entreprise) ne renvoie AUCUNE erreur : on vérifie qu'une ligne a bien changé. */
function assertAffected(rows: unknown[] | null, message = "Modification refusée : vous n'avez pas le droit de modifier ceci.") {
  if (!rows || rows.length === 0) throw new Error(message);
}

/* ───────────── Chantiers ───────────── */
export function useProjects(tenantId: string, initialData?: ProjectRow[]) {
  return useQuery({
    queryKey: projectKeys.list(tenantId),
    queryFn: () =>
      fetchAll<ProjectRow>((from, to) =>
        supabaseBrowser().from('projects').select('*').eq('tenant_id', tenantId).order('created_at', { ascending: false }).order('id').range(from, to),
      ),
    initialData,
  });
}

/**
 * Avancement des chantiers affichés à l'écran : valeurs déjà connues (calculées par le serveur) + calcul à la demande
 * pour ceux qui apparaissent en défilant. Les chantiers absents de `known` sont relus par lots.
 */
export function useProjectsProgress(tenantId: string, shown: ProjectRow[], quotes: { id: string; discount_pct: number | string }[], known: Record<string, number>) {
  const missing = shown.filter((p) => !(p.id in known));
  const key = missing.map((p) => p.id).join(',');
  const q = useQuery({
    queryKey: ['projects-progress', tenantId, key],
    enabled: missing.length > 0,
    staleTime: 30_000,
    queryFn: () => loadProjectsProgress(supabaseBrowser(), missing, quotes),
  });
  return { ...known, ...(q.data ?? {}) };
}

/** Démarre un chantier à partir d'un devis accepté. Le serveur crée aussi les lignes d'avancement (0 %). */
export function useStartProject(tenantId: string, userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { quoteId: string; name: string; startedOn: string }) => {
      const id = crypto.randomUUID();
      const { error } = await supabaseBrowser().from('projects').insert({
        id,
        tenant_id: tenantId,
        quote_id: v.quoteId,
        name: v.name,
        started_on: v.startedOn,
        created_by: userId,
      });
      throwIf(error);
      return id;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: projectKeys.list(tenantId) }),
  });
}

export function useUpdateProject(tenantId: string, projectId: string) {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: async (patch: Partial<ProjectInput> & { status?: ProjectRow['status']; quick_pcts?: number[] | null }) => {
      const { data, error } = await supabaseBrowser().from('projects').update(patch).eq('id', projectId).select('id');
      throwIf(error);
      assertAffected(data);
    },
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: projectKeys.one(projectId) });
      const prev = qc.getQueryData<ProjectRow>(projectKeys.one(projectId));
      if (prev) qc.setQueryData<ProjectRow>(projectKeys.one(projectId), { ...prev, ...patch });
      return { prev };
    },
    onError: (e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(projectKeys.one(projectId), ctx.prev);
      toast.error(friendlyError(e));
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: projectKeys.one(projectId) });
      void qc.invalidateQueries({ queryKey: projectKeys.list(tenantId) });
    },
  });
}

export function useDeleteProject(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabaseBrowser().from('projects').delete().eq('id', id).select('id');
      throwIf(error);
      assertAffected(data);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: projectKeys.list(tenantId) }),
  });
}

/* ───────────── Avancement ───────────── */
export function useProgress(projectId: string, initialData?: ProgressRow[]) {
  return useQuery({
    queryKey: projectKeys.progress(projectId),
    queryFn: () =>
      fetchAll<ProgressRow>((from, to) =>
        supabaseBrowser().from('item_progress').select('*').eq('project_id', projectId).order('item_id').range(from, to),
      ),
    initialData,
  });
}

const PROGRESS_MUTATION = 'set-progress';

/**
 * Règle l'avancement d'une ligne. Instantané (optimiste) ; si plusieurs touches s'enchaînent, on ne relit le serveur
 * qu'à la dernière pour que l'affichage ne « recule » pas entre deux réponses.
 */
export function useSetProgress(projectId: string) {
  const qc = useQueryClient();
  const toast = useToast();
  const key = projectKeys.progress(projectId);
  return useMutation({
    mutationKey: [PROGRESS_MUTATION, projectId],
    // Écritures envoyées DANS L'ORDRE des appuis : deux appuis rapprochés (25 % puis 50 %) ne peuvent pas arriver inversés
    scope: { id: `${PROGRESS_MUTATION}-${projectId}` },
    mutationFn: async (v: { itemId: string; pct: number }) =>
      writeOrThrow({ table: 'item_progress', action: 'update', values: { pct: v.pct }, match: { column: 'item_id', value: v.itemId }, scope: `project:${projectId}`, label: `Avancement : ${v.pct} %` }),
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<ProgressRow[]>(key);
      qc.setQueryData<ProgressRow[]>(key, (old = []) => old.map((p) => (p.item_id === v.itemId ? { ...p, pct: v.pct } : p)));
      return { prev };
    },
    onError: (e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev);
      toast.error(friendlyError(e));
    },
    onSettled: () => {
      if (qc.isMutating({ mutationKey: [PROGRESS_MUTATION, projectId] }) <= 1) void qc.invalidateQueries({ queryKey: key });
    },
  });
}

/* ───────────── Dépenses ───────────── */
export function useExpenses(projectId: string, initialData?: ExpenseRow[]) {
  return useQuery({
    queryKey: projectKeys.expenses(projectId),
    queryFn: () =>
      fetchAll<ExpenseRow>((from, to) =>
        supabaseBrowser()
          .from('project_expenses')
          .select('*')
          .eq('project_id', projectId)
          .order('incurred_on', { ascending: false })
          .order('created_at', { ascending: false })
          .order('id')
          .range(from, to),
      ),
    initialData,
  });
}

const byDateDesc = (a: ExpenseRow, b: ExpenseRow) => (a.incurred_on === b.incurred_on ? b.created_at.localeCompare(a.created_at) : b.incurred_on.localeCompare(a.incurred_on));

export function useCreateExpense(tenantId: string, projectId: string, userId: string) {
  const toast = useToast();
  return useOptimisticList<ExpenseRow, ExpenseInput & { id: string }>(
    projectKeys.expenses(projectId),
    (v) =>
      writeOrThrow({ table: 'project_expenses', action: 'insert', values: { ...v, tenant_id: tenantId, project_id: projectId, created_by: userId }, scope: `project:${projectId}`, label: 'Dépense : ajout' }),
    (old, v) => {
      const now = new Date().toISOString();
      const row: ExpenseRow = { ...v, tenant_id: tenantId, project_id: projectId, created_by: userId, created_at: now, updated_at: now };
      return [...old, row].sort(byDateDesc);
    },
    (e) => toast.error(friendlyError(e)),
  );
}

export function useUpdateExpense(projectId: string) {
  const toast = useToast();
  return useOptimisticList<ExpenseRow, ExpenseInput & { id: string }>(
    projectKeys.expenses(projectId),
    ({ id, ...patch }) =>
      writeOrThrow({ table: 'project_expenses', action: 'update', values: patch, match: { column: 'id', value: id }, scope: `project:${projectId}`, label: 'Dépense : modification' }),
    (old, { id, ...patch }) => old.map((e) => (e.id === id ? { ...e, ...patch } : e)).sort(byDateDesc),
    (e) => toast.error(friendlyError(e)),
  );
}

export function useDeleteExpense(projectId: string) {
  const toast = useToast();
  return useOptimisticList<ExpenseRow, string>(
    projectKeys.expenses(projectId),
    (id) =>
      writeOrThrow({ table: 'project_expenses', action: 'delete', match: { column: 'id', value: id }, scope: `project:${projectId}`, label: 'Dépense : suppression' }),
    (old, id) => old.filter((e) => e.id !== id),
    (e) => toast.error(friendlyError(e)),
  );
}

export function useProject(id: string, initialData?: ProjectRow) {
  return useQuery({
    queryKey: projectKeys.one(id),
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().from('projects').select('*').eq('id', id).single();
      throwIf(error);
      return data;
    },
    initialData,
  });
}
