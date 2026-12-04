import { makeFormat, type PrintDoc } from '@devispro/core';
import { AmountWords, BreakdownAnnex, ClientLines, CompanyLines, Logo, Payment, QuoteDates, SectionTitle, Closing, Terms, Totals } from './shared';

/** Compact : police et marges réduites pour tenir sur moins de pages (devis de 30 lignes et plus). */
export function Compact({ doc }: { doc: PrintDoc }) {
  const f = makeFormat(doc);
  const { accent, onAccent } = doc.options;
  const { L } = doc;
  return (
    <div className="text-[11px] leading-snug text-slate-900">
      <header className="flex items-start justify-between gap-4 border-b pb-3" style={{ borderColor: accent }}>
        <div className="flex items-start gap-3">
          <Logo doc={doc} className="max-h-11 max-w-[30mm] object-contain" />
          <div>
            <h1 className="text-base font-bold">{doc.company.name}</h1>
            {doc.company.tagline ? <p className="text-slate-600">{doc.company.tagline}</p> : null}
            <CompanyLines doc={doc} className="text-[10px] leading-snug text-slate-600" />
          </div>
        </div>
        <div className="text-right">
          <p className="text-xl font-bold" style={{ color: accent }}>
            {L.quote} <span className="font-mono text-sm text-slate-900">{doc.quote.number}</span>
          </p>
          <QuoteDates doc={doc} className="text-[10px] text-slate-600" />
        </div>
      </header>

      <section className="my-3 grid grid-cols-2 gap-4">
        <div>
          <SectionTitle className="mb-0.5 text-[9px] font-semibold uppercase tracking-wide text-slate-500">{L.client}</SectionTitle>
          <ClientLines doc={doc} />
        </div>
        <div>
          <SectionTitle className="mb-0.5 text-[9px] font-semibold uppercase tracking-wide text-slate-500">{L.subject}</SectionTitle>
          <p className="font-semibold">{doc.quote.title}</p>
        </div>
      </section>

      <table className="w-full border-collapse">
        <thead>
          <tr className="text-left" style={{ background: accent, color: onAccent }}>
            <th className="w-7 px-1.5 py-1 font-medium">{L.lineNo}</th>
            <th className="px-1.5 py-1 font-medium">{L.description}</th>
            <th className="px-1.5 py-1 text-right font-medium">{L.qty}</th>
            <th className="px-1.5 py-1 font-medium">{L.unit}</th>
            <th className="px-1.5 py-1 text-right font-medium">{L.unitPriceShort}</th>
            <th className="px-1.5 py-1 text-right font-medium">{L.total}</th>
          </tr>
        </thead>
        <tbody>
          {doc.lines.map((l) => (
            <tr key={l.n} className="break-inside-avoid border-b border-slate-200">
              <td className="px-1.5 py-1 text-slate-500">{l.n}</td>
              <td className="px-1.5 py-1">{l.label}</td>
              <td className="px-1.5 py-1 text-right tabular-nums">{f.qty(l.qty)}</td>
              <td className="px-1.5 py-1">{l.unit}</td>
              <td className="px-1.5 py-1 text-right tabular-nums">{f.money(l.unitPrice)}</td>
              <td className="px-1.5 py-1 text-right tabular-nums">{f.money(l.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <Totals doc={doc} className="ml-auto mt-3 w-full max-w-[16rem] space-y-1 text-[11px] break-inside-avoid" strong={{ borderTop: `2px solid ${accent}`, color: accent }} />
      <AmountWords doc={doc} className="mt-2 text-[11px] break-inside-avoid" />
      <Terms doc={doc} sizeClass="text-[11px]" titleClass="mb-0.5 text-[9px] font-semibold uppercase tracking-wide text-slate-500" />
      <Payment doc={doc} sizeClass="text-[11px]" titleClass="mb-0.5 text-[9px] font-semibold uppercase tracking-wide text-slate-500" />
      <Closing doc={doc} titleClass="text-[9px] font-semibold uppercase tracking-wide text-slate-500"  footerClass="mt-4 border-t border-slate-200 pt-2 text-center text-[9px] leading-snug text-slate-500 whitespace-pre-line break-inside-avoid" />
      <BreakdownAnnex doc={doc} headStyle={{ color: accent }} />
    </div>
  );
}
