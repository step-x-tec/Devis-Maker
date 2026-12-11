import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTenantContext } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { fetchAll } from '@/lib/paginate';
import { ProformaView } from '@/components/proforma/proforma-view';

export const metadata: Metadata = { title: 'Pro forma' };

export default async function ProformaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const ctx = await getTenantContext();
  const supabase = await supabaseServer();
  const tenantId = ctx.tenant.id;

  const quote = await supabase.from('quotes').select('id,number,title,currency,status,client_id').eq('id', id).eq('tenant_id', tenantId).maybeSingle();
  if (quote.error) throw new Error(quote.error.message);
  if (!quote.data) notFound();
  const q = quote.data;

  const [proformas, client, items] = await Promise.all([
    fetchAll((from, to) => supabase.from('proformas').select('*').eq('quote_id', id).order('created_at', { ascending: false }).order('id').range(from, to)),
    q.client_id ? supabase.from('clients').select('name').eq('id', q.client_id).eq('tenant_id', tenantId).maybeSingle() : Promise.resolve(null),
    supabase.from('quote_items').select('id', { count: 'exact', head: true }).eq('quote_id', id),
  ]);
  if (items.error) throw new Error(items.error.message);

  return (
    <ProformaView
      quote={{ id: q.id, number: q.number, title: q.title, currency: q.currency, status: q.status, clientName: client?.data?.name ?? null, itemCount: items.count ?? 0 }}
      initial={proformas}
    />
  );
}
