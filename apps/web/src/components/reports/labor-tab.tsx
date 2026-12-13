import { Badge, Card, cn } from '@devispro/ui';
import Link from 'next/link';
import { NO_PERSON, PROJECT_STATUS_LABEL, formatMoney, type LaborPerson, type LaborProjectRow } from '@devispro/core';
import { Amount } from '../amount';
import { Bar, Headline, Note, Section } from './shared';

/** Contrôle de la main d'œuvre : ce qu'elle coûte par chantier contre le prévu, puis par personne. */
export function LaborTab({ byProject, byPerson, currency, periodLabel }: { byProject: LaborProjectRow[]; byPerson: LaborPerson[]; currency: string; periodLabel: string }) {
  const totalSpent = byProject.reduce((s, r) => s + r.spent, 0);
  const over = byProject.filter((r) => (r.over ?? 0) > 0);
  const maxSpent = Math.max(1, ...byProject.map((r) => r.spent));
  const maxPerson = Math.max(1, ...byPerson.map((p) => p.total));
  if (byProject.length === 0 && byPerson.length === 0) {
    return <p className="py-10 text-center text-sm text-muted">Aucune main d&apos;œuvre notée. Dans un chantier, ajoutez une dépense de type « Main d&apos;œuvre » et indiquez qui a travaillé.</p>;
  }
  return (
    <>
      <Headline>
        La main d&apos;œuvre a coûté <strong>{formatMoney(totalSpent, currency)}</strong> sur l&apos;ensemble des chantiers.{' '}
        {over.length > 0 ? (
          <>
            <strong className="text-red-600 dark:text-red-400">{over.length}</strong> chantier{over.length > 1 ? 's dépassent' : ' dépasse'} ce qui était prévu à ce stade.
          </>
        ) : (
          <>Aucun chantier ne dépasse ce qui était prévu à ce stade.</>
        )}
      </Headline>

      <Section title="Par chantier" hint="Dépensé en main d'œuvre, comparé à ce que le devis prévoyait pour l'avancement actuel.">
        <ul className="space-y-2">
          {byProject.map((r) => (
            <li key={r.id}>
              <Link href={`/chantiers/${r.id}`} className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
                <Card interactive className="space-y-2 p-3 sm:p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{r.name}</p>
                      <p className="text-xs text-muted">
                        {PROJECT_STATUS_LABEL[r.status]}
                        {r.sharePct != null ? ` · ${r.sharePct} % des dépenses du chantier` : ''}
                      </p>
                    </div>
                    <div className="ml-auto text-right">
                      <p className="font-semibold tabular-nums"><Amount value={r.spent} currency={currency} /></p>
                      {r.over == null ? (
                        <p className="text-xs text-muted">Pas de prévu pour comparer</p>
                      ) : r.over > 0 ? (
                        <Badge tone="danger">{formatMoney(r.over, currency)} de trop</Badge>
                      ) : (
                        <Badge tone="success">Dans le prévu</Badge>
                      )}
                    </div>
                  </div>
                  <Bar value={r.spent} max={maxSpent} tone={(r.over ?? 0) > 0 ? 'bad' : 'brand'} />
                  {r.plannedToDate != null ? (
                    <p className="text-xs text-muted">
                      Prévu à ce stade : {formatMoney(r.plannedToDate, currency)}
                      {r.budget != null ? ` · prévu sur tout le chantier : ${formatMoney(r.budget, currency)}` : ''}
                    </p>
                  ) : null}
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Par personne ou équipe" hint={`Ce que chacun a coûté, ${periodLabel.toLowerCase()}. Le nom vient du champ « Fournisseur / intervenant » des dépenses.`}>
        {byPerson.length === 0 ? (
          <p className="text-sm text-muted">Aucune main d&apos;œuvre sur cette période.</p>
        ) : (
          <Card className="space-y-4">
            {byPerson.map((p) => (
              <div key={p.key} className="space-y-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className={cn('font-medium', p.name === NO_PERSON && 'text-muted')}>{p.name}</span>
                  <span className="font-semibold tabular-nums"><Amount value={p.total} currency={currency} /></span>
                </div>
                <Bar value={p.total} max={maxPerson} tone={p.name === NO_PERSON ? 'muted' : 'brand'} />
                <p className="text-xs text-muted">
                  {p.entries} saisie{p.entries > 1 ? 's' : ''} · {p.projects} chantier{p.projects > 1 ? 's' : ''}
                  {p.days != null ? ` · ${p.days} jour${p.days > 1 ? 's' : ''}` : ''}
                  {p.days != null && p.days > 0 ? ` · environ ${formatMoney(Math.round(p.total / p.days), currency)} par jour` : ''}
                </p>
              </div>
            ))}
          </Card>
        )}
      </Section>
      <Note>
        Pour suivre quelqu&apos;un, écrivez toujours son nom de la même façon dans les dépenses de main d&apos;œuvre (les majuscules et accents n&apos;ont pas d&apos;importance). Les jours se comptent quand l&apos;unité est « jour » ou « j ».
        Le suivi par ouvrier avec fiche de paie viendra dans une seconde étape.
      </Note>
    </>
  );
}
