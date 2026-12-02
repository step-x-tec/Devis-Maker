import type { Metadata } from 'next';
import { getTenantContext } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { QuotesView } from '@/components/quotes/quotes-view';

export const metadata: Metadata = { title: 'Devis' };

export default async function QuotesPage({ searchParams }: { searchParams: Promise<{ nouveau?: string }> }) {
  const { nouveau } = await searchParams;
  const ctx = await getTenantContext();
  const supabase = await supabaseServer();
  const [quotes, clients] = await Promise.all([
    supabase.from('quotes').select('*').eq('tenant_id', ctx.tenant.id).order('created_at', { ascending: false }),
    supabase.from('clients').select('*').eq('tenant_id', ctx.tenant.id).is('deleted_at', null).order('name'),
  ]);
  return <QuotesView initialQuotes={quotes.data ?? []} initialClients={clients.data ?? []} openNew={nouveau === '1'} />;
}
