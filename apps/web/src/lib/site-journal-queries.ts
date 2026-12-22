'use client';

import { useQuery } from '@tanstack/react-query';
import type { Row } from '@devispro/db';
import { friendlyError, sortLogs, sortSnags, type SiteLogInput, type SiteSnagInput, type SnagStatus } from '@devispro/core';
import { useToast } from '@devispro/ui';
import { useOptimisticList } from './queries';
import { fetchAll } from './paginate';
import { writeOrThrow } from './outbox';
import { supabaseBrowser } from './supabase/client';

export type SiteLogRow = Row<'site_logs'>;
export type SiteSnagRow = Row<'site_snags'>;

export const journalKeys = {
  logs: (projectId: string) => ['site-logs', projectId] as const,
  snags: (projectId: string) => ['site-snags', projectId] as const,
};

/* ───────────── Journal ───────────── */
export function useSiteLogs(projectId: string, initialData?: SiteLogRow[]) {
  return useQuery({
    queryKey: journalKeys.logs(projectId),
    queryFn: () => fetchAll<SiteLogRow>((from, to) => supabaseBrowser().from('site_logs').select('*').eq('project_id', projectId).order('log_on', { ascending: false }).order('created_at', { ascending: false }).order('id').range(from, to)),
    initialData,
  });
}

export function useCreateSiteLog(tenantId: string, projectId: string, userId: string) {
  const toast = useToast();
  return useOptimisticList<SiteLogRow, SiteLogInput & { id: string }>(
    journalKeys.logs(projectId),
    (v) => writeOrThrow({ table: 'site_logs', action: 'insert', values: { ...v, tenant_id: tenantId, project_id: projectId, created_by: userId }, scope: `project:${projectId}`, label: 'Journal : ajout' }),
    (old, v) => {
      const now = new Date().toISOString();
      return sortLogs([...old, { ...v, tenant_id: tenantId, project_id: projectId, created_by: userId, created_at: now, updated_at: now }]);
    },
    (e) => toast.error(friendlyError(e)),
  );
}

export function useUpdateSiteLog(projectId: string) {
  const toast = useToast();
  return useOptimisticList<SiteLogRow, SiteLogInput & { id: string }>(
    journalKeys.logs(projectId),
    ({ id, ...patch }) => writeOrThrow({ table: 'site_logs', action: 'update', values: patch, match: { column: 'id', value: id }, scope: `project:${projectId}`, label: 'Journal : modification' }),
    (old, { id, ...patch }) => sortLogs(old.map((l) => (l.id === id ? { ...l, ...patch } : l))),
    (e) => toast.error(friendlyError(e)),
  );
}

export function useDeleteSiteLog(projectId: string) {
  const toast = useToast();
  return useOptimisticList<SiteLogRow, string>(
    journalKeys.logs(projectId),
    (id) => writeOrThrow({ table: 'site_logs', action: 'delete', match: { column: 'id', value: id }, scope: `project:${projectId}`, label: 'Journal : suppression' }),
    (old, id) => old.filter((l) => l.id !== id),
    (e) => toast.error(friendlyError(e)),
  );
}

/* ───────────── Réserves ───────────── */
export function useSiteSnags(projectId: string, initialData?: SiteSnagRow[]) {
  return useQuery({
    queryKey: journalKeys.snags(projectId),
    queryFn: () => fetchAll<SiteSnagRow>((from, to) => supabaseBrowser().from('site_snags').select('*').eq('project_id', projectId).order('raised_on', { ascending: false }).order('created_at', { ascending: false }).order('id').range(from, to)),
    initialData,
  });
}

export function useCreateSiteSnag(tenantId: string, projectId: string, userId: string) {
  const toast = useToast();
  return useOptimisticList<SiteSnagRow, SiteSnagInput & { id: string }>(
    journalKeys.snags(projectId),
    (v) => writeOrThrow({ table: 'site_snags', action: 'insert', values: { ...v, tenant_id: tenantId, project_id: projectId, created_by: userId }, scope: `project:${projectId}`, label: 'Réserve : ajout' }),
    (old, v) => {
      const now = new Date().toISOString();
      return sortSnags([...old, { ...v, status: 'open', resolved_on: null, tenant_id: tenantId, project_id: projectId, created_by: userId, created_at: now, updated_at: now }]);
    },
    (e) => toast.error(friendlyError(e)),
  );
}

type SnagPatch = { id: string } & (({ kind: 'edit' } & Omit<SiteSnagInput, 'raised_on'>) | { kind: 'status'; status: SnagStatus; resolved_on: string | null });

/** Modifier le texte d'une réserve, ou la lever / la rouvrir (la date de levée part avec le statut : la base exige les deux ensemble). */
export function useUpdateSiteSnag(projectId: string) {
  const toast = useToast();
  return useOptimisticList<SiteSnagRow, SnagPatch>(
    journalKeys.snags(projectId),
    (v) => {
      const { id, ...rest } = v;
      const values = rest.kind === 'edit' ? { title: rest.title, location: rest.location, detail: rest.detail } : { status: rest.status, resolved_on: rest.resolved_on };
      return writeOrThrow({ table: 'site_snags', action: 'update', values, match: { column: 'id', value: id }, scope: `project:${projectId}`, label: rest.kind === 'edit' ? 'Réserve : modification' : rest.status === 'resolved' ? 'Réserve : levée' : 'Réserve : réouverture' });
    },
    (old, v) =>
      sortSnags(
        old.map((s) => {
          if (s.id !== v.id) return s;
          return v.kind === 'edit' ? { ...s, title: v.title, location: v.location, detail: v.detail } : { ...s, status: v.status, resolved_on: v.resolved_on };
        }),
      ),
    (e) => toast.error(friendlyError(e)),
  );
}

export function useDeleteSiteSnag(projectId: string) {
  const toast = useToast();
  return useOptimisticList<SiteSnagRow, string>(
    journalKeys.snags(projectId),
    (id) => writeOrThrow({ table: 'site_snags', action: 'delete', match: { column: 'id', value: id }, scope: `project:${projectId}`, label: 'Réserve : suppression' }),
    (old, id) => old.filter((s) => s.id !== id),
    (e) => toast.error(friendlyError(e)),
  );
}
