import { splitMoney, type QuoteTotals } from '@devispro/core';
import { Amount } from '../../amount';

function Row({ label, amount, currency, minus }: { label: string; amount: number; currency: string; minus?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 text-sm">
      <span className="text-slab-muted">{label}</span>
      <span className="num">
        {minus ? '− ' : ''}
        {splitMoney(amount, currency).value}
        <span className="ml-1 text-[11px] text-slab-muted">{splitMoney(amount, currency).unit}</span>
      </span>
    </div>
  );
}

/** Totaux affichés instantanément (même formule que le trigger SQL, qui reste l'autorité). Dalle anthracite : le chiffre final du devis. */
export function TotalsCard({
  totals,
  sections,
  currency,
  discountPct,
  tvaRate,
}: {
  totals: QuoteTotals;
  /** Présent seulement s'il y a de la main d'œuvre : sous-totaux des deux blocs. */
  sections: { articles: number; labor: number } | null;
  currency: string;
  discountPct: number;
  tvaRate: number;
}) {
  return (
    <section aria-label="Totaux du devis" className="slab ml-auto w-full overflow-hidden rounded-xl border border-slab-line shadow-md sm:max-w-sm">
      <div aria-hidden className="hazard h-1.5" />
      <div className="space-y-2 p-5">
        {sections ? (
          <>
            <Row label="Articles" amount={sections.articles} currency={currency} />
            <Row label="Main d'œuvre" amount={sections.labor} currency={currency} />
          </>
        ) : null}
        <Row label="Sous-total" amount={totals.subtotal} currency={currency} />
        {totals.discount_amount > 0 ? <Row label={`Remise (${discountPct} %)`} amount={totals.discount_amount} currency={currency} minus /> : null}
        <Row label={`TVA (${tvaRate} %)`} amount={totals.tax_amount} currency={currency} />
        <div className="border-t border-slab-line pt-3">
          <p className="text-sm text-slab-muted">Total TTC</p>
          <p className="mt-0.5 text-[1.75rem] font-bold leading-tight tracking-[-0.02em]">
            <Amount value={totals.total} currency={currency} unitClassName="text-[max(0.5em,12px)]" />
          </p>
        </div>
      </div>
    </section>
  );
}

/** Téléphone : le total TTC reste visible au-dessus de la barre de navigation pendant la saisie des lignes. */
export function MobileTotalBar({ total, currency }: { total: number; currency: string }) {
  return (
    <div
      role="status"
      aria-label="Total TTC du devis"
      className="slab no-print fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 flex items-baseline justify-between border-t-2 border-brand-600 px-4 py-2.5 lg:hidden"
    >
      <span className="text-sm text-slab-muted">Total TTC</span>
      <span className="text-lg font-bold">
        <Amount value={total} currency={currency} unitClassName="text-[max(0.6em,11px)]" />
      </span>
    </div>
  );
}
