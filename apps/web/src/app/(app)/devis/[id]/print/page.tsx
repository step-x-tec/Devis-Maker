import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  DOC_LABELS,
  formatDate,
  formatMoney,
  isDocLang,
  sourceHash,
  translateUnit,
  translationContentSchema,
  type TranslationContent,
} from '@devispro/core';
import { getTenantContext } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { PrintButton } from '@/components/quotes/print-button';

export const metadata: Metadata = { title: 'Devis — impression' };

/**
 * Version imprimable (A4) : « Imprimer » → « Enregistrer au format PDF » dans le navigateur.
 * Zéro dépendance, rendu identique partout. Les modèles personnalisables (@react-pdf/renderer) arrivent en phase 1.5.
 *
 * `?lang=en` imprime la traduction anglaise enregistrée (libellés fixes du document + titre, conditions et
 * désignations traduits). Les montants viennent toujours de la base : une traduction ne peut pas modifier un prix.
 */
export default async function PrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ lang?: string }>;
}) {
  const { id } = await params;
  const { lang: langParam } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const lang = isDocLang(langParam) ? langParam : 'fr';
  const L = DOC_LABELS[lang];

  const ctx = await getTenantContext();
  const supabase = await supabaseServer();

  const { data: quote } = await supabase.from('quotes').select('*').eq('id', id).eq('tenant_id', ctx.tenant.id).maybeSingle();
  if (!quote) notFound();
  const [{ data: items }, { data: client }, translationRes] = await Promise.all([
    supabase.from('quote_items').select('*').eq('quote_id', id).order('position').order('created_at'),
    quote.client_id ? supabase.from('clients').select('*').eq('id', quote.client_id).maybeSingle() : Promise.resolve({ data: null }),
    lang === 'en'
      ? supabase.from('quote_translations').select('*').eq('quote_id', id).eq('lang', 'en').maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const lines = items ?? [];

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
        items: lines.map((i) => ({ id: i.id, label: i.label.trim(), unit: i.unit.trim() || 'u' })),
      });
      if (row.source_hash !== current) warning = 'Le devis a été modifié depuis la traduction : certaines lignes peuvent être en français ou périmées. Ouvrez « Traduire en anglais » pour la mettre à jour.';
      else if (!row.reviewed) warning = "Cette traduction n'a pas encore été relue. Relisez-la (devis → « Traduire en anglais ») avant de l'envoyer au client.";
    }
  }

  const trItems = new Map((tr?.items ?? []).map((i) => [i.id, i]));
  const title = tr?.title?.trim() || quote.title;
  const notes = tr ? tr.notes?.trim() || quote.notes : quote.notes;
  const pct = (n: number) => (lang === 'en' ? `${n}%` : `${n} %`);
  const money = (n: number) => formatMoney(n, quote.currency, L.locale);

  return (
    <div lang={lang} className="mx-auto max-w-[210mm] bg-white p-8 text-slate-900 shadow-sm print:p-0 print:shadow-none">
      <div className="no-print mb-6 space-y-3">
        {warning ? (
          <p role="alert" className="rounded-lg border border-amber-500/50 bg-amber-50 p-3 text-sm text-amber-900">
            ⚠ {warning}
          </p>
        ) : null}
        <div className="flex justify-end">
          <PrintButton />
        </div>
      </div>

      <header className="flex items-start justify-between gap-6 border-b-2 border-slate-900 pb-5">
        <div>
          <h1 className="text-2xl font-bold">{ctx.tenant.name}</h1>
        </div>
        <div className="text-right">
          <p className="text-3xl font-bold tracking-tight">{L.quote}</p>
          <p className="font-mono text-sm">{quote.number}</p>
          <p className="text-sm text-slate-600">
            {L.issuedOn} {formatDate(quote.issued_on, L.locale)}
          </p>
          {quote.valid_until ? (
            <p className="text-sm text-slate-600">
              {L.validUntil} {formatDate(quote.valid_until, L.locale)}
            </p>
          ) : null}
        </div>
      </header>

      <section className="my-6 grid grid-cols-2 gap-6 text-sm">
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{L.client}</p>
          {client ? (
            <>
              <p className="font-semibold">{client.name}</p>
              {client.address ? <p>{client.address}</p> : null}
              {client.phone ? <p>{client.phone}</p> : null}
              {client.email ? <p>{client.email}</p> : null}
              {client.tax_id ? (
                <p>
                  {L.taxId} : {client.tax_id}
                </p>
              ) : null}
            </>
          ) : (
            <p className="text-slate-500">—</p>
          )}
        </div>
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{L.subject}</p>
          <p className="font-semibold">{title}</p>
          <p className="text-slate-500">
            {L.status} : {L.statusLabel[quote.status]}
          </p>
        </div>
      </section>

      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="bg-slate-900 text-left text-white">
            <th className="px-3 py-2 font-medium">{L.description}</th>
            <th className="px-3 py-2 text-right font-medium">{L.qty}</th>
            <th className="px-3 py-2 font-medium">{L.unit}</th>
            <th className="px-3 py-2 text-right font-medium">{L.unitPrice}</th>
            <th className="px-3 py-2 text-right font-medium">{L.total}</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((it) => {
            const t = trItems.get(it.id);
            const label = lang === 'en' && t?.label?.trim() ? t.label : it.label;
            const unit = lang === 'en' ? translateUnit(it.unit) : it.unit;
            return (
              <tr key={it.id} className="border-b border-slate-200 break-inside-avoid">
                <td className="px-3 py-2">{label}</td>
                <td className="px-3 py-2 text-right tabular-nums">{Number(it.qty)}</td>
                <td className="px-3 py-2">{unit}</td>
                <td className="px-3 py-2 text-right tabular-nums">{money(Number(it.unit_price))}</td>
                <td className="px-3 py-2 text-right tabular-nums">{money(Math.round(Number(it.qty) * Number(it.unit_price) * 100) / 100)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* Les montants viennent de la base (calculés par le serveur), jamais recalculés ici */}
      <div className="ml-auto mt-6 w-full max-w-xs space-y-1.5 text-sm break-inside-avoid">
        <div className="flex justify-between">
          <span>{L.subtotal}</span>
          <span className="tabular-nums">{money(Number(quote.subtotal))}</span>
        </div>
        {Number(quote.discount_amount) > 0 ? (
          <div className="flex justify-between">
            <span>
              {L.discount} ({pct(Number(quote.discount_pct))})
            </span>
            <span className="tabular-nums">− {money(Number(quote.discount_amount))}</span>
          </div>
        ) : null}
        <div className="flex justify-between">
          <span>
            {L.vat} ({pct(Number(quote.tva_rate))})
          </span>
          <span className="tabular-nums">{money(Number(quote.tax_amount))}</span>
        </div>
        <div className="flex justify-between border-t-2 border-slate-900 pt-2 text-base font-bold">
          <span>{L.totalInclVat}</span>
          <span className="tabular-nums">{money(Number(quote.total))}</span>
        </div>
      </div>

      {notes ? (
        <section className="mt-8 break-inside-avoid text-sm">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{L.terms}</p>
          <p className="whitespace-pre-wrap">{notes}</p>
        </section>
      ) : null}

      <section className="mt-12 grid grid-cols-2 gap-10 text-sm break-inside-avoid">
        <div>
          <p className="mb-14 text-xs font-semibold uppercase tracking-wide text-slate-500">{L.company}</p>
          <div className="border-t border-slate-400" />
        </div>
        <div>
          <p className="mb-14 text-xs font-semibold uppercase tracking-wide text-slate-500">{L.approval}</p>
          <div className="border-t border-slate-400" />
        </div>
      </section>
    </div>
  );
}
