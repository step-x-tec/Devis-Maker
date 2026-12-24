/**
 * Impression d'un avenant : même chaîne que le devis (`buildPrintDoc`, tous les modèles), titre « Avenant », montants signés
 * (une moins-value s'imprime en négatif), rappel du nouveau montant du marché sous le document.
 * Les valeurs viennent de la base (avenant calculé par ses triggers) ; rien n'est recalculé ici sauf le marché affiché.
 */
import { DOC_LABELS } from './translation/labels';
import { formatMoney } from './money';
import type { PrintProfileInput, PrintSource } from './print/model';
import type { AmendmentSign } from './amendment';

export interface AmendmentPrintInput {
  amendment: {
    number: string;
    title: string;
    reason: string | null;
    issued_on: string | null;
    currency: string;
    tva_rate: number;
    subtotal: number;
    tax_amount: number;
    total: number;
  };
  items: Array<{ id: string; label: string; unit: string; qty: number; unit_price: number; sign: AmendmentSign; position: number }>;
  /** Numéro du devis d'origine. */
  quoteNumber: string;
  /** Total TTC du marché une fois cet avenant accepté (devis + avenants acceptés, celui-ci compris). */
  marketTotal: number;
}

export function amendmentToPrintSource(
  input: AmendmentPrintInput,
  opts: { lang: PrintSource['lang']; tenantName: string; style: PrintProfileInput | null; client: PrintSource['client'] },
): PrintSource {
  const { amendment: a } = input;
  const L = DOC_LABELS[opts.lang];
  return {
    lang: opts.lang,
    kind: 'amendment',
    reference: input.quoteNumber,
    tenantName: opts.tenantName,
    profile: opts.style,
    client: opts.client,
    notice: `${L.amendmentMarket} : ${formatMoney(input.marketTotal, a.currency, L.locale)} TTC. ${L.quoteRef} ${input.quoteNumber}.`,
    quote: {
      number: a.number,
      title: `${L.amendmentOf} ${input.quoteNumber} — ${a.title}`,
      status: 'accepted',
      numbering: null,
      issued_on: a.issued_on,
      valid_until: null,
      currency: a.currency,
      notes: a.reason,
      subtotal: a.subtotal,
      discount_pct: 0,
      discount_amount: 0,
      tva_rate: a.tva_rate,
      tax_amount: a.tax_amount,
      total: a.total,
    },
    // Moins-value : `sign` = −1 (le modèle imprime prix et montant en négatif), libellé précédé du mot « Moins-value »
    items: input.items.map((i) => ({
      id: i.id,
      label: i.sign === -1 ? `${L.amendmentMinus} — ${i.label}` : i.label,
      unit: i.unit,
      qty: i.qty,
      unit_price: i.unit_price,
      sign: i.sign,
      breakdown: null,
      kind: 'article' as const,
      position: i.position,
    })),
    sections: [],
    translation: null,
  };
}
