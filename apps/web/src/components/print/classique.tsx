import { makeFormat, type PrintDoc } from '@devispro/core';
import { AmountWords, BreakdownAnnex, ClientLines, CompanyLines, Logo, Payment, QuoteDates, SectionTitle, Closing, Terms, Totals } from './shared';

/** Classique : sobre et lisible, en-tête sur deux colonnes, tableau à en-tête de couleur d'accent. */
export function Classique({ doc }: { doc: PrintDoc }) {
  const f = makeFormat(doc);
  const { accent, onAccent } = doc.options;
  const { L } = doc;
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
            {L.quote}
          </p>
          <p className="font-mono text-sm">{doc.quote.number}</p>
          <QuoteDates doc={doc} />
        </div>
      </header>

      <section className="my-6 grid grid-cols-2 gap-6 text-sm">
        <div>
          <SectionTitle>{L.client}</SectionTitle>
          <ClientLines doc={doc} />
        </div>
        <div>
          <SectionTitle>{L.subject}</SectionTitle>
          <p className="font-semibold">{doc.quote.title}</p>
        </div>
      </section>

      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="text-left" style={{ background: accent, color: onAccent }}>
            <th className="w-10 px-3 py-2 font-medium">{L.lineNo}</th>
            <th className="px-3 py-2 font-medium">{L.description}</th>
            <th className="px-3 py-2 text-right font-medium">{L.qty}</th>
            <th className="px-3 py-2 font-medium">{L.unit}</th>
            <th className="px-3 py-2 text-right font-medium">{L.unitPrice}</th>
            <th className="px-3 py-2 text-right font-medium">{L.total}</th>
          </tr>
        </thead>
        <tbody>
          {doc.lines.map((l) => (
            <tr key={l.n} className="break-inside-avoid border-b border-slate-200">
              <td className="px-3 py-2 text-slate-500">{l.n}</td>
              <td className="px-3 py-2">{l.label}</td>
              <td className="px-3 py-2 text-right tabular-nums">{f.qty(l.qty)}</td>
              <td className="px-3 py-2">{l.unit}</td>
              <td className="px-3 py-2 text-right tabular-nums">{f.money(l.unitPrice)}</td>
              <td className="px-3 py-2 text-right tabular-nums">{f.money(l.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <Totals doc={doc} strong={{ borderTop: `2px solid ${accent}`, color: accent }} />
      <AmountWords doc={doc} />
      <Terms doc={doc} />
      <Payment doc={doc} />
      <Closing doc={doc}  />
      <BreakdownAnnex doc={doc} headStyle={{ color: accent }} />
    </div>
  );
}
