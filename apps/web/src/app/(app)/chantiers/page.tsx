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
    // Identifiants envoyés par lots de 100 : une liste de centaines d'UUID dans l'URL dépasserait la limite de la passerelle
    const quoteIds = projects.map((p) => p.quote_id);
    const chunks: string[][] = [];
    for (let i = 0; i < quoteIds.length; i += 100) chunks.push(quoteIds.slice(i, i + 100));
    const [itemChunks, progress] = await Promise.all([
      Promise.all(
        chunks.map((ids) =>
          fetchAll((from, to) => supabase.from('quote_items').select('id,quote_id,qty,unit_price,kind,pct').in('quote_id', ids).order('id').range(from, to)),
        ),
      ),
      fetchAll((from, to) => supabase.from('item_progress').select('item_id,project_id,pct').eq('tenant_id', tenantId).order('item_id').range(from, to)),
    ]);
    const linesByQuote = new Map<string, { id: string; qty: number; unit_price: number; kind: 'article' | 'labor'; pct: number | null }[]>();
    for (const i of itemChunks.flat()) {
      const list = linesByQuote.get(i.quote_id) ?? [];
      list.push({ id: i.id, qty: Number(i.qty), unit_price: Number(i.unit_price), kind: i.kind, pct: i.pct == null ? null : Number(i.pct) });
      linesByQuote.set(i.quote_id, list);
    }
    const progressByProjectId = new Map<string, { item_id: string; pct: number }[]>();
    for (const x of progress) {
      const list = progressByProjectId.get(x.project_id) ?? [];
      list.push({ item_id: x.item_id, pct: Number(x.pct) });
      progressByProjectId.set(x.project_id, list);
    }
    const quoteById = new Map(quotes.map((q) => [q.id, q]));
    for (const p of projects) {
      progressByProject[p.id] = summarizeProject(
        linesByQuote.get(p.quote_id) ?? [],
        progressByProjectId.get(p.id) ?? [],
        [],
        Number(quoteById.get(p.quote_id)?.discount_pct ?? 0),
      ).progressPct;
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
