import { Building2 } from 'lucide-react';
import type { Metadata } from 'next';
import { PageHeader } from '@devispro/ui';
import { supabaseServer } from '@/lib/supabase/server';
import { TenantsTable } from '@/components/tenants-table';

export const metadata: Metadata = { title: 'Entreprises' };

export default async function TenantsPage() {
  const supabase = await supabaseServer();
  const { data, error } = await supabase.rpc('admin_list_tenants', { p_limit: 200, p_offset: 0 });
  return (
    <>
      <PageHeader icon={Building2} title="Entreprises" description="Métadonnées et volumes uniquement — le contenu des devis et clients n'est pas accessible au back-office." />
      {error ? <p role="alert" className="text-sm text-red-600">Erreur de chargement.</p> : <TenantsTable rows={data ?? []} />}
    </>
  );
}
