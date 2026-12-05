import { parseBreakdown, parseDecimal, type Breakdown, type QuoteStatus } from '@devispro/core';
import type { QuoteItemRow } from '@/lib/queries';

/** Ligne en cours d'édition : les nombres restent du TEXTE tant qu'on tape (« 1, » ne doit pas devenir « 1 »). */
export interface Draft {
  id: string;
  position: number;
  label: string;
  unit: string;
  qty: string;
  unit_price: string;
  /** Sous-détail du prix (null = prix saisi directement) */
  breakdown: Breakdown | null;
  /** Article, ou main d'œuvre (bloc séparé, après les articles). */
  kind: 'article' | 'labor';
  /** Main d'œuvre en % du total des articles : texte du pourcentage ; null = montant fixe (quantité × prix) ou article. */
  pct: string | null;
}

/** En-tête du devis en cours d'édition (mêmes remarques : champs numériques en texte). */
export interface Head {
  title: string;
  client_id: string;
  status: QuoteStatus;
  tva_rate: string;
  discount_pct: string;
  valid_until: string;
  notes: string;
}

export const toDraft = (r: QuoteItemRow): Draft => ({
  id: r.id,
  position: r.position,
  label: r.label,
  unit: r.unit,
  qty: String(r.qty),
  unit_price: String(r.unit_price),
  breakdown: parseBreakdown(r.breakdown),
  kind: r.kind,
  pct: r.pct == null ? null : String(r.pct),
});

export const num = parseDecimal;

/** Ligne prête pour le calcul des totaux et des montants (article, main d'œuvre fixe ou en %). */
export const toLineInput = (d: Draft) => ({
  qty: num(d.qty),
  unit_price: num(d.unit_price),
  kind: d.kind,
  pct: d.pct === null ? null : Math.min(1000, num(d.pct)),
});
