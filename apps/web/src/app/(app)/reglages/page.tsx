import { Settings } from 'lucide-react';
import type { Metadata } from 'next';
import { PageHeader } from '@devispro/ui';
import { getTenantContext } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { SettingsView } from '@/components/settings/settings-view';

export const metadata: Metadata = { title: 'Réglages' };

export default async function SettingsPage() {
  const ctx = await getTenantContext();
  const supabase = await supabaseServer();
  const { data: profile } = await supabase.from('profiles').select('*').eq('user_id', ctx.userId).maybeSingle();
  return (
    <>
      <PageHeader icon={Settings} title="Réglages" description={ctx.email} />
      <SettingsView
        tenant={{ name: ctx.tenant.name, country: ctx.tenant.country, currency: ctx.tenant.currency }}
        profile={{ display_name: profile?.display_name ?? '', phone: profile?.phone ?? '' }}
        canEditTenant={ctx.role === 'owner' || ctx.role === 'admin'}
      />
    </>
  );
}
