import type { Metadata } from 'next';
import { getTenantContext } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { TemplatesView } from '@/components/templates/templates-view';

export const metadata: Metadata = { title: 'Modèles' };

export default async function TemplatesPage() {
  const ctx = await getTenantContext();
  const supabase = await supabaseServer();
  const [templates, clients, quotes] = await Promise.all([
    supabase.from('quote_templates').select('*').eq('tenant_id', ctx.tenant.id).order('name'),
    supabase.from('clients').select('*').eq('tenant_id', ctx.tenant.id).is('deleted_at', null).order('name'),
    supabase.from('quotes').select('*').eq('tenant_id', ctx.tenant.id).order('created_at', { ascending: false }).limit(1000),
  ]);
  return <TemplatesView initialTemplates={templates.data ?? []} initialClients={clients.data ?? []} initialQuotes={quotes.data ?? []} />;
}
