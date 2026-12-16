import { KeyRound } from 'lucide-react';
import type { Metadata } from 'next';
import { PageHeader } from '@devispro/ui';
import { supabaseServer } from '@/lib/supabase/server';
import { LicencesView } from '@/components/licences-view';

export const metadata: Metadata = { title: 'Licences' };

export default async function LicencesPage() {
  const supabase = await supabaseServer();
  const [keys, tenants] = await Promise.all([
    // key_hash n'est volontairement pas sélectionnable (GRANT par colonne)
    supabase
      .from('license_keys')
      .select('id, key_hint, plan_code, duration_days, created_at, redeemed_by_tenant, redeemed_at, revoked_at')
      .order('created_at', { ascending: false })
      .limit(500),
    supabase.from('tenants').select('id, name'),
  ]);
  const names: Record<string, string> = Object.fromEntries((tenants.data ?? []).map((t) => [t.id, t.name]));
  return (
    <>
      <PageHeader icon={KeyRound} title="Licences" description="Les clés sont stockées hachées : le clair n'est affiché qu'une seule fois, à la génération." />
      <LicencesView initial={keys.data ?? []} tenantNames={names} />
    </>
  );
}
