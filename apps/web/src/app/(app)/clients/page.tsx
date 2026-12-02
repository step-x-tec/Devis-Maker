import type { Metadata } from 'next';
import { getTenantContext } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { ClientsView } from '@/components/clients/clients-view';

export const metadata: Metadata = { title: 'Clients' };

export default async function ClientsPage() {
  const ctx = await getTenantContext();
  const supabase = await supabaseServer();
  const { data } = await supabase
    .from('clients')
    .select('*')
    .eq('tenant_id', ctx.tenant.id)
    .is('deleted_at', null)
    .order('name');
  return <ClientsView initialData={data ?? []} />;
}
