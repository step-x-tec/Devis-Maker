import { makeFormat, tint, type PrintDoc } from '@devispro/core';
import { BreakdownAnnex, ClientLines, CompanyLines, Closing, Logo, Payment, Terms } from './shared';
import { LineRows } from './line-rows';

/**
 * Cadres : blocs encadrés (numéro et dates, client, objet), tableau quadrillé léger, totaux dans un cadre et cadre
 * « Bon pour acceptation » avec zone de signature. Le style des devis d'auto-entrepreneur et de PME de services.
 */
export function Cadres({ doc }: { doc: PrintDoc }) {
  const f = makeFormat(doc);
  const { accent, onAccent } = doc.options;
  const { L, totals: t } = doc;
  const box = 'rounded-[3px] border border-slate-300';
  const soft = tint(accent, 0.1);
  return (
    <div className="text-sm text-slate-900">
      <header className="flex items-start justify-between gap-6">
        <div className="flex items-start gap-3">
          <Logo doc={doc} />
          <div>
            <h1 className="text-xl font-bold" style={{ color: accent }}>
              {doc.company.name}
            </h1>
            {doc.company.tagline ? <p className="text-xs text-slate-600">{doc.company.tagline}</p> : null}
            <CompanyLines doc={doc} className="mt-1 text-xs leading-relaxed text-slate-600" />
          </div>
        </div>
        <div className={`${box} w-[62mm] shrink-0 overflow-hidden text-xs`}>
          <p className="px-3 py-1.5 text-center text-sm font-bold tracking-wide" style={{ background: accent, color: onAccent }}>
            {L.quote} N° {doc.quote.number}
          </p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 px-3 py-2">
            <dt className="text-slate-500">{L.issuedOn}</dt>
            <dd className="text-right font-medium">{f.date(doc.quote.issuedOn)}</dd>
            {doc.quote.validUntil ? (
              <>
                <dt className="text-slate-500">{L.validUntil}</dt>
                <dd className="text-right font-medium">{f.date(doc.quote.validUntil)}</dd>
              </>
            ) : null}
          </dl>
        </div>
      </header>

      <section className="mt-5 grid grid-cols-2 gap-4">
        <div className={`${box} p-3`}>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide" style={{ color: accent }}>
            {L.client}
          </p>
          <ClientLines doc={doc} />
        </div>
        <div className={`${box} p-3`}>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide" style={{ color: accent }}>
            {L.subject}
          </p>
          <p className="font-semibold">{doc.quote.title}</p>
        </div>
      </section>

      <table className="mt-5 w-full border-collapse text-[13px]">
        <thead>
          <tr style={{ background: accent, color: onAccent }}>
            <th className="w-12 border border-slate-300 px-2 py-2 text-center font-semibold">{L.lineNo}</th>
            <th className="border border-slate-300 px-2 py-2 text-left font-semibold">{L.description}</th>
            <th className="w-14 border border-slate-300 px-2 py-2 text-right font-semibold">{L.qty}</th>
            <th className="w-16 border border-slate-300 px-2 py-2 text-left font-semibold">{L.unit}</th>
            <th className="w-28 border border-slate-300 px-2 py-2 text-right font-semibold">{L.unitPrice}</th>
            <th className="w-28 border border-slate-300 px-2 py-2 text-right font-semibold">{L.total}</th>
          </tr>
        </thead>
        <tbody>
          <LineRows
            doc={doc}
            f={f}
            cell="border border-slate-300 px-2 py-1.5"
            row="break-inside-avoid"
            unitClass="whitespace-nowrap"
            noClass="text-center text-slate-500"
            accentStyle={{ color: accent }}
            lotHeadClass="font-bold uppercase text-xs"
            lotHeadStyle={{ background: soft, color: accent }}
            lotTotalClass="text-xs"
            lotTotalStyle={{ background: soft }}
          />
        </tbody>
      </table>

      <div className="mt-4 grid grid-cols-[1fr_auto] items-start gap-6">
        <div>
          {doc.options.showWords && doc.amountWords ? (
            <p className={`${box} p-3 text-xs break-inside-avoid`}>
              {L.amountWordsLead} : <strong>{doc.amountWords}</strong>.
            </p>
          ) : null}
        </div>
        <dl className={`${box} w-[72mm] overflow-hidden text-sm break-inside-avoid`}>
          <div className="flex justify-between px-3 py-1.5">
            <dt>{L.subtotal}</dt>
            <dd className="tabular-nums">{f.money(t.subtotal)}</dd>
          </div>
          {t.discount > 0 ? (
            <div className="flex justify-between px-3 py-1.5">
              <dt>
                {L.discount} ({f.pct(t.discountPct)})
              </dt>
              <dd className="tabular-nums">− {f.money(t.discount)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between px-3 py-1.5">
            <dt>
              {L.vat} ({f.pct(t.tvaRate)})
            </dt>
            <dd className="tabular-nums">{f.money(t.tax)}</dd>
          </div>
          <div className="flex justify-between px-3 py-2 text-base font-bold" style={{ background: accent, color: onAccent }}>
            <dt>{L.totalInclVat}</dt>
            <dd className="tabular-nums">{f.money(t.total)}</dd>
          </div>
        </dl>
      </div>

      <Terms doc={doc} sizeClass="text-xs" titleClass="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500" />
      <Payment doc={doc} sizeClass="text-xs" />
      {doc.options.showSignature ? (
        <section className={`${box} mt-6 grid h-32 grid-cols-2 break-inside-avoid text-xs`}>
          <div className="border-r border-slate-300 p-3">
            <p className="font-semibold uppercase tracking-wide text-slate-500">{L.company}</p>
          </div>
          <div className="p-3">
            <p className="font-semibold uppercase tracking-wide text-slate-500">{L.approval}</p>
          </div>
        </section>
      ) : null}
      <Closing doc={{ ...doc, options: { ...doc.options, showSignature: false } }} />
      <BreakdownAnnex doc={doc} headStyle={{ color: accent }} />
    </div>
  );
}
