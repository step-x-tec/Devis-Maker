import { LifeBuoy } from 'lucide-react';
import type { Metadata } from 'next';
import { PageHeader } from '@devispro/ui';
import { requireAdmin } from '@/lib/admin';
import { supabaseServer } from '@/lib/supabase/server';
import { Inbox } from '@/components/inbox';

export const metadata: Metadata = { title: 'Support' };

export default async function SupportPage() {
  const admin = await requireAdmin();
  const supabase = await supabaseServer();
  const [threads, tenants] = await Promise.all([
    supabase.from('support_threads').select('*').order('last_message_at', { ascending: false }).limit(300),
    supabase.from('tenants').select('id, name'),
  ]);
  const names: Record<string, string> = Object.fromEntries((tenants.data ?? []).map((t) => [t.id, t.name]));
  return (
    <>
      <PageHeader icon={LifeBuoy} title="Support" description="Les nouvelles demandes des utilisateurs apparaissent ici en direct." />
      <Inbox adminId={admin.userId} initial={threads.data ?? []} tenantNames={names} />
    </>
  );
}
