import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTenantContext } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { fetchAll } from '@/lib/paginate';
import { loadQuoteAmendments } from '@/lib/amendment-data';
import { AmendmentsView } from '@/components/amendments/amendments-view';

export const metadata: Metadata = { title: 'Avenants' };

export default async function AmendmentsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const ctx = await getTenantContext();
  const supabase = await supabaseServer();
  const tenantId = ctx.tenant.id;

  const quote = await supabase.from('quotes').select('id,number,title,currency,status,total,tax_amount,client_id').eq('id', id).eq('tenant_id', tenantId).maybeSingle();
  if (quote.error) throw new Error(quote.error.message);
  if (!quote.data) notFound();
  const q = quote.data;

  const [initial, client, items, invoices] = await Promise.all([
    loadQuoteAmendments(supabase, id),
    q.client_id ? supabase.from('clients').select('name').eq('id', q.client_id).eq('tenant_id', tenantId).maybeSingle() : Promise.resolve(null),
    fetchAll((from, to) => supabase.from('quote_items').select('id,label').eq('quote_id', id).order('position').order('created_at').order('id').range(from, to)),
    supabase.from('invoices').select('id', { count: 'exact', head: true }).eq('quote_id', id).neq('status', 'void').neq('mode', 'balance'),
  ]);
  if (invoices.error) throw new Error(invoices.error.message);
  // Un devis non accepté sans avenant n'a rien à montrer ici
  if (q.status !== 'accepted' && initial.amendments.length === 0) notFound();

  return (
    <AmendmentsView
      quote={{ id: q.id, number: q.number, title: q.title, currency: q.currency, status: q.status, total: Number(q.total), tax_amount: Number(q.tax_amount), clientName: client?.data?.name ?? null, hasInvoices: (invoices.count ?? 0) > 0 }}
      initial={initial}
      baseItems={items.map((i) => ({ id: i.id, label: i.label }))}
    />
  );
}
