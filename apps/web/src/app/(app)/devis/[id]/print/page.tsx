import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { buildPrintDoc, isDocLang, printDocToPdfSpec, resolvePrintTemplate, sourceHash, translationContentSchema, type TranslationContent } from '@devispro/core';
import { getTenantContext } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { fetchAll } from '@/lib/paginate';
import { companyLogoUrl } from '@/lib/pdf/logo-url';
import { PrintDocument } from '@/components/print/render';
import { PrintToolbar } from '@/components/print/print-toolbar';

export const metadata: Metadata = { title: 'Devis — impression' };

/**
 * Version imprimable (A4) : « Imprimer » → « Enregistrer au format PDF » dans le navigateur (zéro dépendance, rendu
 * identique partout, y compris sur téléphone). Cinq modèles (`components/print/*`), logo/couleur/coordonnées/mentions
 * de l'entreprise (`company_profiles`) ; le choix du modèle passe par l'adresse (`?modele=`) et peut être mémorisé.
 *
 * `?lang=en` imprime la traduction anglaise enregistrée (libellés fixes du document + titre, conditions et
 * désignations traduits). Les montants viennent toujours de la base : une traduction ne peut pas modifier un prix.
 */
export default async function PrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ lang?: string; modele?: string; signature?: string; mots?: string; detail?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const lang = isDocLang(sp.lang) ? sp.lang : 'fr';

  const ctx = await getTenantContext();
  const supabase = await supabaseServer();

  const quoteRes = await supabase.from('quotes').select('*').eq('id', id).eq('tenant_id', ctx.tenant.id).maybeSingle();
  if (quoteRes.error) throw new Error(quoteRes.error.message); // erreur réseau/serveur : écran d'erreur, pas « introuvable »
  const quote = quoteRes.data;
  if (!quote) notFound();
  const [items, sectionsRes, clientRes, translationRes, profileRes] = await Promise.all([
    // par tranches : PostgREST plafonne à 1000 lignes sans erreur, et les lignes imprimées doivent s'additionner au total
    fetchAll((from, to) => supabase.from('quote_items').select('*').eq('quote_id', id).order('position').order('created_at').order('id').range(from, to)),
    supabase.from('quote_sections').select('id, title, position').eq('quote_id', id).order('position').order('created_at').limit(200),
    quote.client_id ? supabase.from('clients').select('*').eq('id', quote.client_id).maybeSingle() : Promise.resolve({ data: null, error: null }),
    lang === 'en'
      ? supabase.from('quote_translations').select('*').eq('quote_id', id).eq('lang', 'en').maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    supabase.from('company_profiles').select('*').eq('tenant_id', ctx.tenant.id).maybeSingle(),
  ]);
  const failed = sectionsRes.error ?? clientRes.error ?? translationRes.error ?? profileRes.error;
  if (failed) throw new Error(failed.message);
  const profile = profileRes.data;

  // Traduction (anglais) : contenu validé + état (relue ? à jour ?)
  let tr: TranslationContent | null = null;
  let warning: string | null = null;
  if (lang === 'en') {
    const row = translationRes.data;
    const parsed = row ? translationContentSchema.safeParse(row.content) : null;
    if (!row || !parsed?.success) {
      warning = "Aucune traduction anglaise enregistrée pour ce devis : le contenu est affiché en français. Ouvrez le devis → « Traduire en anglais ».";
    } else {
      tr = parsed.data;
      const current = await sourceHash({
        title: quote.title.trim(),
        notes: quote.notes?.trim() || null,
        items: items.map((i) => ({ id: i.id, label: i.label.trim(), unit: i.unit.trim() || 'u' })),
      });
      if (row.source_hash !== current) warning = 'Le devis a été modifié depuis la traduction : certaines lignes peuvent être en français ou périmées. Ouvrez « Traduire en anglais » pour la mettre à jour.';
      else if (!row.reviewed) warning = "Cette traduction n'a pas encore été relue. Relisez-la (devis → « Traduire en anglais ») avant de l'envoyer au client.";
    }
  }

  const flag = (v: string | undefined) => (v === '1' ? true : v === '0' ? false : undefined);
  const doc = buildPrintDoc({
    lang,
    tenantName: ctx.tenant.name,
    profile,
    client: clientRes.data,
    quote,
    items,
    sections: sectionsRes.data ?? [],
    translation: tr,
    override: {
      template: sp.modele ? resolvePrintTemplate(sp.modele) : undefined,
      signature: flag(sp.signature),
      words: flag(sp.mots),
      breakdown: flag(sp.detail),
    },
  });
  const savedTemplate = resolvePrintTemplate(profile?.template);
  const pdf = printDocToPdfSpec(doc, companyLogoUrl(ctx.tenant.id, ctx.logoVersion));

  return (
    <div lang={lang} className="mx-auto max-w-[210mm]">
      <PrintToolbar
        template={doc.options.template}
        savedTemplate={savedTemplate}
        signature={doc.options.showSignature}
        words={doc.options.showWords}
        breakdown={doc.options.showBreakdown}
        hasBreakdown={doc.lines.some((l) => l.breakdown)}
        canSaveDefault={ctx.role === 'owner' || ctx.role === 'admin'}
        pdf={pdf}
      />
      {warning ? (
        <p role="alert" className="no-print mb-4 rounded-lg border border-amber-500/50 bg-amber-50 p-3 text-sm text-amber-900">
          ⚠ {warning}
        </p>
      ) : null}
      {!profile && (ctx.role === 'owner' || ctx.role === 'admin') ? (
        <p className="no-print mb-4 rounded-lg border border-line bg-surface p-3 text-sm text-muted">
          Ajoutez votre logo, vos coordonnées et vos moyens de paiement dans « Logo et couleurs » : ils apparaîtront sur tous vos devis.
        </p>
      ) : null}
      <div className="print-exact bg-white p-8 shadow-sm print:p-0 print:shadow-none">
        <PrintDocument doc={doc} />
      </div>
    </div>
  );
}
