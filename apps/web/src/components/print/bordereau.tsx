import { makeFormat, tint, type PrintDoc } from '@devispro/core';
import { BreakdownAnnex, ClientLines, CompanyLines, Closing, Logo, Payment, Terms } from './shared';
import { LineRows } from './line-rows';

/**
 * Bordereau : quadrillage complet façon « devis quantitatif et estimatif » de chantier. Lots en bandes grisées avec numéro,
 * « Total » sous chaque lot, total général HT, montant en lettres encadré. Pensé pour les gros œuvre et les marchés.
 */
export function Bordereau({ doc }: { doc: PrintDoc }) {
  const f = makeFormat(doc);
  const { accent } = doc.options;
  const { L, totals: t } = doc;
  const grid = 'border border-slate-700';
  const head = tint(accent, 0.16);
  const band = tint(accent, 0.09);
  return (
    <div className="text-[13px] text-slate-900">
      <header className="grid grid-cols-[1fr_auto] gap-4">
        <div className="flex items-start gap-3">
          <Logo doc={doc} />
          <div>
            <h1 className="text-xl font-bold uppercase">{doc.company.name}</h1>
            {doc.company.tagline ? <p className="text-xs">{doc.company.tagline}</p> : null}
            <CompanyLines doc={doc} className="mt-1 text-[11px] leading-snug text-slate-600" />
          </div>
        </div>
        <table className="h-fit border-collapse text-xs">
          <tbody>
            <tr>
              <td className={`${grid} px-2 py-1 font-semibold`} style={{ background: head }}>
                {L.quote} N°
              </td>
              <td className={`${grid} px-2 py-1 font-mono`}>{doc.quote.number}</td>
            </tr>
            <tr>
              <td className={`${grid} px-2 py-1 font-semibold`} style={{ background: head }}>
                {L.issuedOn}
              </td>
              <td className={`${grid} px-2 py-1`}>{f.date(doc.quote.issuedOn)}</td>
            </tr>
            {doc.quote.validUntil ? (
              <tr>
                <td className={`${grid} px-2 py-1 font-semibold`} style={{ background: head }}>
                  {L.validUntil}
                </td>
                <td className={`${grid} px-2 py-1`}>{f.date(doc.quote.validUntil)}</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </header>

      <h2 className={`${grid} mt-4 py-2 text-center text-base font-bold uppercase tracking-wide`} style={{ background: head }}>
        {L.quote}
      </h2>

      <section className={`${grid} border-t-0 grid grid-cols-2 text-xs`}>
        <div className="border-r border-slate-700 p-2">
          <p className="mb-0.5 font-semibold uppercase text-slate-500">{L.client}</p>
          <ClientLines doc={doc} />
        </div>
        <div className="p-2">
          <p className="mb-0.5 font-semibold uppercase text-slate-500">{L.subject}</p>
          <p className="font-semibold">{doc.quote.title}</p>
        </div>
      </section>

      <table className="mt-3 w-full border-collapse text-[12px]">
        <thead>
          <tr style={{ background: head }}>
            <th className={`${grid} w-14 px-2 py-1.5 text-center`}>{L.lineNo}</th>
            <th className={`${grid} px-2 py-1.5 text-left`}>{L.description}</th>
            <th className={`${grid} w-14 px-2 py-1.5 text-center`}>{L.qty}</th>
            <th className={`${grid} w-14 px-2 py-1.5 text-center`}>{L.unit}</th>
            <th className={`${grid} w-28 px-2 py-1.5 text-center`}>{L.unitPrice}</th>
            <th className={`${grid} w-28 px-2 py-1.5 text-center`}>{L.total}</th>
          </tr>
        </thead>
        <tbody>
          <LineRows
            doc={doc}
            f={f}
            cell={`${grid} px-2 py-1`}
            row="break-inside-avoid"
            unitClass="whitespace-nowrap"
            noClass="text-center font-mono text-[11px]"
            lotHeadClass="font-bold uppercase"
            lotHeadStyle={{ background: band }}
            lotTotalClass="font-bold"
            lotTotalStyle={{ background: band }}
          />
        </tbody>
      </table>

      <table className="ml-auto mt-3 w-full max-w-[80mm] border-collapse text-[12px] break-inside-avoid">
        <tbody>
          <tr>
            <td className={`${grid} px-2 py-1 font-semibold`}>{L.subtotal}</td>
            <td className={`${grid} px-2 py-1 text-right tabular-nums`}>{f.money(t.subtotal)}</td>
          </tr>
          {t.discount > 0 ? (
            <tr>
              <td className={`${grid} px-2 py-1`}>
                {L.discount} ({f.pct(t.discountPct)})
              </td>
              <td className={`${grid} px-2 py-1 text-right tabular-nums`}>− {f.money(t.discount)}</td>
            </tr>
          ) : null}
          {t.tvaRate > 0 ? (
            <tr>
              <td className={`${grid} px-2 py-1`}>
                {L.vat} ({f.pct(t.tvaRate)})
              </td>
              <td className={`${grid} px-2 py-1 text-right tabular-nums`}>{f.money(t.tax)}</td>
            </tr>
          ) : null}
          <tr style={{ background: head }}>
            <td className={`${grid} px-2 py-1.5 font-bold uppercase`}>{t.tvaRate > 0 ? L.totalInclVat : L.total}</td>
            <td className={`${grid} px-2 py-1.5 text-right font-bold tabular-nums`}>{f.money(t.total)}</td>
          </tr>
        </tbody>
      </table>

      {doc.options.showWords && doc.amountWords ? (
        <p className={`${grid} mt-3 p-2 text-[12px] break-inside-avoid`}>
          {L.amountWordsLead} : <strong>{doc.amountWords}</strong>.
        </p>
      ) : null}

      <Terms doc={doc} sizeClass="text-xs" />
      <Payment doc={doc} sizeClass="text-xs" />
      <Closing doc={doc} lineClass="border-t border-slate-700" />
      <BreakdownAnnex doc={doc} />
    </div>
  );
}
