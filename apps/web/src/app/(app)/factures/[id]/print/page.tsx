import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { buildInvoiceDoc, buildPrintDoc, invoiceToPdfSpec, parseIssuer, parseRecipient, toIsoDate } from '@devispro/core';
import { getTenantContext } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { fetchAll } from '@/lib/paginate';
import { companyLogoUrl } from '@/lib/pdf/logo-url';
import { InvoiceDocument } from '@/components/print/invoice-document';
import { InvoiceToolbar } from '@/components/print/invoice-toolbar';

export const metadata: Metadata = { title: 'Facture — impression' };

/** Version imprimable (A4) d'une facture émise : « Imprimer » → « Enregistrer au format PDF » dans le navigateur. */
export default async function InvoicePrintPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const ctx = await getTenantContext();
  const supabase = await supabaseServer();
  const tenantId = ctx.tenant.id;

  const invRes = await supabase.from('invoices').select('*').eq('id', id).eq('tenant_id', tenantId).maybeSingle();
  if (invRes.error) throw new Error(invRes.error.message);
  const invoice = invRes.data;
  if (!invoice) notFound();

  const quoteRes = await supabase.from('quotes').select('*').eq('id', invoice.quote_id).eq('tenant_id', tenantId).maybeSingle();
  if (quoteRes.error) throw new Error(quoteRes.error.message);
  const quote = quoteRes.data;
  if (!quote) notFound();

  const [siblings, payments, clientRes, profileRes] = await Promise.all([
    fetchAll((from, to) => supabase.from('invoices').select('id,number,label,total,paid,status,due_on,position').eq('quote_id', quote.id).order('position').order('id').range(from, to)),
    fetchAll((from, to) => supabase.from('payments').select('*').eq('invoice_id', id).order('paid_on').order('created_at').order('id').range(from, to)),
    quote.client_id ? supabase.from('clients').select('*').eq('id', quote.client_id).eq('tenant_id', tenantId).maybeSingle() : Promise.resolve({ data: null, error: null }),
    supabase.from('company_profiles').select('*').eq('tenant_id', tenantId).maybeSingle(),
  ]);
  const failed = clientRes.error ?? profileRes.error;
  if (failed) throw new Error(failed.message);

  const inv = buildInvoiceDoc({
    invoice,
    siblings,
    payments,
    quote: { number: quote.number, title: quote.title, total: Number(quote.total), tva_rate: Number(quote.tva_rate), currency: quote.currency },
    today: toIsoDate(),
  });
  // Une tranche planifiée ou annulée n'est pas une facture : rien à imprimer
  if (!inv) notFound();

  // Identité légale (nom, adresse, n° fiscal, coordonnées, moyens de paiement, client) : celle figée À L'ÉMISSION, jamais les données du jour.
  // Le style (logo, couleur) reste celui du profil actuel. Facture sans instantané (cas improbable) : données actuelles.
  const issuer = parseIssuer(invoice.issuer);
  const recipient = parseRecipient(invoice.recipient);
  const live = profileRes.data;
  const profile = issuer
    ? {
        legal_name: issuer.legal_name,
        tagline: issuer.tagline,
        address: issuer.address,
        phone: issuer.phone,
        email: issuer.email,
        website: issuer.website,
        tax_id: issuer.tax_id,
        registration_no: issuer.registration_no,
        payment_info: issuer.payment_info,
        footer_text: issuer.footer_text,
        logo: live?.logo ?? null,
        accent: live?.accent ?? '#1e3a8a',
        template: live?.template ?? 'classique',
        show_signature: live?.show_signature ?? true,
        show_amount_words: live?.show_amount_words ?? true,
        show_breakdown: false,
      }
    : live;
  // Avec instantané : client figé (ou aucun client si le devis n'en avait pas) ; sans instantané : fiche actuelle
  const client = issuer
    ? recipient
      ? { name: recipient.name, address: recipient.address, phone: recipient.phone, email: recipient.email, tax_id: recipient.tax_id }
      : null
    : clientRes.data;
  const doc = buildPrintDoc({ lang: 'fr', tenantName: issuer?.name ?? ctx.tenant.name, profile, client, quote, items: [], translation: null });

  return (
    <div lang="fr" className="mx-auto max-w-[210mm]">
      <InvoiceToolbar quoteId={quote.id} pdf={invoiceToPdfSpec(doc, inv, companyLogoUrl(tenantId, ctx.logoVersion))} />
      {!profileRes.data && (ctx.role === 'owner' || ctx.role === 'admin') ? (
        <p className="no-print mb-4 rounded-lg border border-line bg-surface p-3 text-sm text-muted">
          Ajoutez votre logo, vos coordonnées et vos moyens de paiement dans « Logo et couleurs » : ils apparaîtront sur vos factures et vos devis.
        </p>
      ) : null}
      <div className="print-exact bg-white p-8 shadow-sm print:p-0 print:shadow-none">
        <InvoiceDocument doc={doc} inv={inv} />
      </div>
    </div>
  );
}
