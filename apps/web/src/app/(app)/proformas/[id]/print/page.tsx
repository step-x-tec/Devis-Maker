import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { buildPrintDoc, isDocLang, printDocToPdfSpec, proformaToPrintSource, resolvePrintTemplate, type ProformaStatus } from '@devispro/core';
import { getTenantContext } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { companyLogoUrl } from '@/lib/pdf/logo-url';
import { PrintDocument } from '@/components/print/render';
import { InvoiceToolbar } from '@/components/print/invoice-toolbar';

export const metadata: Metadata = { title: 'Pro forma — impression' };

/**
 * Version imprimable (A4) d'une pro forma émise. Tout vient de l'instantané figé à l'émission (lignes, prix, totaux,
 * identité de l'entreprise et du client) : modifier le devis ensuite ne change pas ce document. Seul le style (logo,
 * couleur, modèle) suit le profil actuel ; `?modele=` permet d'essayer un autre modèle.
 */
export default async function ProformaPrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ lang?: string; modele?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const lang = isDocLang(sp.lang) ? sp.lang : 'fr';

  const ctx = await getTenantContext();
  const supabase = await supabaseServer();
  const tenantId = ctx.tenant.id;

  const pfRes = await supabase.from('proformas').select('*').eq('id', id).eq('tenant_id', tenantId).maybeSingle();
  if (pfRes.error) throw new Error(pfRes.error.message);
  const pf = pfRes.data;
  if (!pf) notFound();

  const profileRes = await supabase.from('company_profiles').select('*').eq('tenant_id', tenantId).maybeSingle();
  if (profileRes.error) throw new Error(profileRes.error.message);
  const profile = profileRes.data;

  const src = proformaToPrintSource(
    { number: pf.number, status: pf.status as ProformaStatus, valid_until: pf.valid_until, issued_on: pf.issued_on, notes: pf.notes, snapshot: pf.snapshot, issuer: pf.issuer, recipient: pf.recipient },
    { lang, tenantName: ctx.tenant.name, style: profile },
  );
  // Un brouillon n'a ni numéro ni montants figés : rien à imprimer
  if (!src) notFound();
  const doc = buildPrintDoc({ ...src, override: sp.modele ? { template: resolvePrintTemplate(sp.modele) } : undefined });

  return (
    <div lang={lang} className="mx-auto max-w-[210mm]">
      <InvoiceToolbar quoteId={pf.quote_id} back="proforma" backLabel="Pro forma" pdf={printDocToPdfSpec(doc, companyLogoUrl(tenantId, ctx.logoVersion))} />
      {pf.status === 'void' ? (
        <p role="status" className="no-print mb-4 rounded-lg border border-amber-500/50 bg-amber-50 p-3 text-sm text-amber-900">
          Cette pro forma est annulée : ne l'envoyez plus au client.
        </p>
      ) : null}
      <div className="print-exact bg-white p-8 shadow-sm print:p-0 print:shadow-none">
        <PrintDocument doc={doc} />
        {doc.notice ? (
          <p className="mt-6 border-t border-slate-300 pt-3 text-center text-[11px] font-medium italic text-slate-700">{doc.notice}</p>
        ) : null}
      </div>
    </div>
  );
}
