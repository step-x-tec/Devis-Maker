import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTenantContext } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { fetchAll } from '@/lib/paginate';
import { marketTotals } from '@devispro/core';
import { loadAcceptedAmendments } from '@/lib/amendment-data';
import { loadSituationProgress } from '@/lib/situation-data';
import { BillingView } from '@/components/billing/billing-view';

export const metadata: Metadata = { title: 'Facturation' };

export default async function BillingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const ctx = await getTenantContext();
  const supabase = await supabaseServer();
  const tenantId = ctx.tenant.id;

  const quote = await supabase
    .from('quotes')
    .select('id,number,title,total,tax_amount,currency,status,client_id,tva_rate,discount_pct')
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .maybeSingle();
  if (quote.error) throw new Error(quote.error.message);
  if (!quote.data) notFound();
  const q = quote.data;

  const [invoices, client, profile] = await Promise.all([
    fetchAll((from, to) => supabase.from('invoices').select('*').eq('quote_id', id).order('position').order('created_at').order('id').range(from, to)),
    q.client_id ? supabase.from('clients').select('name, phone').eq('id', q.client_id).eq('tenant_id', tenantId).maybeSingle() : Promise.resolve(null),
    supabase.from('company_profiles').select('payment_info').eq('tenant_id', tenantId).maybeSingle(),
  ]);
  // Un devis non accepté et sans facture n'a rien à facturer : retour à l'éditeur plutôt qu'une page vide
  if (q.status !== 'accepted' && invoices.length === 0) notFound();

  // Avancement du chantier lié (si démarré) : base de la facture de situation. Inutile si le devis n'est pas accepté.
  // Marché = devis + avenants acceptés : c'est lui le plafond de facturation (la base applique le même calcul)
  const accepted = await loadAcceptedAmendments(supabase, [id]);
  const market = marketTotals({ total: Number(q.total), tax_amount: Number(q.tax_amount) }, accepted.amendments);
  const situation = q.status === 'accepted' ? await loadSituationProgress(supabase, tenantId, id, Number(q.tva_rate), Number(q.discount_pct), accepted.lines) : null;

  const ids = invoices.map((i) => i.id);
  const payments = ids.length
    ? await fetchAll((from, to) =>
        supabase.from('payments').select('*').in('invoice_id', ids).order('paid_on', { ascending: false }).order('created_at', { ascending: false }).order('id').range(from, to),
      )
    : [];

  return (
    <BillingView
      quote={{ id: q.id, number: q.number, title: q.title, total: market.total, tax_amount: market.tax, amendmentCount: accepted.amendments.length, currency: q.currency, status: q.status, clientName: client?.data?.name ?? null, clientPhone: client?.data?.phone ?? null, payInfo: profile.data?.payment_info ?? null }}
      initialInvoices={invoices}
      initialPayments={payments}
      situation={situation}
    />
  );
}
