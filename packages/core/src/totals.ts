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

export type LineKind = 'article' | 'labor';

export interface QuoteLineInput {
  qty: number; // numeric(12,3)
  unit_price: number; // numeric(14,2)
  /** Absent = article. La main d'œuvre est isolée des articles (migration 0009). */
  kind?: LineKind;
  /** Main d'œuvre en pourcentage : pct % du total des ARTICLES avant remise (qty et prix ignorés). null/absent = montant fixe. */
  pct?: number | null;
  /** Article acheté par le client (migration 0017) : la ligne reste au devis mais vaut 0 et n'entre pas dans le total. */
  client_supplied?: boolean | null;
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

/** Pourcentage saisi → centièmes de % (entier) ; toute valeur invalide ou négative vaut 0. */
function pctToHundredths(pct: number): bigint {
  return Number.isFinite(pct) && pct > 0 ? toCents(pct) : 0n;
}

export interface LineAmounts {
  /** Montant de chaque ligne, dans l'ordre reçu (HT, avant remise). */
  amounts: number[];
  /** Total des articles (avant remise). */
  articles: number;
  /** Total de la main d'œuvre (fixe + pourcentages), avant remise. */
  labor: number;
}

/**
 * Montant de chaque ligne : article = qté × prix ; main d'œuvre fixe = qté × prix ;
 * main d'œuvre en % = pct % du total des articles (jamais d'une autre main d'œuvre). Arrondi au centime, moitié vers le haut.
 */
export function computeLineAmounts(lines: readonly QuoteLineInput[]): LineAmounts {
  let articles = 0n;
  // Une ligne « fournie par le client » vaut 0 : hors total, hors base des % de main d'œuvre (miroir de `not i.client_supplied` en SQL)
  const fixed = lines.map((l) => (l.kind !== 'labor' && l.client_supplied ? 0n : divRound(toMilli(l.qty) * toCents(l.unit_price), 1000n)));
  lines.forEach((l, i) => {
    if (l.kind !== 'labor') articles += fixed[i]!;
  });
  let labor = 0n;
  const cents = lines.map((l, i) => {
    if (l.kind !== 'labor') return fixed[i]!;
    const v = l.pct == null ? fixed[i]! : divRound(articles * pctToHundredths(l.pct), 10000n); // pct ×100
    labor += v;
    return v;
  });
  return { amounts: cents.map(fromCents), articles: fromCents(articles), labor: fromCents(labor) };
}

export function computeTotals(
  lines: readonly QuoteLineInput[],
  tvaRate: number,
  discountPct: number,
): QuoteTotals {
  const sections = computeLineAmounts(lines);
  const subtotal = toCents(sections.articles) + toCents(sections.labor);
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
