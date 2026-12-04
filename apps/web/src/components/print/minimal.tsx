import { makeFormat, type PrintDoc } from '@devispro/core';
import { AmountWords, BreakdownAnnex, ClientLines, CompanyLines, Logo, Payment, QuoteDates, SectionTitle, Closing, Terms, Totals } from './shared';

/** Minimal : aucun aplat de couleur, fins traits, beaucoup d'espace. La couleur d'accent ne sert qu'au titre et au total. */
export function Minimal({ doc }: { doc: PrintDoc }) {
  const f = makeFormat(doc);
  const { accent } = doc.options;
  const { L } = doc;
  const label = 'mb-1 text-[10px] font-medium uppercase tracking-[0.18em] text-slate-400';
  return (
    <div className="text-slate-800">
      <header className="flex items-start justify-between gap-6 pb-8">
        <div>
          <Logo doc={doc} className="mb-3 max-h-14 max-w-[40mm] object-contain" />
          <h1 className="text-lg font-semibold tracking-tight">{doc.company.name}</h1>
          {doc.company.tagline ? <p className="text-xs text-slate-500">{doc.company.tagline}</p> : null}
          <CompanyLines doc={doc} className="mt-2 text-xs leading-relaxed text-slate-500" />
        </div>
        <div className="text-right">
          <p className="text-4xl font-light tracking-tight" style={{ color: accent }}>
            {L.quote}
          </p>
          <p className="mt-1 font-mono text-xs text-slate-500">{doc.quote.number}</p>
          <QuoteDates doc={doc} className="mt-2 text-xs text-slate-500" />
        </div>
      </header>

      <section className="mb-8 grid grid-cols-2 gap-8 text-sm">
        <div>
          <SectionTitle className={label}>{L.client}</SectionTitle>
          <ClientLines doc={doc} />
        </div>
        <div>
          <SectionTitle className={label}>{L.subject}</SectionTitle>
          <p className="font-medium">{doc.quote.title}</p>
        </div>
      </section>

      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-slate-300 text-left text-[10px] uppercase tracking-[0.14em] text-slate-400">
            <th className="w-8 py-2 pr-2 font-medium">{L.lineNo}</th>
            <th className="py-2 pr-2 font-medium">{L.description}</th>
            <th className="py-2 pr-2 text-right font-medium">{L.qty}</th>
            <th className="py-2 pr-2 font-medium">{L.unit}</th>
            <th className="py-2 pr-2 text-right font-medium">{L.unitPrice}</th>
            <th className="py-2 text-right font-medium">{L.total}</th>
          </tr>
        </thead>
        <tbody>
          {doc.lines.map((l) => (
            <tr key={l.n} className="break-inside-avoid border-b border-slate-100">
              <td className="py-2.5 pr-2 text-slate-400">{l.n}</td>
              <td className="py-2.5 pr-2">{l.label}</td>
              <td className="py-2.5 pr-2 text-right tabular-nums">{f.qty(l.qty)}</td>
              <td className="py-2.5 pr-2 text-slate-500">{l.unit}</td>
              <td className="py-2.5 pr-2 text-right tabular-nums">{f.money(l.unitPrice)}</td>
              <td className="py-2.5 text-right tabular-nums">{f.money(l.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <Totals doc={doc} strong={{ borderTop: '1px solid #cbd5e1', color: accent }} />
      <AmountWords doc={doc} className="mt-5 text-xs text-slate-600 break-inside-avoid" />
      <Terms doc={doc} titleClass={label} />
      <Payment doc={doc} titleClass={label} />
      <Closing doc={doc} titleClass={label} lineClass="border-t border-slate-300"  footerClass="mt-10 text-center text-[10px] leading-relaxed text-slate-400 whitespace-pre-line break-inside-avoid" />
      <BreakdownAnnex doc={doc} headStyle={{ color: accent }} />
    </div>
  );
}
