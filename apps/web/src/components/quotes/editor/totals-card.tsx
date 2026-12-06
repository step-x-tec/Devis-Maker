import { Card } from '@devispro/ui';
import { formatMoney, type QuoteTotals } from '@devispro/core';

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-sm">
      <span className="text-muted">{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

/** Totaux affichés instantanément (même formule que le trigger SQL, qui reste l'autorité). */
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
    <Card className="ml-auto w-full space-y-2 sm:max-w-sm">
      {sections ? (
        <>
          <Row label="Articles" value={formatMoney(sections.articles, currency)} />
          <Row label="Main d'œuvre" value={formatMoney(sections.labor, currency)} />
        </>
      ) : null}
      <Row label="Sous-total" value={formatMoney(totals.subtotal, currency)} />
      {totals.discount_amount > 0 ? <Row label={`Remise (${discountPct} %)`} value={`− ${formatMoney(totals.discount_amount, currency)}`} /> : null}
      <Row label={`TVA (${tvaRate} %)`} value={formatMoney(totals.tax_amount, currency)} />
      <div className="flex items-baseline justify-between border-t border-line pt-3">
        <span className="font-semibold">Total TTC</span>
        <span className="text-xl font-bold tabular-nums">{formatMoney(totals.total, currency)}</span>
      </div>
    </Card>
  );
}

/** Téléphone : le total TTC reste visible au-dessus de la barre de navigation pendant la saisie des lignes. */
export function MobileTotalBar({ total, currency }: { total: number; currency: string }) {
  return (
    <div
      role="status"
      aria-label="Total TTC du devis"
      className="no-print fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 flex items-baseline justify-between border-t border-line bg-surface/95 px-4 py-2 backdrop-blur lg:hidden"
    >
      <span className="text-sm text-muted">Total TTC</span>
      <span className="text-lg font-bold tabular-nums">{formatMoney(total, currency)}</span>
    </div>
  );
}
