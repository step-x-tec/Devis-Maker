import type * as React from 'react';
import type { PrintDoc, makeFormat } from '@devispro/core';

type Fmt = ReturnType<typeof makeFormat>;

export interface LineRowsProps {
  doc: PrintDoc;
  f: Fmt;
  /** Classes des cellules (le même gabarit que l'en-tête du modèle) ; `lastCell` : dernière colonne. */
  cell: string;
  lastCell?: string;
  /** Classes de la ligne (ex. liseré) ; `stripe` : fond des lignes impaires (modèle à lignes alternées). */
  row?: string;
  stripe?: string;
  noClass?: string;
  unitClass?: string;
  totalClass?: string;
  /** Style du titre de section et des sous-totaux (ex. couleur d'accent). */
  accentStyle?: React.CSSProperties;
}

/**
 * Lignes du devis : les articles d'abord, puis la main d'œuvre dans sa propre section.
 * Quand il y a de la main d'œuvre, chaque section a son sous-total (somme des lignes affichées ; le total TTC vient de la base).
 * Une main d'œuvre en pourcentage affiche « 30 % des articles » à la place de la quantité et du prix.
 */
export function LineRows({ doc, f, cell, lastCell, row = 'break-inside-avoid border-b border-slate-200', stripe, noClass = 'text-slate-500', unitClass = '', totalClass = '', accentStyle }: LineRowsProps) {
  const { L, sections } = doc;
  const last = lastCell ?? cell;
  const articles = doc.lines.filter((l) => l.kind !== 'labor');
  const labor = doc.lines.filter((l) => l.kind === 'labor');

  const renderLine = (l: PrintDoc['lines'][number], i: number) => (
    <tr key={l.n} className={row} style={stripe && i % 2 === 1 ? { background: stripe } : undefined}>
      <td className={`${cell} ${noClass}`}>{l.n}</td>
      <td className={cell}>{l.label}</td>
      <td className={`${cell} text-right tabular-nums`}>{l.pct != null ? `${f.qty(l.pct)} %` : f.qty(l.qty)}</td>
      <td className={`${cell} ${unitClass}`}>{l.pct != null ? L.ofArticles : l.unit}</td>
      <td className={`${cell} text-right tabular-nums`}>{l.pct != null ? '—' : f.money(l.unitPrice)}</td>
      <td className={`${last} text-right tabular-nums ${totalClass}`}>{f.money(l.total)}</td>
    </tr>
  );
  const subtotal = (label: string, amount: number, key: string) => (
    <tr key={key} className="break-inside-avoid">
      <td className={`${cell} text-right text-slate-600`} colSpan={5}>{label}</td>
      <td className={`${last} text-right font-semibold tabular-nums`} style={accentStyle}>{f.money(amount)}</td>
    </tr>
  );

  return (
    <>
      {articles.map(renderLine)}
      {sections.hasLabor && articles.length > 0 ? subtotal(L.articlesSubtotal, sections.articles, 'sub-articles') : null}
      {sections.hasLabor ? (
        <tr key="labor-title" className="break-inside-avoid break-after-avoid">
          <td className={`${cell} pt-4 text-xs font-semibold uppercase tracking-wide`} colSpan={6} style={accentStyle}>
            {L.laborTitle}
          </td>
        </tr>
      ) : null}
      {labor.map((l, i) => renderLine(l, i))}
      {sections.hasLabor ? subtotal(L.laborSubtotal, sections.labor, 'sub-labor') : null}
    </>
  );
}
