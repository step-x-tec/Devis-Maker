import type { Metadata } from 'next';
import { summarizeProject } from '@devispro/core';
import { getTenantContext } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { fetchAll } from '@/lib/paginate';
import { ProjectsView } from '@/components/projects/projects-view';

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

  // Avancement global de chaque chantier (lecture seule, calculé ici une fois par chargement de page)
  const progressByProject: Record<string, number> = {};
  if (projects.length > 0) {
    const [items, progress] = await Promise.all([
      fetchAll((from, to) =>
        supabase.from('quote_items').select('id,quote_id,qty,unit_price').in('quote_id', projects.map((p) => p.quote_id)).order('id').range(from, to),
      ),
      fetchAll((from, to) => supabase.from('item_progress').select('item_id,project_id,pct').eq('tenant_id', tenantId).order('item_id').range(from, to)),
    ]);
    const quoteById = new Map(quotes.map((q) => [q.id, q]));
    for (const p of projects) {
      const lines = items.filter((i) => i.quote_id === p.quote_id).map((i) => ({ id: i.id, qty: Number(i.qty), unit_price: Number(i.unit_price) }));
      const pr = progress.filter((x) => x.project_id === p.id).map((x) => ({ item_id: x.item_id, pct: Number(x.pct) }));
      progressByProject[p.id] = summarizeProject(lines, pr, [], Number(quoteById.get(p.quote_id)?.discount_pct ?? 0)).progressPct;
    }
  }

  return (
    <ProjectsView
      initialProjects={projects}
      initialQuotes={quotes}
      progressByProject={progressByProject}
      clientNames={Object.fromEntries((clients.data ?? []).map((c) => [c.id, c.name]))}
    />
  );
}
