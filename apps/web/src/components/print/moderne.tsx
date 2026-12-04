import { makeFormat, tint, type PrintDoc } from '@devispro/core';
import { AmountWords, BreakdownAnnex, ClientLines, CompanyLines, Logo, Payment, QuoteDates, SectionTitle, Closing, Terms, Totals } from './shared';

/** Moderne : bandeau de couleur plein, deux cartes d'information, lignes alternées, total dans un encadré de couleur. */
export function Moderne({ doc }: { doc: PrintDoc }) {
  const f = makeFormat(doc);
  const { accent, onAccent } = doc.options;
  const { L } = doc;
  const soft = tint(accent, 0.07);
  return (
    <div className="text-slate-900">
      <header className="flex items-center justify-between gap-6 rounded-xl px-6 py-5" style={{ background: accent, color: onAccent }}>
        <div className="flex items-center gap-4">
          {doc.company.logo ? (
            <span className="grid place-items-center rounded-lg bg-white p-1.5">
              <Logo doc={doc} className="max-h-14 max-w-[36mm] object-contain" />
            </span>
          ) : null}
          <div>
            <h1 className="text-xl font-bold leading-tight">{doc.company.name}</h1>
            {doc.company.tagline ? <p className="text-xs opacity-90">{doc.company.tagline}</p> : null}
            <CompanyLines doc={doc} className="mt-1 text-[11px] leading-snug opacity-90" />
          </div>
        </div>
        <div className="text-right">
          <p className="text-3xl font-extrabold tracking-wide">{L.quote}</p>
          <p className="font-mono text-sm opacity-90">{doc.quote.number}</p>
        </div>
      </header>

      <section className="my-5 grid grid-cols-2 gap-4 text-sm">
        <div className="rounded-xl p-4" style={{ background: soft }}>
          <SectionTitle style={{ color: accent }} className="mb-1 text-xs font-bold uppercase tracking-wide">
            {L.client}
          </SectionTitle>
          <ClientLines doc={doc} />
        </div>
        <div className="rounded-xl p-4" style={{ background: soft }}>
          <SectionTitle style={{ color: accent }} className="mb-1 text-xs font-bold uppercase tracking-wide">
            {L.subject}
          </SectionTitle>
          <p className="font-semibold">{doc.quote.title}</p>
          <QuoteDates doc={doc} className="mt-1 text-xs text-slate-600" />
        </div>
      </section>

      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="text-left" style={{ color: accent, borderBottom: `2px solid ${accent}` }}>
            <th className="w-10 px-3 py-2 font-semibold">{L.lineNo}</th>
            <th className="px-3 py-2 font-semibold">{L.description}</th>
            <th className="px-3 py-2 text-right font-semibold">{L.qty}</th>
            <th className="px-3 py-2 font-semibold">{L.unit}</th>
            <th className="px-3 py-2 text-right font-semibold">{L.unitPrice}</th>
            <th className="px-3 py-2 text-right font-semibold">{L.total}</th>
          </tr>
        </thead>
        <tbody>
          {doc.lines.map((l, i) => (
            <tr key={l.n} className="break-inside-avoid" style={i % 2 === 1 ? { background: soft } : undefined}>
              <td className="px-3 py-2 text-slate-500">{l.n}</td>
              <td className="px-3 py-2">{l.label}</td>
              <td className="px-3 py-2 text-right tabular-nums">{f.qty(l.qty)}</td>
              <td className="px-3 py-2">{l.unit}</td>
              <td className="px-3 py-2 text-right tabular-nums">{f.money(l.unitPrice)}</td>
              <td className="px-3 py-2 text-right font-medium tabular-nums">{f.money(l.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="ml-auto mt-5 w-full max-w-xs break-inside-avoid overflow-hidden rounded-xl border text-sm" style={{ borderColor: accent }}>
        <Totals doc={doc} className="space-y-1.5 p-3" strong={{ margin: '8px -12px -12px', padding: '10px 12px', background: accent, color: onAccent }} />
      </div>
      <AmountWords doc={doc} />
      <Terms doc={doc} titleClass="mb-1 text-xs font-bold uppercase tracking-wide text-slate-500" />
      <Payment doc={doc} titleClass="mb-1 text-xs font-bold uppercase tracking-wide text-slate-500" />
      <Closing doc={doc} lineClass="border-t-2 border-slate-300"  />
      <BreakdownAnnex doc={doc} headStyle={{ color: accent }} />
    </div>
  );
}
