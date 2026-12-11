import * as React from 'react';
import { makeFormat, type PrintDoc } from '@devispro/core';

/** Briques communes aux modèles d'impression. Composants purs (aucun hook) : rendus côté serveur et dans l'aperçu des réglages. */

export function Logo({ doc, className }: { doc: PrintDoc; className?: string }) {
  if (!doc.company.logo) return null;
  // Data-URL validée (PNG/JPEG/WebP) à la lecture du profil : jamais de SVG ni d'URL externe
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={doc.company.logo} alt={doc.company.name} className={className ?? 'max-h-16 max-w-[42mm] object-contain'} />;
}

/** Adresse, contacts et identifiants légaux de l'entreprise (lignes vides omises). */
export function CompanyLines({ doc, className }: { doc: PrintDoc; className?: string }) {
  const c = doc.company;
  const ids = [c.taxId ? `${doc.L.taxIdShort} : ${c.taxId}` : null, c.registrationNo ? `${doc.L.registration} : ${c.registrationNo}` : null].filter(Boolean);
  const contacts = [c.phone, c.email, c.website].filter(Boolean);
  return (
    <div className={className ?? 'text-xs leading-relaxed text-slate-600'}>
      {c.address ? <p className="whitespace-pre-line">{c.address}</p> : null}
      {contacts.length > 0 ? <p>{contacts.join(' · ')}</p> : null}
      {ids.length > 0 ? <p>{ids.join(' · ')}</p> : null}
    </div>
  );
}

export function ClientLines({ doc }: { doc: PrintDoc }) {
  const c = doc.client;
  if (!c) return <p className="text-slate-500">—</p>;
  return (
    <>
      <p className="font-semibold">{c.name}</p>
      {c.address ? <p className="whitespace-pre-line">{c.address}</p> : null}
      {c.phone ? <p>{c.phone}</p> : null}
      {c.email ? <p>{c.email}</p> : null}
      {c.taxId ? (
        <p>
          {doc.L.taxId} : {c.taxId}
        </p>
      ) : null}
    </>
  );
}

export function QuoteDates({ doc, className }: { doc: PrintDoc; className?: string }) {
  const f = makeFormat(doc);
  return (
    <div className={className ?? 'text-sm text-slate-600'}>
      <p>
        {doc.L.issuedOn} {f.date(doc.quote.issuedOn)}
      </p>
      {doc.quote.validUntil ? (
        <p>
          {doc.L.validUntil} {f.date(doc.quote.validUntil)}
        </p>
      ) : null}
    </div>
  );
}

/** Totaux : toujours ceux de la base (jamais recalculés ici). `strong` = style de la ligne « Total TTC ». */
export function Totals({ doc, strong, className }: { doc: PrintDoc; strong?: React.CSSProperties; className?: string }) {
  const f = makeFormat(doc);
  const { totals: t, L } = doc;
  return (
    <div className={className ?? 'ml-auto mt-5 w-full max-w-xs space-y-1.5 text-sm break-inside-avoid'}>
      <div className="flex justify-between">
        <span>{L.subtotal}</span>
        <span className="tabular-nums">{f.money(t.subtotal)}</span>
      </div>
      {t.discount > 0 ? (
        <div className="flex justify-between">
          <span>
            {L.discount} ({f.pct(t.discountPct)})
          </span>
          <span className="tabular-nums">− {f.money(t.discount)}</span>
        </div>
      ) : null}
      <div className="flex justify-between">
        <span>
          {L.vat} ({f.pct(t.tvaRate)})
        </span>
        <span className="tabular-nums">{f.money(t.tax)}</span>
      </div>
      <div className="flex justify-between pt-2 text-base font-bold" style={strong}>
        <span>{L.totalInclVat}</span>
        <span className="tabular-nums">{f.money(t.total)}</span>
      </div>
    </div>
  );
}

/** « Arrêté le présent devis à la somme de … » (si activé et calculable). */
export function AmountWords({ doc, className }: { doc: PrintDoc; className?: string }) {
  if (!doc.options.showWords || !doc.amountWords) return null;
  return (
    <p className={className ?? 'mt-4 text-sm break-inside-avoid'}>
      {doc.L.amountWordsLead} : <strong>{doc.amountWords}</strong>.
    </p>
  );
}

export function SectionTitle({ children, className, style }: { children: React.ReactNode; className?: string; style?: React.CSSProperties }) {
  return (
    <p className={className ?? 'mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500'} style={style}>
      {children}
    </p>
  );
}

export function Terms({ doc, titleClass, sizeClass }: { doc: PrintDoc; titleClass?: string; sizeClass?: string }) {
  if (!doc.quote.notes) return null;
  return (
    <section className={`mt-6 break-inside-avoid ${sizeClass ?? 'text-sm'}`}>
      <SectionTitle className={titleClass}>{doc.L.terms}</SectionTitle>
      <p className="whitespace-pre-wrap">{doc.quote.notes}</p>
    </section>
  );
}

export function Payment({ doc, titleClass, sizeClass }: { doc: PrintDoc; titleClass?: string; sizeClass?: string }) {
  if (!doc.company.paymentInfo) return null;
  return (
    <section className={`mt-5 break-inside-avoid ${sizeClass ?? 'text-sm'}`}>
      <SectionTitle className={titleClass}>{doc.L.payment}</SectionTitle>
      <p className="whitespace-pre-wrap">{doc.company.paymentInfo}</p>
    </section>
  );
}

export function Signatures({ doc, titleClass, lineClass }: { doc: PrintDoc; titleClass?: string; lineClass?: string }) {
  if (!doc.options.showSignature) return null;
  return (
    <section className="mt-10 grid grid-cols-2 gap-10 text-sm break-inside-avoid">
      <div>
        <SectionTitle className={`mb-14 ${titleClass ?? 'text-xs font-semibold uppercase tracking-wide text-slate-500'}`}>{doc.L.company}</SectionTitle>
        <div className={lineClass ?? 'border-t border-slate-400'} />
      </div>
      <div>
        <SectionTitle className={`mb-14 ${titleClass ?? 'text-xs font-semibold uppercase tracking-wide text-slate-500'}`}>{doc.L.approval}</SectionTitle>
        <div className={lineClass ?? 'border-t border-slate-400'} />
      </div>
    </section>
  );
}

/**
 * Fin du document : signatures + mentions de bas de page, insécables ENSEMBLE. Sans ce regroupement, quand la page est
 * pleine, la mention de bas de page pouvait se retrouver seule sur une page quasi vide.
 */
export function Closing({ doc, titleClass, lineClass, footerClass }: { doc: PrintDoc; titleClass?: string; lineClass?: string; footerClass?: string }) {
  if (!doc.options.showSignature && !doc.company.footerText) return null;
  return (
    <div className="break-inside-avoid">
      <Signatures doc={doc} titleClass={titleClass} lineClass={lineClass} />
      <FooterNote doc={doc} className={footerClass} />
    </div>
  );
}

/** Mentions de bas de document (texte libre de l'entreprise). */
export function FooterNote({ doc, className }: { doc: PrintDoc; className?: string }) {
  if (!doc.company.footerText) return null;
  return <p className={className ?? 'mt-8 border-t border-slate-200 pt-3 text-center text-[10px] leading-relaxed text-slate-500 whitespace-pre-line break-inside-avoid'}>{doc.company.footerText}</p>;
}

/**
 * Annexe « détail des prix » (option, désactivée par défaut) : pour chaque ligne qui en a un, composants, déboursé,
 * frais généraux, marge et prix unitaire. ATTENTION : montre les coûts et la marge de l'entreprise au destinataire.
 */
export function BreakdownAnnex({ doc, headStyle }: { doc: PrintDoc; headStyle?: React.CSSProperties }) {
  if (!doc.options.showBreakdown) return null;
  const lines = doc.lines.filter((l) => l.breakdown);
  if (lines.length === 0) return null;
  const f = makeFormat(doc);
  const { L } = doc;
  return (
    <section className="break-before-page pt-2 text-xs">
      <h2 className="mb-4 text-base font-bold" style={headStyle}>
        {L.breakdownTitle} — {doc.quote.number}
      </h2>
      {lines.map((l) => {
        const b = l.breakdown!;
        return (
          <div key={l.n} className="mb-5 break-inside-avoid">
            <p className="mb-1 font-semibold">
              {l.no || l.n}. {l.label} <span className="font-normal text-slate-500">({f.qty(l.qty)} {l.unit})</span>
            </p>
            <table className="w-full border-collapse">
              <tbody>
                {b.components.map((c, i) => (
                  <tr key={i} className="border-b border-slate-200">
                    <td className="w-24 py-1 pr-2 text-slate-500">{L.kinds[c.kind]}</td>
                    <td className="py-1 pr-2">{c.label || '—'}</td>
                    <td className="py-1 pr-2 text-right tabular-nums">
                      {f.qty(c.qty)} {c.unit}
                    </td>
                    <td className="py-1 pr-2 text-right tabular-nums">{f.money(c.cost)}</td>
                    <td className="py-1 text-right tabular-nums">{f.money(c.amount)}</td>
                  </tr>
                ))}
                <tr>
                  <td colSpan={4} className="pt-1.5 text-right text-slate-600">
                    {L.directCost}
                  </td>
                  <td className="pt-1.5 text-right tabular-nums">{f.money(b.direct)}</td>
                </tr>
                {b.overhead > 0 ? (
                  <tr>
                    <td colSpan={4} className="text-right text-slate-600">
                      {L.overhead} ({f.pct(b.fgPct)})
                    </td>
                    <td className="text-right tabular-nums">{f.money(b.overhead)}</td>
                  </tr>
                ) : null}
                {b.margin > 0 ? (
                  <tr>
                    <td colSpan={4} className="text-right text-slate-600">
                      {L.margin} ({f.pct(b.marginPct)})
                    </td>
                    <td className="text-right tabular-nums">{f.money(b.margin)}</td>
                  </tr>
                ) : null}
                <tr className="font-semibold">
                  <td colSpan={4} className="pt-1 text-right">
                    {L.unitPrice}
                  </td>
                  <td className="pt-1 text-right tabular-nums">{f.money(b.unitPrice)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        );
      })}
    </section>
  );
}
