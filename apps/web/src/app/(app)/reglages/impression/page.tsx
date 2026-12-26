import type { Metadata } from 'next';
import { Printer } from 'lucide-react';
import { PageHeader } from '@devispro/ui';
import { getTenantContext } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { BackButton } from '@/components/back-button';
import { PrintSettings } from '@/components/print/print-settings';

export const metadata: Metadata = { title: 'Impression des devis' };

export default async function PrintSettingsPage() {
  const ctx = await getTenantContext();
  const supabase = await supabaseServer();
  const { data: profile, error } = await supabase.from('company_profiles').select('*').eq('tenant_id', ctx.tenant.id).maybeSingle();
  if (error) throw new Error(error.message);
  return (
    <>
      <PageHeader lead={<BackButton href="/reglages" label="Retour aux réglages" />} icon={Printer} title="Impression des devis" description="Logo, coordonnées, couleur et modèle : ils s'appliquent à tous vos devis imprimés ou enregistrés en PDF." />
      <PrintSettings initial={profile} tenantName={ctx.tenant.name} currency={ctx.tenant.currency} canEdit={ctx.role === 'owner' || ctx.role === 'admin'} />
    </>
  );
}
