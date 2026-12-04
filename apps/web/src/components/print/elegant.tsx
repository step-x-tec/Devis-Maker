import { makeFormat, type PrintDoc } from '@devispro/core';
import { AmountWords, BreakdownAnnex, ClientLines, CompanyLines, Logo, Payment, QuoteDates, SectionTitle, Closing, Terms, Totals } from './shared';

/** Élégant : cadre fin, en-tête centré, capitales espacées, caractères à empattements (polices système : aucun téléchargement). */
export function Elegant({ doc }: { doc: PrintDoc }) {
  const f = makeFormat(doc);
  const { accent } = doc.options;
  const { L } = doc;
  const label = 'mb-1 text-[10px] font-semibold uppercase tracking-[0.22em]';
  return (
    <div className="border p-8 font-serif text-slate-900" style={{ borderColor: accent }}>
      <header className="text-center">
        {doc.company.logo ? (
          <div className="mb-2 flex justify-center">
            <Logo doc={doc} className="max-h-16 max-w-[44mm] object-contain" />
          </div>
        ) : null}
        <h1 className="text-xl font-semibold uppercase tracking-[0.25em]" style={{ color: accent }}>
          {doc.company.name}
        </h1>
        {doc.company.tagline ? <p className="mt-1 text-sm italic text-slate-600">{doc.company.tagline}</p> : null}
        <CompanyLines doc={doc} className="mt-2 text-xs leading-relaxed text-slate-600" />
        <div className="mx-auto mt-4 h-px w-24" style={{ background: accent }} />
        <p className="mt-3 text-2xl uppercase tracking-[0.4em]">{L.quote}</p>
        <p className="mt-1 font-mono text-xs text-slate-600">{doc.quote.number}</p>
      </header>

      <section className="my-6 grid grid-cols-2 gap-8 text-sm">
        <div>
          <SectionTitle className={label} style={{ color: accent }}>
            {L.client}
          </SectionTitle>
          <ClientLines doc={doc} />
        </div>
        <div className="text-right">
          <SectionTitle className={label} style={{ color: accent }}>
            {L.subject}
          </SectionTitle>
          <p className="font-semibold">{doc.quote.title}</p>
          <QuoteDates doc={doc} className="mt-1 text-xs text-slate-600" />
        </div>
      </section>

      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="text-left text-[11px] uppercase tracking-[0.12em]" style={{ borderTop: `1px solid ${accent}`, borderBottom: `1px solid ${accent}`, color: accent }}>
            <th className="w-8 px-2 py-2 font-semibold">{L.lineNo}</th>
            <th className="px-2 py-2 font-semibold">{L.description}</th>
            <th className="px-2 py-2 text-right font-semibold">{L.qty}</th>
            <th className="px-2 py-2 font-semibold">{L.unit}</th>
            <th className="px-2 py-2 text-right font-semibold">{L.unitPrice}</th>
            <th className="px-2 py-2 text-right font-semibold">{L.total}</th>
          </tr>
        </thead>
        <tbody>
          {doc.lines.map((l) => (
            <tr key={l.n} className="break-inside-avoid border-b border-slate-200">
              <td className="px-2 py-2 text-slate-500">{l.n}</td>
              <td className="px-2 py-2">{l.label}</td>
              <td className="px-2 py-2 text-right tabular-nums">{f.qty(l.qty)}</td>
              <td className="px-2 py-2">{l.unit}</td>
              <td className="px-2 py-2 text-right tabular-nums">{f.money(l.unitPrice)}</td>
              <td className="px-2 py-2 text-right tabular-nums">{f.money(l.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <Totals doc={doc} strong={{ borderTop: `1px double ${accent}`, borderBottom: `1px double ${accent}`, padding: '8px 0', color: accent }} />
      <AmountWords doc={doc} className="mt-4 text-sm italic break-inside-avoid" />
      <Terms doc={doc} titleClass={`${label} text-slate-500`} />
      <Payment doc={doc} titleClass={`${label} text-slate-500`} />
      <Closing doc={doc} titleClass={`${label} text-slate-500`} lineClass="border-t border-slate-500"  footerClass="mt-8 border-t border-slate-300 pt-3 text-center text-[10px] italic leading-relaxed text-slate-500 whitespace-pre-line break-inside-avoid" />
      <BreakdownAnnex doc={doc} headStyle={{ color: accent }} />
    </div>
  );
}
