import { invoiceFormat, type InvoiceDoc, type PrintDoc } from '@devispro/core';
import { ClientLines, CompanyLines, FooterNote, Logo, Payment, SectionTitle } from './shared';

const STATE_STAMP: Partial<Record<InvoiceDoc['state'], string>> = { paid: 'ACQUITTÉE' };

/**
 * Facture (A4) : identité de l'entreprise comme sur les devis (logo, couleur, coordonnées, moyens de paiement, mentions),
 * désignation de la tranche, HT / TVA / TTC, montant en lettres, situation du devis et paiements reçus.
 * `doc` ne sert qu'à l'identité (entreprise, client, couleur) ; tous les montants viennent de `inv`.
 */
export function InvoiceDocument({ doc, inv }: { doc: PrintDoc; inv: InvoiceDoc }) {
  const f = invoiceFormat(inv.currency);
  const { accent, onAccent } = doc.options;
  const stamp = STATE_STAMP[inv.state];
  return (
    <div className="text-slate-900">
      <header className="flex items-start justify-between gap-6 border-b-2 pb-5" style={{ borderColor: accent }}>
        <div className="flex items-start gap-4">
          <Logo doc={doc} />
          <div>
            <h1 className="text-2xl font-bold">{doc.company.name}</h1>
            {doc.company.tagline ? <p className="text-sm text-slate-600">{doc.company.tagline}</p> : null}
            <CompanyLines doc={doc} className="mt-1 text-xs leading-relaxed text-slate-600" />
          </div>
        </div>
        <div className="text-right">
          <p className="text-3xl font-bold tracking-tight" style={{ color: accent }}>
            FACTURE
          </p>
          <p className="font-mono text-sm">{inv.number}</p>
          <div className="text-sm text-slate-600">
            <p>Émise le {f.date(inv.issuedOn)}</p>
            {inv.dueOn ? <p>Échéance le {f.date(inv.dueOn)}</p> : null}
          </div>
        </div>
      </header>

      <section className="my-6 grid grid-cols-2 gap-6 text-sm">
        <div>
          <SectionTitle>Facturé à</SectionTitle>
          <ClientLines doc={doc} />
        </div>
        <div>
          <SectionTitle>Référence</SectionTitle>
          <p className="font-semibold">Devis {doc.quote.number}</p>
          <p>{doc.quote.title}</p>
        </div>
      </section>

      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="text-left" style={{ background: accent, color: onAccent }}>
            <th className="px-3 py-2 font-medium">Désignation</th>
            <th className="px-3 py-2 text-right font-medium">Montant HT</th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-b border-slate-200 align-top">
            <td className="px-3 py-3">
              <p className="font-medium">{inv.label}</p>
              <p className="text-xs text-slate-600">
                {inv.basis} · Devis {doc.quote.number} : {doc.quote.title}
              </p>
            </td>
            <td className="px-3 py-3 text-right tabular-nums">{f.money(inv.net)}</td>
          </tr>
        </tbody>
      </table>

      <div className="ml-auto mt-5 w-full max-w-xs space-y-1.5 text-sm break-inside-avoid">
        <div className="flex justify-between">
          <span>Total HT</span>
          <span className="tabular-nums">{f.money(inv.net)}</span>
        </div>
        <div className="flex justify-between">
          <span>TVA ({inv.tvaRate.toLocaleString('fr-FR')} %)</span>
          <span className="tabular-nums">{f.money(inv.tax)}</span>
        </div>
        <div className="flex justify-between pt-2 text-base font-bold" style={{ borderTop: `2px solid ${accent}`, color: accent }}>
          <span>Total TTC</span>
          <span className="tabular-nums">{f.money(inv.total)}</span>
        </div>
        {inv.paid > 0 ? (
          <>
            <div className="flex justify-between text-slate-600">
              <span>Déjà réglé</span>
              <span className="tabular-nums">− {f.money(inv.paid)}</span>
            </div>
            <div className="flex justify-between font-semibold">
              <span>Reste à payer</span>
              <span className="tabular-nums">{f.money(inv.remaining)}</span>
            </div>
          </>
        ) : null}
      </div>

      {stamp ? (
        <p className="mt-4 inline-block rounded border-2 px-3 py-1 text-sm font-bold tracking-widest" style={{ borderColor: accent, color: accent }}>
          {stamp}
        </p>
      ) : null}

      {doc.options.showWords && inv.amountWords ? (
        <p className="mt-4 text-sm break-inside-avoid">
          Arrêtée la présente facture à la somme de : <strong>{inv.amountWords}</strong>.
        </p>
      ) : null}

      {inv.payments.length > 0 ? (
        <section className="mt-6 break-inside-avoid text-sm">
          <SectionTitle>Paiements reçus</SectionTitle>
          <table className="w-full border-collapse">
            <tbody>
              {inv.payments.map((p, i) => (
                <tr key={i} className="border-b border-slate-200">
                  <td className="py-1.5 pr-3 whitespace-nowrap">{f.date(p.date)}</td>
                  <td className="py-1.5 pr-3">{p.method}</td>
                  <td className="py-1.5 text-right tabular-nums whitespace-nowrap">{f.money(p.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}

      <section className="mt-6 break-inside-avoid text-sm">
        <SectionTitle>Situation du devis</SectionTitle>
        <table className="w-full border-collapse">
          <tbody>
            <tr className="border-b border-slate-200">
              <td className="py-1.5">Montant du devis (TTC)</td>
              <td className="py-1.5 text-right tabular-nums">{f.money(inv.situation.quoteTotal)}</td>
            </tr>
            {inv.situation.rows.map((r) => (
              <tr key={r.number} className={`border-b border-slate-200 ${r.current ? 'font-semibold' : ''}`}>
                <td className="py-1.5">
                  {r.number} · {r.label}
                  {r.current ? ' (cette facture)' : ''}
                </td>
                <td className="py-1.5 text-right tabular-nums">{f.money(r.total)}</td>
              </tr>
            ))}
            <tr>
              <td className="py-1.5">Reste à facturer</td>
              <td className="py-1.5 text-right tabular-nums">{f.money(inv.situation.toInvoice)}</td>
            </tr>
          </tbody>
        </table>
      </section>

      {inv.notes ? (
        <section className="mt-5 break-inside-avoid text-sm">
          <SectionTitle>Notes</SectionTitle>
          <p className="whitespace-pre-wrap">{inv.notes}</p>
        </section>
      ) : null}
      <Payment doc={doc} />
      <FooterNote doc={doc} />
    </div>
  );
}
