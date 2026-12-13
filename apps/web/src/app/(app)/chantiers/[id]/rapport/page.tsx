import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { buildPrintDoc, buildSiteReport, toIsoDate } from '@devispro/core';
import { getTenantContext } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { loadReportData } from '@/lib/reports-data';
import { SiteReportDocument } from '@/components/print/site-report-document';
import { SiteReportToolbar } from '@/components/print/site-report-toolbar';

export const metadata: Metadata = { title: 'Rapport de chantier — impression' };

/** Rapport de chantier imprimable (A4) : « Imprimer » → « Enregistrer au format PDF ». Version `?version=client` : sans coûts ni marge. */
export default async function SiteReportPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ version?: string }> }) {
  const { id } = await params;
  const { version } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const mode = version === 'client' ? 'client' : 'internal';

  const ctx = await getTenantContext();
  const supabase = await supabaseServer();
  const tenantId = ctx.tenant.id;

  const data = await loadReportData(supabase, tenantId);
  const report = buildSiteReport(data, id);
  if (!report) notFound();

  const projectQuoteId = data.projects.find((p) => p.id === id)!.quote_id;
  const [quoteRes, clientRes, profileRes] = await Promise.all([
    supabase.from('quotes').select('*').eq('id', projectQuoteId).eq('tenant_id', tenantId).maybeSingle(),
    report.clientId ? supabase.from('clients').select('*').eq('id', report.clientId).eq('tenant_id', tenantId).maybeSingle() : Promise.resolve({ data: null, error: null }),
    supabase.from('company_profiles').select('*').eq('tenant_id', tenantId).maybeSingle(),
  ]);
  const failed = quoteRes.error ?? clientRes.error ?? profileRes.error;
  if (failed) throw new Error(failed.message);
  const quote = quoteRes.data;
  if (!quote) notFound();

  const doc = buildPrintDoc({
    lang: 'fr',
    tenantName: ctx.tenant.name,
    profile: profileRes.data ? { ...profileRes.data, show_breakdown: false } : null,
    client: clientRes.data,
    quote,
    items: [],
    translation: null,
  });

  return (
    <div lang="fr" className="mx-auto max-w-[210mm]">
      <SiteReportToolbar projectId={id} mode={mode} />
      <div className="print-exact bg-white p-8 shadow-sm print:p-0 print:shadow-none">
        <SiteReportDocument doc={doc} report={report} mode={mode} today={toIsoDate()} />
      </div>
    </div>
  );
}
