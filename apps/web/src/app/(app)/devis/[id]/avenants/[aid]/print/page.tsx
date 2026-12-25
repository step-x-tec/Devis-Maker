import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { amendmentToPrintSource, buildPrintDoc, isDocLang, marketTotals, printDocToPdfSpec, resolvePrintTemplate, type AmendmentStatus } from '@devispro/core';
import { getTenantContext } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { companyLogoUrl } from '@/lib/pdf/logo-url';
import { loadQuoteAmendments } from '@/lib/amendment-data';
import { PrintDocument } from '@/components/print/render';
import { InvoiceToolbar } from '@/components/print/invoice-toolbar';

export const metadata: Metadata = { title: 'Avenant — impression' };

/**
 * Version imprimable (A4) d'un avenant : mêmes modèles que le devis (`?modele=` pour en essayer un autre), titre « Avenant »,
 * moins-values en négatif, rappel du montant du marché sous le document. Un avenant accepté est figé : le document ne bouge plus.
 */
export default async function AmendmentPrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; aid: string }>;
  searchParams: Promise<{ lang?: string; modele?: string }>;
}) {
  const { id, aid } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id) || !/^[0-9a-f-]{36}$/i.test(aid)) notFound();
  const lang = isDocLang(sp.lang) ? sp.lang : 'fr';

  const ctx = await getTenantContext();
  const supabase = await supabaseServer();
  const tenantId = ctx.tenant.id;

  const [quoteRes, profileRes, data] = await Promise.all([
    supabase.from('quotes').select('id,number,total,tax_amount,client_id').eq('id', id).eq('tenant_id', tenantId).maybeSingle(),
    supabase.from('company_profiles').select('*').eq('tenant_id', tenantId).maybeSingle(),
    loadQuoteAmendments(supabase, id),
  ]);
  if (quoteRes.error) throw new Error(quoteRes.error.message);
  if (profileRes.error) throw new Error(profileRes.error.message);
  const quote = quoteRes.data;
  const a = data.amendments.find((x) => x.id === aid);
  if (!quote || !a) notFound();

  const clientRes = quote.client_id ? await supabase.from('clients').select('name,address,phone,email,tax_id').eq('id', quote.client_id).eq('tenant_id', tenantId).maybeSingle() : null;
  if (clientRes?.error) throw new Error(clientRes.error.message);

  // Marché une fois CET avenant accepté : devis + avenants déjà acceptés + celui-ci
  const market = marketTotals(
    { total: Number(quote.total), tax_amount: Number(quote.tax_amount) },
    data.amendments.map((x) => ({ status: (x.id === a.id ? 'accepted' : x.status) as AmendmentStatus, total: x.total, tax_amount: x.tax_amount })),
  );

  const src = amendmentToPrintSource(
    {
      amendment: { number: a.number, title: a.title, reason: a.reason, issued_on: a.accepted_on ?? a.issued_on, currency: a.currency, tva_rate: a.tva_rate, subtotal: a.subtotal, tax_amount: a.tax_amount, total: a.total },
      items: data.items.filter((i) => i.amendment_id === a.id).map((i) => ({ id: i.id, label: i.label, unit: i.unit, qty: i.qty, unit_price: i.unit_price, sign: i.sign, position: i.position })),
      quoteNumber: quote.number,
      marketTotal: market.total,
    },
    { lang, tenantName: ctx.tenant.name, style: profileRes.data, client: clientRes?.data ?? null },
  );
  const doc = buildPrintDoc({ ...src, override: sp.modele ? { template: resolvePrintTemplate(sp.modele) } : undefined });
  const status = a.status as AmendmentStatus;

  return (
    <div lang={lang} className="mx-auto max-w-[210mm]">
      <InvoiceToolbar quoteId={quote.id} back="avenants" backLabel="Avenants" pdf={printDocToPdfSpec(doc, companyLogoUrl(tenantId, ctx.logoVersion))} />
      {status !== 'accepted' ? (
        <p role="status" className="no-print mb-4 rounded-lg border border-amber-500/50 bg-amber-50 p-3 text-sm text-amber-900">
          {status === 'void' ? 'Cet avenant est annulé : ne l’envoyez plus au client.' : status === 'rejected' ? 'Cet avenant a été refusé par le client.' : 'Cet avenant n’est pas encore accepté : le marché rappelé en bas suppose son accord.'}
        </p>
      ) : null}
      <div className="print-exact bg-white p-8 shadow-sm print:p-0 print:shadow-none">
        <PrintDocument doc={doc} />
        {doc.notice ? <p className="mt-6 border-t border-slate-300 pt-3 text-center text-[11px] font-medium italic text-slate-700">{doc.notice}</p> : null}
      </div>
    </div>
  );
}
