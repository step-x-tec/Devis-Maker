import { COMPONENT_KIND_LABELS, MATERIAL_FLAG_LABEL, PROJECT_STATUS_LABEL, invoiceFormat, type PrintDoc, type SiteReport } from '@devispro/core';
import { ClientLines, CompanyLines, FooterNote, Logo, SectionTitle } from './shared';

const qty = (n: number) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 3 }).format(n);

/**
 * Rapport de chantier (A4). Deux versions : « internal » (dépenses, marge, matériaux, main d'œuvre) et « client »
 * (avancement des travaux seulement : aucun coût, aucune marge). `doc` ne sert qu'à l'identité (entreprise, client, couleur).
 */
export function SiteReportDocument({ doc, report, mode, today }: { doc: PrintDoc; report: SiteReport; mode: 'internal' | 'client'; today: string }) {
  const f = invoiceFormat(report.quote.currency);
  const { accent, onAccent } = doc.options;
  const r = report.result;
  const internal = mode === 'internal';
  const th = 'px-2 py-2 font-medium';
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
          <p className="text-2xl font-bold tracking-tight" style={{ color: accent }}>
            RAPPORT DE CHANTIER
          </p>
          <p className="text-sm text-slate-600">Établi le {f.date(today)}</p>
          {internal ? <p className="mt-1 text-xs font-semibold text-red-700">Document interne : ne pas remettre au client</p> : null}
        </div>
      </header>

      <section className="my-6 grid grid-cols-2 gap-6 text-sm">
        <div>
          <SectionTitle>Chantier</SectionTitle>
          <p className="font-semibold">{report.project.name}</p>
          <p>
            {PROJECT_STATUS_LABEL[report.project.status]} · début le {f.date(report.project.startedOn)}
          </p>
          {report.project.dueOn ? <p>Échéance le {f.date(report.project.dueOn)}</p> : null}
          <p className="text-slate-600">
            Devis {report.quote.number} : {report.quote.title}
          </p>
        </div>
        <div>
          <SectionTitle>Client</SectionTitle>
          <ClientLines doc={doc} />
        </div>
      </section>

      <section className="break-inside-avoid">
        <SectionTitle>Avancement</SectionTitle>
        <div className="flex items-center gap-4">
          <div className="h-3 flex-1 overflow-hidden rounded bg-slate-200">
            <div className="h-full" style={{ width: `${Math.max(0, Math.min(100, r.progressPct))}%`, background: accent }} />
          </div>
          <p className="text-xl font-bold tabular-nums" style={{ color: accent }}>
            {Math.round(r.progressPct)} %
          </p>
        </div>
        <p className="mt-2 text-sm text-slate-600">
          Travaux réalisés : {f.money(r.earnedHT)} sur {f.money(r.contractHT)} (hors taxes, remise du devis comprise).
        </p>
      </section>

      <section className="mt-6">
        <SectionTitle>Avancement par ligne</SectionTitle>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="text-left" style={{ background: accent, color: onAccent }}>
              <th className={th}>Désignation</th>
              <th className={`${th} text-right`}>Quantité</th>
              <th className={`${th} text-right`}>Avancement</th>
              <th className={`${th} text-right`}>Montant HT</th>
            </tr>
          </thead>
          <tbody>
            {report.lines.map((l, i) => (
              <tr key={i} className="break-inside-avoid border-b border-slate-200 align-top">
                <td className="px-2 py-1.5">{l.label}</td>
                <td className="px-2 py-1.5 text-right whitespace-nowrap tabular-nums">
                  {qty(l.qty)} {l.unit}
                </td>
                <td className="px-2 py-1.5 text-right tabular-nums">{Math.round(l.pct)} %</td>
                <td className="px-2 py-1.5 text-right whitespace-nowrap tabular-nums">{f.money(l.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {internal ? (
        <>
          <section className="mt-6 break-inside-avoid text-sm">
            <SectionTitle>Bilan financier à ce jour (hors taxes)</SectionTitle>
            <table className="w-full border-collapse">
              <tbody>
                <Row label="Travaux réalisés" value={f.money(r.earnedHT)} />
                <Row label="Dépenses notées" value={f.money(r.spent)} />
                {r.verdict === 'unknown' ? (
                  <Row label="Marge" value={r.unknownReason === 'no_expenses' ? 'Non calculable : aucune dépense notée' : 'Non calculable : aucun avancement saisi'} strong />
                ) : (
                  <Row label="Marge à ce jour" value={`${f.money(r.margin)}${r.marginPct != null ? ` (${r.marginPct} %)` : ''}`} strong />
                )}
                {r.forecastMargin != null ? <Row label="Marge attendue à la fin (au rythme actuel)" value={f.money(r.forecastMargin)} /> : null}
              </tbody>
            </table>
            {r.verdict === 'loss' && r.worstKind ? (
              <p className="mt-2 text-xs text-red-700">
                Poste qui dépasse le plus : {COMPONENT_KIND_LABELS[r.worstKind.kind].toLowerCase()} ({f.money(r.worstKind.over)} de plus que prévu à ce stade).
              </p>
            ) : null}
          </section>

          {report.expenses.length > 0 ? (
            <section className="mt-6">
              <SectionTitle>Dépenses</SectionTitle>
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b-2 border-slate-300 text-left text-xs text-slate-600">
                    <th className="py-1.5 pr-2 font-medium">Date</th>
                    <th className="py-1.5 pr-2 font-medium">Détail</th>
                    <th className="py-1.5 pr-2 font-medium">Nature</th>
                    <th className="py-1.5 text-right font-medium">Montant</th>
                  </tr>
                </thead>
                <tbody>
                  {report.expenses.map((e, i) => (
                    <tr key={i} className="break-inside-avoid border-b border-slate-200 align-top">
                      <td className="py-1.5 pr-2 whitespace-nowrap">{f.date(e.incurred_on)}</td>
                      <td className="py-1.5 pr-2">
                        {e.label}
                        {e.supplier ? <span className="text-slate-600"> · {e.supplier}</span> : null}
                      </td>
                      <td className="py-1.5 pr-2 whitespace-nowrap">{COMPONENT_KIND_LABELS[e.kind]}</td>
                      <td className="py-1.5 text-right whitespace-nowrap tabular-nums">{f.money(e.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ) : null}

          {report.materials.some((m) => m.purchased > 0 || m.used > 0) ? (
            <section className="mt-6">
              <SectionTitle>Matériaux : prévu, acheté, utilisé</SectionTitle>
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b-2 border-slate-300 text-left text-xs text-slate-600">
                    <th className="py-1.5 pr-2 font-medium">Matériau</th>
                    <th className="py-1.5 pr-2 text-right font-medium">Prévu</th>
                    <th className="py-1.5 pr-2 text-right font-medium">Acheté</th>
                    <th className="py-1.5 pr-2 text-right font-medium">Utilisé</th>
                    <th className="py-1.5 text-right font-medium">Reste</th>
                  </tr>
                </thead>
                <tbody>
                  {report.materials.map((m) => (
                    <tr key={m.itemId} className="break-inside-avoid border-b border-slate-200 align-top">
                      <td className="py-1.5 pr-2">
                        {m.label}
                        {m.flag ? <span className="text-xs text-red-700"> · {MATERIAL_FLAG_LABEL[m.flag]}</span> : null}
                      </td>
                      <td className="py-1.5 pr-2 text-right whitespace-nowrap tabular-nums">
                        {qty(m.planned)} {m.unit}
                      </td>
                      <td className="py-1.5 pr-2 text-right tabular-nums">{qty(m.purchased)}</td>
                      <td className="py-1.5 pr-2 text-right tabular-nums">{qty(m.used)}</td>
                      <td className="py-1.5 text-right font-semibold tabular-nums">{qty(m.stock)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ) : null}

          {report.people.length > 0 ? (
            <section className="mt-6 break-inside-avoid">
              <SectionTitle>Main d&apos;œuvre par personne</SectionTitle>
              <table className="w-full border-collapse text-sm">
                <tbody>
                  {report.people.map((p) => (
                    <tr key={p.key} className="border-b border-slate-200">
                      <td className="py-1.5 pr-2">{p.name}</td>
                      <td className="py-1.5 pr-2 text-right text-slate-600">{p.days != null ? `${p.days} jour${p.days > 1 ? 's' : ''}` : ''}</td>
                      <td className="py-1.5 text-right whitespace-nowrap tabular-nums">{f.money(p.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ) : null}
        </>
      ) : null}

      <FooterNote doc={doc} />
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <tr className={`border-b border-slate-200 ${strong ? 'font-semibold' : ''}`}>
      <td className="py-1.5 pr-3">{label}</td>
      <td className="py-1.5 text-right tabular-nums">{value}</td>
    </tr>
  );
}
