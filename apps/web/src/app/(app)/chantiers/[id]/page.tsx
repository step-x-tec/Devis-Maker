import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTenantContext } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { fetchAll } from '@/lib/paginate';
import { loadQuoteAmendments } from '@/lib/amendment-data';
import { ProjectDetail } from '@/components/projects/project-detail';

export const metadata: Metadata = { title: 'Chantier' };

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const ctx = await getTenantContext();
  const supabase = await supabaseServer();
  const tenantId = ctx.tenant.id;
  const project = await supabase.from('projects').select('*').eq('id', id).eq('tenant_id', tenantId).maybeSingle();
  if (project.error) throw new Error(project.error.message); // erreur réseau/serveur : écran d'erreur, pas « introuvable »
  if (!project.data) notFound();
  const quoteId = project.data.quote_id;

  const [quote, items, progress, phases, steps, expenses, rates, invoices, logs, snags, amendments] = await Promise.all([
    supabase.from('quotes').select('id,number,title,discount_pct,currency,total,status').eq('id', quoteId).eq('tenant_id', tenantId).maybeSingle(),
    fetchAll((from, to) => supabase.from('quote_items').select('*').eq('quote_id', quoteId).order('position').order('created_at').order('id').range(from, to)),
    fetchAll((from, to) => supabase.from('item_progress').select('*').eq('project_id', id).order('item_id').range(from, to)),
    fetchAll((from, to) => supabase.from('project_phases').select('*').eq('project_id', id).order('position').order('created_at').order('id').range(from, to)),
    fetchAll((from, to) =>
      supabase.from('progress_steps').select('*').eq('project_id', id).order('item_id').order('position').order('created_at').order('id').range(from, to),
    ),
    fetchAll((from, to) =>
      supabase.from('project_expenses').select('*').eq('project_id', id).order('incurred_on', { ascending: false }).order('created_at', { ascending: false }).order('id').range(from, to),
    ),
    supabase.from('labor_rates').select('*').eq('tenant_id', tenantId).order('trade'),
    fetchAll((from, to) => supabase.from('invoices').select('*').eq('quote_id', quoteId).order('position').order('created_at').order('id').range(from, to)),
    fetchAll((from, to) => supabase.from('site_logs').select('*').eq('project_id', id).order('log_on', { ascending: false }).order('created_at', { ascending: false }).order('id').range(from, to)),
    fetchAll((from, to) => supabase.from('site_snags').select('*').eq('project_id', id).order('raised_on', { ascending: false }).order('created_at', { ascending: false }).order('id').range(from, to)),
    loadQuoteAmendments(supabase, quoteId),
  ]);
  const issuedIds = invoices.filter((i) => i.status === 'issued').map((i) => i.id);
  const payments = issuedIds.length
    ? await fetchAll((from, to) =>
        supabase.from('payments').select('*').in('invoice_id', issuedIds).order('paid_on', { ascending: false }).order('created_at', { ascending: false }).order('id').range(from, to),
      )
    : [];
  if (quote.error) throw new Error(quote.error.message);
  if (rates.error) throw new Error(rates.error.message);
  if (!quote.data) notFound();

  return (
    <ProjectDetail
      initialProject={project.data}
      quote={{ ...quote.data, discount_pct: Number(quote.data.discount_pct), total: Number(quote.data.total) }}
      items={items}
      initialProgress={progress}
      initialPhases={phases}
      initialSteps={steps}
      initialExpenses={expenses}
      initialLogs={logs}
      initialSnags={snags}
      initialRates={rates.data ?? []}
      initialInvoices={invoices}
      initialPayments={payments}
      initialAmendments={amendments}
    />
  );
}
