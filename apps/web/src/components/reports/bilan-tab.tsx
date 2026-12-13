import { Card, cn } from '@devispro/ui';
import { COMPONENT_KIND_LABELS, PAYMENT_METHOD_LABEL, formatMoney, monthLabel, type Activity, type ComponentKind, type PaymentMethod } from '@devispro/core';
import { Amount } from '../amount';
import { Bar, Count, Headline, Note, Section, Stat } from './shared';

/** Bilan d'activité : ce qui est entré, ce qui est sorti, ce qui reste à recevoir. */
export function BilanTab({ a, currency }: { a: Activity; currency: string }) {
  const empty = a.quotes.issued === 0 && a.collected.count === 0 && a.spent.count === 0 && a.invoiced.count === 0;
  if (empty) return <p className="py-10 text-center text-sm text-muted">Rien d&apos;enregistré sur cette période. Essayez une période plus large.</p>;
  const maxMonth = Math.max(1, ...a.byMonth.flatMap((m) => [m.collected, m.spent]));
  const maxKind = Math.max(1, ...Object.values(a.spent.byKind));
  const methods = Object.entries(a.collected.byMethod).sort((x, y) => y[1] - x[1]);
  const maxMethod = Math.max(1, ...methods.map(([, v]) => v));
  return (
    <>
      <Headline>
        {a.range.label} : vous avez encaissé <strong>{formatMoney(a.collected.total, currency)}</strong> et dépensé <strong>{formatMoney(a.spent.total, currency)}</strong>
        . {a.net >= 0 ? <>Il est entré <strong className="text-emerald-600 dark:text-emerald-400">{formatMoney(a.net, currency)}</strong> de plus qu&apos;il n&apos;est sorti.</> : <>Il est sorti <strong className="text-red-600 dark:text-red-400">{formatMoney(-a.net, currency)}</strong> de plus qu&apos;il n&apos;est entré.</>}
      </Headline>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Encaissé" value={a.collected.total} currency={currency} tone="good" hint={`${a.collected.count} paiement${a.collected.count > 1 ? 's' : ''}`} />
        <Stat label="Dépensé" value={a.spent.total} currency={currency} hint={`${a.spent.count} dépense${a.spent.count > 1 ? 's' : ''}`} />
        <Stat label="Entrées moins sorties" value={a.net} currency={currency} tone={a.net < 0 ? 'bad' : 'good'} />
        <Stat label="Facturé" value={a.invoiced.total} currency={currency} hint={`${a.invoiced.count} facture${a.invoiced.count > 1 ? 's' : ''} émise${a.invoiced.count > 1 ? 's' : ''}`} />
      </div>

      <Section title="Vos devis" hint="Les devis envoyés à vos clients sur la période (les brouillons ne comptent pas).">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Count label="Envoyés" value={a.quotes.issued} hint={formatMoney(a.quotes.issuedTotal, currency)} />
          <Count label="Acceptés" value={a.quotes.accepted} hint={formatMoney(a.quotes.acceptedTotal, currency)} />
          <Count label="Refusés ou expirés" value={a.quotes.rejected} />
          <Count label="Taux d'acceptation" value={a.quotes.acceptanceRate == null ? '—' : `${a.quotes.acceptanceRate} %`} hint={`${a.quotes.open} en attente de réponse`} />
        </div>
      </Section>

      {a.byMonth.length > 1 ? (
        <Section title="Mois par mois" hint="Ce qui est entré (orange) et ce qui est sorti (gris).">
          <Card className="space-y-3">
            {a.byMonth.map((m) => (
              <div key={m.month} className="grid grid-cols-[4.5rem_1fr] items-center gap-3 text-xs sm:grid-cols-[5rem_1fr_9rem]">
                <span className="text-muted">{monthLabel(m.month)}</span>
                <div className="space-y-1">
                  <Bar value={m.collected} max={maxMonth} />
                  <Bar value={m.spent} max={maxMonth} tone="muted" />
                </div>
                <span className="col-span-2 text-right tabular-nums text-muted sm:col-span-1">
                  <span className="text-ink">{formatMoney(m.collected, currency)}</span> / {formatMoney(m.spent, currency)}
                </span>
              </div>
            ))}
          </Card>
        </Section>
      ) : null}

      <div className="grid grid-cols-1 gap-x-6 md:grid-cols-2">
        <Section title="Où part l'argent" hint="Les dépenses de chantier par nature.">
          <Card className="space-y-3">
            {(Object.keys(a.spent.byKind) as ComponentKind[]).map((k) => (
              <Row key={k} label={COMPONENT_KIND_LABELS[k]} value={a.spent.byKind[k]} max={maxKind} currency={currency} tone="muted" />
            ))}
          </Card>
        </Section>
        <Section title="Comment vos clients paient" hint="Les paiements reçus par mode.">
          <Card className="space-y-3">
            {methods.length === 0 ? <p className="text-sm text-muted">Aucun paiement reçu sur la période.</p> : methods.map(([m, v]) => <Row key={m} label={PAYMENT_METHOD_LABEL[m as PaymentMethod] ?? m} value={v} max={maxMethod} currency={currency} />)}
          </Card>
        </Section>
      </div>

      <Section title="Reste à recevoir, aujourd'hui" hint="Cette situation ne dépend pas de la période choisie.">
        <div className="grid grid-cols-2 gap-3">
          <Stat label="À encaisser" value={a.outstanding.toCollect} currency={currency} />
          <Stat label="Dont en retard" value={a.outstanding.overdue} currency={currency} tone={a.outstanding.overdue > 0 ? 'bad' : undefined} hint={a.outstanding.overdueCount > 0 ? `${a.outstanding.overdueCount} facture${a.outstanding.overdueCount > 1 ? 's' : ''}` : undefined} />
        </div>
      </Section>

      <Note>
        Les entrées sont les paiements enregistrés (taxes comprises). Les sorties sont les dépenses de chantier telles que vous les avez notées : si des dépenses ne sont pas encore saisies, le résultat paraît meilleur qu&apos;il n&apos;est.
      </Note>
    </>
  );
}

function Row({ label, value, max, currency, tone }: { label: string; value: number; max: number; currency: string; tone?: 'muted' }) {
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span>{label}</span>
        <span className={cn('tabular-nums', value === 0 && 'text-muted')}>
          <Amount value={value} currency={currency} />
        </span>
      </div>
      <Bar value={value} max={max} tone={tone} />
    </div>
  );
}
