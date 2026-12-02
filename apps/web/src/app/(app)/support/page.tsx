import type { Metadata } from 'next';
import { getTenantContext } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { SupportView } from '@/components/support/support-view';

export const metadata: Metadata = { title: 'Support' };

export default async function SupportPage() {
  const ctx = await getTenantContext();
  const supabase = await supabaseServer();
  const { data } = await supabase
    .from('support_threads')
    .select('*')
    .eq('tenant_id', ctx.tenant.id)
    .order('last_message_at', { ascending: false });
  return <SupportView initialThreads={data ?? []} />;
}
