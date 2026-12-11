import * as React from 'react';
import { buildLotGroups, computeLineAmounts, computeTotals, type LotGroup } from '@devispro/core';
import { num, toGroupable, toLineInput, type Draft, type Head, type SectionDraft } from './types';

/**
 * Montants affichés pendant la saisie (même formule que le trigger SQL, qui reste l'autorité) :
 * totaux du devis, sous-totaux articles / main d'œuvre, montant de chaque ligne, et lots numérotés avec leur sous-total.
 */
export function useQuoteAmounts(items: Draft[], sections: SectionDraft[], head: Head) {
  const totals = React.useMemo(() => computeTotals(items.map(toLineInput), Math.min(100, num(head.tva_rate)), Math.min(100, num(head.discount_pct))), [items, head.tva_rate, head.discount_pct]);

  /** Montant de chaque ligne et sous-totaux (le pourcentage de main d'œuvre porte sur le total des articles) */
  const { split, amountById } = React.useMemo(() => {
    const r = computeLineAmounts(items.map(toLineInput));
    return { split: { articles: r.articles, labor: r.labor }, amountById: new Map(items.map((d, i) => [d.id, r.amounts[i]!])) };
  }, [items]);

  const groups = React.useMemo<LotGroup<SectionDraft, unknown>[]>(() => buildLotGroups(sections, items.map(toGroupable), head.numbering), [sections, items, head.numbering]);

  return { totals, sections: split, amountById, groups };
}
