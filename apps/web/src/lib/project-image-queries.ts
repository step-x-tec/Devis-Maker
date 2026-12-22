'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { friendlyError } from '@devispro/core';
import { useToast } from '@devispro/ui';
import { supabaseBrowser } from './supabase/client';

export const projectImageKey = (projectId: string) => ['project-image', projectId] as const;

/** Photo unique du chantier (`null` = pas de photo). Lue seule : jamais jointe aux listes de chantiers. */
export function useProjectImage(projectId: string) {
  return useQuery({
    queryKey: projectImageKey(projectId),
    queryFn: async (): Promise<string | null> => {
      const { data, error } = await supabaseBrowser().from('project_images').select('image').eq('project_id', projectId).maybeSingle();
      if (error) throw new Error(error.message);
      return data?.image ?? null;
    },
    staleTime: 5 * 60_000,
  });
}

/**
 * Pose ou remplace la photo. Pas d'upsert (tenant_id non modifiable) : on modifie, et si rien n'a changé on crée.
 * Pas d'optimisme ni de file hors connexion : l'image est lourde, on attend la confirmation de la base.
 */
export function useSetProjectImage(tenantId: string, projectId: string, userId: string) {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    networkMode: 'always',
    mutationFn: async (image: string) => {
      const db = supabaseBrowser();
      const upd = await db.from('project_images').update({ image }).eq('project_id', projectId).select('project_id');
      if (upd.error) throw new Error(upd.error.message);
      if (upd.data && upd.data.length > 0) return image;
      const ins = await db.from('project_images').insert({ project_id: projectId, tenant_id: tenantId, image, created_by: userId });
      if (ins.error) throw new Error(ins.error.message);
      return image;
    },
    onSuccess: (image) => qc.setQueryData(projectImageKey(projectId), image),
    onError: (e) => toast.error(friendlyError(e)),
  });
}

export function useRemoveProjectImage(projectId: string) {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    networkMode: 'always',
    mutationFn: async () => {
      const { error } = await supabaseBrowser().from('project_images').delete().eq('project_id', projectId).select('project_id');
      if (error) throw new Error(error.message);
    },
    onSuccess: () => qc.setQueryData(projectImageKey(projectId), null),
    onError: (e) => toast.error(friendlyError(e)),
  });
}
