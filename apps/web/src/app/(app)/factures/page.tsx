import type { Metadata } from 'next';
import { getTenantContext } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { fetchAll } from '@/lib/paginate';
import { InvoicesView } from '@/components/billing/invoices-view';

export const metadata: Metadata = { title: 'Factures' };

export default async function InvoicesPage() {
  const ctx = await getTenantContext();
  const supabase = await supabaseServer();
  const tenantId = ctx.tenant.id;
  const [invoices, quotes, clients] = await Promise.all([
    fetchAll((from, to) => supabase.from('invoices').select('*').eq('tenant_id', tenantId).order('created_at', { ascending: false }).order('id').range(from, to)),
    fetchAll((from, to) => supabase.from('quotes').select('id,number,title,currency,client_id').eq('tenant_id', tenantId).order('id').range(from, to)),
    supabase.from('clients').select('id,name').eq('tenant_id', tenantId).is('deleted_at', null),
  ]);
  const clientNames: Record<string, string> = {};
  for (const c of clients.data ?? []) clientNames[c.id] = c.name;
  const quoteInfo: Record<string, { number: string; title: string; currency: string; client: string | null }> = {};
  for (const q of quotes) quoteInfo[q.id] = { number: q.number, title: q.title, currency: q.currency, client: q.client_id ? (clientNames[q.client_id] ?? null) : null };

  return <InvoicesView initialInvoices={invoices} quoteInfo={quoteInfo} />;
}
