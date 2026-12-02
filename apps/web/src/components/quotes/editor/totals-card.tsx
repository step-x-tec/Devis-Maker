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
export function TotalsCard({ totals, currency, discountPct, tvaRate }: { totals: QuoteTotals; currency: string; discountPct: number; tvaRate: number }) {
  return (
    <Card className="ml-auto w-full space-y-2 sm:max-w-sm">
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
