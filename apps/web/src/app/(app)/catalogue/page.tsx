import type { Metadata } from 'next';
import { getTenantContext } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { CatalogueView } from '@/components/catalogue/catalogue-view';

export const metadata: Metadata = { title: 'Articles' };

export default async function CataloguePage() {
  const ctx = await getTenantContext();
  const supabase = await supabaseServer();
  const [items, glossary, rates] = await Promise.all([
    supabase.from('catalog_items').select('*').eq('tenant_id', ctx.tenant.id).order('label'),
    supabase.from('tenant_glossary').select('*').eq('tenant_id', ctx.tenant.id).order('source'),
    supabase.from('labor_rates').select('*').eq('tenant_id', ctx.tenant.id).order('trade'),
  ]);
  return <CatalogueView initialItems={items.data ?? []} initialGlossary={glossary.data ?? []} initialRates={rates.data ?? []} />;
}
