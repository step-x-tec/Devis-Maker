import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTenantContext } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { fetchAll } from '@/lib/paginate';
import { PRICE_REQUEST_COLUMNS } from '@/lib/price-request-columns';
import { PriceRequestsView } from '@/components/price-requests/price-requests-view';

export const metadata: Metadata = { title: 'Demandes de prix' };

export default async function PriceRequestsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const ctx = await getTenantContext();
  const supabase = await supabaseServer();
  const tenantId = ctx.tenant.id;

  const quote = await supabase.from('quotes').select('id,number,title,currency,status').eq('id', id).eq('tenant_id', tenantId).maybeSingle();
  if (quote.error) throw new Error(quote.error.message);
  if (!quote.data) notFound();
  const q = quote.data;

  const [items, requests] = await Promise.all([
    fetchAll((from, to) => supabase.from('quote_items').select('id,kind,client_supplied,label,unit,qty,unit_price,breakdown,position').eq('quote_id', id).order('position').order('created_at').order('id').range(from, to)),
    fetchAll((from, to) => supabase.from('price_requests').select(PRICE_REQUEST_COLUMNS).eq('quote_id', id).order('created_at', { ascending: false }).order('id').range(from, to)),
  ]);
  const ids = requests.map((r) => r.id);
  const lines = ids.length
    ? await fetchAll((from, to) => supabase.from('price_request_lines').select('*').in('request_id', ids).order('request_id').order('position').order('id').range(from, to))
    : [];

  return (
    <PriceRequestsView
      quote={{ id: q.id, number: q.number, title: q.title, currency: q.currency, status: q.status }}
      companyName={ctx.tenant.name}
      items={items.map((i) => ({ id: i.id, kind: i.kind, clientSupplied: i.client_supplied, label: i.label, unit: i.unit, qty: Number(i.qty), unit_price: Number(i.unit_price), hasBreakdown: i.breakdown !== null }))}
      initialRequests={requests}
      initialLines={lines}
    />
  );
}
