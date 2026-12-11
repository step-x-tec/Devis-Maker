import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTenantContext } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { QuoteEditor } from '@/components/quotes/quote-editor';

export const metadata: Metadata = { title: 'Devis' };

export default async function QuotePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Un identifiant mal formé ferait échouer la requête : on répond « introuvable » proprement
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const ctx = await getTenantContext();
  const supabase = await supabaseServer();
  const [quote, items, sections, clients, project] = await Promise.all([
    supabase.from('quotes').select('*').eq('id', id).eq('tenant_id', ctx.tenant.id).maybeSingle(),
    supabase.from('quote_items').select('*').eq('quote_id', id).order('position').order('created_at'),
    supabase.from('quote_sections').select('*').eq('quote_id', id).order('position').order('created_at'),
    supabase.from('clients').select('*').eq('tenant_id', ctx.tenant.id).is('deleted_at', null).order('name'),
    supabase.from('projects').select('id').eq('quote_id', id).eq('tenant_id', ctx.tenant.id).maybeSingle(),
  ]);
  if (!quote.data) notFound();

  return <QuoteEditor initialQuote={quote.data} initialItems={items.data ?? []} initialSections={sections.data ?? []} initialClients={clients.data ?? []} initialProjectId={project.data?.id ?? null} />;
}
