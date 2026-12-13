import type { Metadata } from 'next';
import { getTenantContext } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { loadReportData } from '@/lib/reports-data';
import { ReportsView } from '@/components/reports/reports-view';

export const metadata: Metadata = { title: 'Rapports' };

export default async function ReportsPage() {
  const ctx = await getTenantContext();
  const supabase = await supabaseServer();
  const data = await loadReportData(supabase, ctx.tenant.id);
  return <ReportsView data={data} />;
}
