import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, Printer } from 'lucide-react';
import { PageHeader } from '@devispro/ui';
import { getTenantContext } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { PrintSettings } from '@/components/print/print-settings';

export const metadata: Metadata = { title: 'Impression des devis' };

export default async function PrintSettingsPage() {
  const ctx = await getTenantContext();
  const supabase = await supabaseServer();
  const { data: profile, error } = await supabase.from('company_profiles').select('*').eq('tenant_id', ctx.tenant.id).maybeSingle();
  if (error) throw new Error(error.message);
  return (
    <>
      <Link href="/reglages" className="mb-2 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden /> Réglages
      </Link>
      <PageHeader icon={Printer} title="Impression des devis" description="Logo, coordonnées, couleur et modèle : ils s'appliquent à tous vos devis imprimés ou enregistrés en PDF." />
      <PrintSettings initial={profile} tenantName={ctx.tenant.name} currency={ctx.tenant.currency} canEdit={ctx.role === 'owner' || ctx.role === 'admin'} />
    </>
  );
}
