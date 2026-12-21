import { parseBreakdown, parseDecimal, parseMetre, resolveNumbering, type Breakdown, type Metre, type NumberingStyle, type QuoteStatus } from '@devispro/core';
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
  /** Métré qui justifie la quantité (null = quantité saisie directement) */
  metre: Metre | null;
  /** Article, ou main d'œuvre (bloc séparé, après les articles). */
  kind: 'article' | 'labor';
  /** Main d'œuvre en % du total des articles : texte du pourcentage ; null = montant fixe (quantité × prix) ou article. */
  pct: string | null;
  /** Lot de la ligne (null = sans lot). */
  section_id: string | null;
  /** Article acheté par le client : reste au devis, mais ne compte pas dans le total à payer. */
  client_supplied: boolean;
}

/** Lot en cours d'édition. */
export interface SectionDraft {
  id: string;
  title: string;
  position: number;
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
  numbering: NumberingStyle;
}

export const toDraft = (r: QuoteItemRow): Draft => ({
  id: r.id,
  position: r.position,
  label: r.label,
  unit: r.unit,
  qty: String(r.qty),
  unit_price: String(r.unit_price),
  breakdown: parseBreakdown(r.breakdown),
  metre: parseMetre(r.metre),
  kind: r.kind,
  pct: r.pct == null ? null : String(r.pct),
  section_id: r.section_id ?? null,
  client_supplied: r.client_supplied,
});

export const toSectionDraft = (r: { id: string; title: string; position: number }): SectionDraft => ({ id: r.id, title: r.title, position: r.position });
export const numberingOf = resolveNumbering;

export const num = parseDecimal;

/** Ligne prête pour le calcul des totaux et des montants (article, main d'œuvre fixe ou en %). */
export const toLineInput = (d: Draft) => ({
  qty: num(d.qty),
  unit_price: num(d.unit_price),
  kind: d.kind,
  pct: d.pct === null ? null : Math.min(1000, num(d.pct)),
  client_supplied: d.kind === 'article' && d.client_supplied,
});

/** Ligne prête pour le regroupement par lot (numérotation et sous-totaux). */
export const toGroupable = (d: Draft) => ({ id: d.id, position: d.position, section_id: d.section_id, ...toLineInput(d) });
