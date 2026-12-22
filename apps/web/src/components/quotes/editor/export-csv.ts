import { exportQuoteCsv, type ExportLine } from '@devispro/core';
import { num, type Draft, type SectionDraft } from './types';

/** Lignes du devis dans l'ordre de l'écran (articles puis main d'œuvre), avec le lot et le montant calculé par l'éditeur. */
export function toExportLines(items: readonly Draft[], sections: readonly SectionDraft[], amountById: ReadonlyMap<string, number>): ExportLine[] {
  const lot = new Map(sections.map((s) => [s.id, s.title]));
  const ordered = [...items.filter((d) => d.kind === 'article'), ...items.filter((d) => d.kind === 'labor')].map((d, i) => ({ d, i }));
  const byKind = (k: Draft['kind']) => ordered.filter((x) => x.d.kind === k).sort((a, b) => a.d.position - b.d.position || a.i - b.i);
  return [...byKind('article'), ...byKind('labor')].map(({ d }) => {
    const percent = d.kind === 'labor' && d.pct !== null;
    return {
      lot: d.section_id ? (lot.get(d.section_id) ?? null) : null,
      label: d.label.trim(),
      unit: percent ? '%' : d.unit.trim() || 'u',
      qty: percent ? num(d.pct!) : num(d.qty),
      unit_price: percent ? null : num(d.unit_price),
      amount: amountById.get(d.id) ?? 0,
      note: d.kind === 'article' && d.client_supplied ? 'Fourni par le client' : null,
    };
  });
}

/** Télécharge le CSV (BOM UTF-8 : Excel affiche correctement les accents). */
export function downloadQuoteCsv(lines: readonly ExportLine[], fileBase: string): void {
  const blob = new Blob(['\ufeff', exportQuoteCsv(lines)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${fileBase.replace(/[^\w.-]+/g, '_').slice(0, 80) || 'devis'}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
