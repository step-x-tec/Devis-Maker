import { Card } from '@devispro/ui';
import { formatMoney, type TopClient, type TopItem } from '@devispro/core';
import { Amount } from '../amount';
import { Bar, Headline, Note, Section } from './shared';

/** Vos meilleurs clients et les articles qui reviennent le plus dans vos devis acceptés. */
export function TopsTab({ clients, items, currency, periodLabel }: { clients: TopClient[]; items: TopItem[]; currency: string; periodLabel: string }) {
  if (clients.length === 0 && items.length === 0) {
    return <p className="py-10 text-center text-sm text-muted">Aucun devis accepté sur cette période. Essayez une période plus large.</p>;
  }
  const maxClient = Math.max(1, ...clients.map((c) => c.acceptedTotal));
  const maxItem = Math.max(1, ...items.map((i) => i.value));
  return (
    <>
      {clients[0] ? (
        <Headline>
          {periodLabel} : votre meilleur client est <strong>{clients[0].name}</strong> avec {formatMoney(clients[0].acceptedTotal, currency)} de devis acceptés.
        </Headline>
      ) : null}
      <div className="grid grid-cols-1 gap-x-6 lg:grid-cols-2">
        <Section title="Vos meilleurs clients" hint="Total des devis acceptés, et ce qu'ils vous ont déjà payé.">
          <Card className="space-y-4">
            {clients.map((c, i) => (
              <div key={c.id ?? 'none'} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="min-w-0 truncate font-medium">
                    <span className="mr-2 text-muted tabular-nums">{i + 1}.</span>
                    {c.name}
                  </span>
                  <span className="font-semibold tabular-nums"><Amount value={c.acceptedTotal} currency={currency} /></span>
                </div>
                <Bar value={c.acceptedTotal} max={maxClient} />
                <p className="text-xs text-muted">
                  {c.quotes} devis accepté{c.quotes > 1 ? 's' : ''} · déjà payé {formatMoney(c.collected, currency)}
                </p>
              </div>
            ))}
          </Card>
        </Section>
        <Section title="Vos articles les plus vendus" hint="Par valeur dans les devis acceptés, avant remise et taxes. La main d'œuvre isolée n'est pas comptée.">
          <Card className="space-y-4">
            {items.map((it, i) => (
              <div key={`${it.label}|${it.unit}`} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="min-w-0 truncate font-medium">
                    <span className="mr-2 text-muted tabular-nums">{i + 1}.</span>
                    {it.label}
                  </span>
                  <span className="font-semibold tabular-nums"><Amount value={it.value} currency={currency} /></span>
                </div>
                <Bar value={it.value} max={maxItem} />
                <p className="text-xs text-muted">
                  {new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(it.qty)} {it.unit} · dans {it.quotes} devis
                </p>
              </div>
            ))}
          </Card>
        </Section>
      </div>
      <Note>Le classement porte sur les devis acceptés dont la date d&apos;émission tombe dans la période.</Note>
    </>
  );
}
