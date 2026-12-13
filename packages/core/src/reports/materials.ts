/** Inventaire des matériaux d'un chantier : prévu (devis), acheté, utilisé, reste sur place. Lignes « article » seulement (jamais la main d'œuvre). */
import type { ReportItem, ReportProgress } from './types';

/**
 * - `negative` : utilisé plus que ce qui a été acheté (achat non saisi ?) ;
 * - `overused` : utilisé plus que prévu au devis ;
 * - `overbought` : acheté plus que prévu au devis ;
 * - `idle` : acheté mais rien utilisé pour l'instant.
 */
export type MaterialFlag = 'negative' | 'overused' | 'overbought' | 'idle' | null;

export interface MaterialLine {
  itemId: string;
  label: string;
  unit: string;
  planned: number;
  purchased: number;
  used: number;
  /** Reste sur place = acheté − utilisé (négatif : voir `negative`). */
  stock: number;
  flag: MaterialFlag;
  /** Matériel acheté et apporté par le client : « acheté » se lit « reçu du client ». */
  clientSupplied: boolean;
}

const m = (n: number) => Math.round(n * 1000);
const back = (c: number) => c / 1000;

export function materialLines(items: readonly ReportItem[], progress: readonly ReportProgress[]): MaterialLine[] {
  const byItem = new Map(progress.map((p) => [p.item_id, p]));
  const lines: MaterialLine[] = [];
  for (const it of items) {
    if (it.kind === 'labor') continue;
    const p = byItem.get(it.id);
    const planned = m(it.qty);
    const purchased = m(p?.qty_purchased ?? 0);
    const used = m(p?.qty_used ?? 0);
    let flag: MaterialFlag = null;
    if (used > purchased) flag = 'negative';
    else if (used > planned) flag = 'overused';
    else if (purchased > planned) flag = 'overbought';
    else if (purchased > 0 && used === 0) flag = 'idle';
    lines.push({ itemId: it.id, label: it.label, unit: it.unit, planned: back(planned), purchased: back(purchased), used: back(used), stock: back(purchased - used), flag, clientSupplied: !!it.client_supplied });
  }
  const rank = (f: MaterialFlag) => (f === 'negative' ? 0 : f === 'overused' ? 1 : f === 'overbought' ? 2 : f === 'idle' ? 3 : 4);
  return lines.sort((a, b) => rank(a.flag) - rank(b.flag) || a.label.localeCompare(b.label, 'fr'));
}

export const MATERIAL_FLAG_LABEL: Record<Exclude<MaterialFlag, null>, string> = {
  negative: 'Utilisé sans achat saisi',
  overused: 'Plus utilisé que prévu',
  overbought: 'Plus acheté que prévu',
  idle: 'Acheté, pas encore utilisé',
};
