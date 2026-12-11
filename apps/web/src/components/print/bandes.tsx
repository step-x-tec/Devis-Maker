import { makeFormat, tint, type PrintDoc } from '@devispro/core';
import { BreakdownAnnex, ClientLines, CompanyLines, Closing, Logo, Payment, Terms } from './shared';
import { LineRows } from './line-rows';

/**
 * Bandes : grand bandeau de couleur en tête, lots en bandes pleines avec leur sous-total, barre « Net à payer ».
 * Lecture rapide pour les devis de plusieurs lots ou phases (fournitures, main d'œuvre, finitions).
 */
export function Bandes({ doc }: { doc: PrintDoc }) {
  const f = makeFormat(doc);
  const { accent, onAccent } = doc.options;
  const { L, totals: t } = doc;
  const soft = tint(accent, 0.08);
  return (
    <div className="text-sm text-slate-900">
      <header className="-mx-[10mm] -mt-[10mm] flex items-center justify-between gap-6 px-[10mm] py-6" style={{ background: accent, color: onAccent }}>
        <div className="flex items-center gap-3">
          <Logo doc={doc} className="max-h-14 max-w-[36mm] rounded bg-white/90 object-contain p-1" />
          <div>
            <h1 className="text-xl font-bold">{doc.company.name}</h1>
            {doc.company.tagline ? <p className="text-xs opacity-90">{doc.company.tagline}</p> : null}
          </div>
        </div>
        <div className="text-right">
          <p className="text-3xl font-extrabold tracking-tight">{L.quote}</p>
          <p className="font-mono text-sm opacity-95">{doc.quote.number}</p>
        </div>
      </header>

      <section className="mt-5 grid grid-cols-3 gap-5 text-xs">
        <div>
          <p className="mb-1 font-semibold uppercase tracking-wide" style={{ color: accent }}>
            {L.company}
          </p>
          <CompanyLines doc={doc} className="text-xs leading-relaxed text-slate-700" />
        </div>
        <div>
          <p className="mb-1 font-semibold uppercase tracking-wide" style={{ color: accent }}>
            {L.client}
          </p>
          <div className="text-xs leading-relaxed">
            <ClientLines doc={doc} />
          </div>
        </div>
        <div>
          <p className="mb-1 font-semibold uppercase tracking-wide" style={{ color: accent }}>
            {L.subject}
          </p>
          <p className="font-semibold">{doc.quote.title}</p>
          <p className="mt-1 text-slate-600">
            {L.issuedOn} {f.date(doc.quote.issuedOn)}
          </p>
          {doc.quote.validUntil ? (
            <p className="text-slate-600">
              {L.validUntil} {f.date(doc.quote.validUntil)}
            </p>
          ) : null}
        </div>
      </section>

      <table className="mt-5 w-full border-collapse text-[13px]">
        <thead>
          <tr className="text-xs uppercase tracking-wide text-slate-500">
            <th className="w-12 border-b-2 px-2 py-1.5 text-left font-semibold" style={{ borderColor: accent }}>
              {L.lineNo}
            </th>
            <th className="border-b-2 px-2 py-1.5 text-left font-semibold" style={{ borderColor: accent }}>
              {L.description}
            </th>
            <th className="w-14 border-b-2 px-2 py-1.5 text-right font-semibold" style={{ borderColor: accent }}>
              {L.qty}
            </th>
            <th className="w-16 border-b-2 px-2 py-1.5 text-left font-semibold" style={{ borderColor: accent }}>
              {L.unit}
            </th>
            <th className="w-28 border-b-2 px-2 py-1.5 text-right font-semibold" style={{ borderColor: accent }}>
              {L.unitPrice}
            </th>
            <th className="w-28 border-b-2 px-2 py-1.5 text-right font-semibold" style={{ borderColor: accent }}>
              {L.total}
            </th>
          </tr>
        </thead>
        <tbody>
          <LineRows
            doc={doc}
            f={f}
            cell="px-2 py-1.5"
            row="break-inside-avoid border-b border-slate-200"
            unitClass="whitespace-nowrap"
            noClass="text-slate-400"
            accentStyle={{ color: accent }}
            lotHeadClass="font-bold uppercase text-xs tracking-wide"
            lotHeadStyle={{ background: accent, color: onAccent }}
            lotTotalClass="text-xs"
            lotTotalStyle={{ background: soft, color: accent }}
          />
        </tbody>
      </table>

      <div className="mt-4 ml-auto w-[78mm] break-inside-avoid text-sm">
        <div className="flex justify-between border-b border-slate-200 py-1.5">
          <span>{L.subtotal}</span>
          <span className="tabular-nums">{f.money(t.subtotal)}</span>
        </div>
        {t.discount > 0 ? (
          <div className="flex justify-between border-b border-slate-200 py-1.5">
            <span>
              {L.discount} ({f.pct(t.discountPct)})
            </span>
            <span className="tabular-nums">− {f.money(t.discount)}</span>
          </div>
        ) : null}
        <div className="flex justify-between border-b border-slate-200 py-1.5">
          <span>
            {L.vat} ({f.pct(t.tvaRate)})
          </span>
          <span className="tabular-nums">{f.money(t.tax)}</span>
        </div>
        <div className="mt-2 flex items-baseline justify-between rounded-[3px] px-3 py-2.5 text-base font-bold" style={{ background: accent, color: onAccent }}>
          <span>{L.totalInclVat}</span>
          <span className="tabular-nums">{f.money(t.total)}</span>
        </div>
      </div>

      {doc.options.showWords && doc.amountWords ? (
        <p className="mt-4 rounded-[3px] px-3 py-2 text-xs break-inside-avoid" style={{ background: soft }}>
          {L.amountWordsLead} : <strong>{doc.amountWords}</strong>.
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-6 [&>section]:mt-5">
        <Terms doc={doc} sizeClass="text-xs" titleClass="mb-1 text-xs font-semibold uppercase tracking-wide" />
        <Payment doc={doc} sizeClass="text-xs" titleClass="mb-1 text-xs font-semibold uppercase tracking-wide" />
      </div>
      <Closing doc={doc} lineClass="border-t-2" />
      <BreakdownAnnex doc={doc} headStyle={{ color: accent }} />
    </div>
  );
}
