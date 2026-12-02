/**
 * Calcul des totaux d'un devis — miroir EXACT du trigger SQL `private.compute_quote_totals`.
 *
 * La base reste l'autorité (le client ne peut pas écrire les montants). Ce module sert à
 * afficher instantanément le total pendant la saisie (sans attendre le réseau) ; le test
 * `totals.test.ts` vérifie qu'il donne les mêmes résultats que les tests SQL.
 *
 * Arithmétique entière (centimes) pour éviter toute erreur de virgule flottante ;
 * arrondi « moitié vers le haut » comme `round(numeric, 2)` de PostgreSQL (valeurs ≥ 0).
 */

export interface QuoteLineInput {
  qty: number; // numeric(12,3)
  unit_price: number; // numeric(14,2)
}

export interface QuoteTotals {
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  total: number;
}

/** Division entière arrondie à la moitié supérieure (valeurs positives). */
function divRound(numerator: bigint, denominator: bigint): bigint {
  return (numerator * 2n + denominator) / (denominator * 2n);
}

const toMilli = (n: number): bigint => BigInt(Math.round(n * 1000));
const toCents = (n: number): bigint => BigInt(Math.round(n * 100));
const fromCents = (c: bigint): number => Number(c) / 100;

export function computeTotals(
  lines: readonly QuoteLineInput[],
  tvaRate: number,
  discountPct: number,
): QuoteTotals {
  // qty (×1000) × prix (×100) = ×100000 → arrondi au centime (÷1000)
  let subtotal = 0n;
  for (const l of lines) {
    subtotal += divRound(toMilli(l.qty) * toCents(l.unit_price), 1000n);
  }
  const discount = divRound(subtotal * toCents(discountPct), 10000n); // pct ×100
  const taxable = subtotal - discount;
  const tax = divRound(taxable * toCents(tvaRate), 10000n);
  return {
    subtotal: fromCents(subtotal),
    discount_amount: fromCents(discount),
    tax_amount: fromCents(tax),
    total: fromCents(subtotal - discount + tax),
  };
}
