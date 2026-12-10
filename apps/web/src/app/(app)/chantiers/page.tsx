import type { Metadata } from 'next';
import { getTenantContext } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { fetchAll } from '@/lib/paginate';
import { ProjectsView } from '@/components/projects/projects-view';
import { loadProjectsProgress } from '@/lib/projects-progress';

const FIRST_PROGRESS = 30;

export const metadata: Metadata = { title: 'Chantiers' };

export default async function ProjectsPage() {
  const ctx = await getTenantContext();
  const supabase = await supabaseServer();
  const tenantId = ctx.tenant.id;
  const [projects, quotes, clients] = await Promise.all([
    fetchAll((from, to) => supabase.from('projects').select('*').eq('tenant_id', tenantId).order('created_at', { ascending: false }).order('id').range(from, to)),
    fetchAll((from, to) => supabase.from('quotes').select('*').eq('tenant_id', tenantId).order('created_at', { ascending: false }).order('id').range(from, to)),
    supabase.from('clients').select('id,name').eq('tenant_id', tenantId).is('deleted_at', null),
  ]);

  // Avancement des chantiers affichés en premier (en cours d'abord, 30 au plus) : les autres se calculent à l'écran,
  // au fil du défilement (useProjectsProgress). Évite de relire toutes les lignes de tous les devis à chaque visite.
  const firstShown = [...projects.filter((p) => p.status !== 'done'), ...projects.filter((p) => p.status === 'done')].slice(0, FIRST_PROGRESS);
  const progressByProject = await loadProjectsProgress(supabase, firstShown, quotes);

  return (
    <ProjectsView
      initialProjects={projects}
      initialQuotes={quotes}
      progressByProject={progressByProject}
      clientNames={Object.fromEntries((clients.data ?? []).map((c) => [c.id, c.name]))}
    />
  );
}
