import * as React from 'react';
import Link from 'next/link';
import { Badge, Card, cn } from '@devispro/ui';
import { COMPONENT_KIND_LABELS, FORECAST_MIN_PROGRESS, PROJECT_STATUS_LABEL, formatMoney, profitTotals, rankByMargin, type ProjectResult } from '@devispro/core';
import { Amount } from '../amount';
import { Bar, Count, Headline, Note, Section, Segmented, Stat } from './shared';

type Filter = 'all' | 'profit' | 'loss' | 'unknown';

/** Quels chantiers rapportent, lesquels perdent de l'argent, lesquels ne peuvent pas encore être jugés. */
export function ProfitTab({ rows, currency }: { rows: ProjectResult[]; currency: string }) {
  const [filter, setFilter] = React.useState<Filter>('all');
  const totals = React.useMemo(() => profitTotals(rows), [rows]);
  const ranked = React.useMemo(() => rankByMargin(rows), [rows]);
  const unknown = React.useMemo(() => rows.filter((r) => r.verdict === 'unknown'), [rows]);
  if (rows.length === 0) return <p className="py-10 text-center text-sm text-muted">Aucun chantier pour l&apos;instant. Démarrez un chantier depuis un devis accepté.</p>;

  const best = ranked[0];
  const worst = ranked.length > 1 ? ranked[ranked.length - 1] : undefined;
  const maxAbs = Math.max(1, ...ranked.map((r) => Math.abs(r.margin)));
  const shown = filter === 'all' ? [...ranked, ...unknown] : filter === 'unknown' ? unknown : ranked.filter((r) => r.verdict === filter);

  return (
    <>
      <Headline>
        {totals.counts.profit + totals.counts.loss === 0 ? (
          <>Aucun chantier ne peut encore être jugé : il faut avoir noté des dépenses et un avancement.</>
        ) : (
          <>
            Sur <strong>{totals.counts.profit + totals.counts.loss}</strong> chantier{totals.counts.profit + totals.counts.loss > 1 ? 's' : ''} suivi{totals.counts.profit + totals.counts.loss > 1 ? 's' : ''},{' '}
            <strong className="text-emerald-600 dark:text-emerald-400">{totals.counts.profit}</strong> rapporte{totals.counts.profit > 1 ? 'nt' : ''} de l&apos;argent et{' '}
            <strong className={cn(totals.counts.loss > 0 && 'text-red-600 dark:text-red-400')}>{totals.counts.loss}</strong> en perd. Ensemble, ils ont dégagé{' '}
            <strong>{formatMoney(totals.margin, currency)}</strong>
            {totals.marginPct != null ? <> ({totals.marginPct} % du travail réalisé)</> : null}.
          </>
        )}
      </Headline>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Travail réalisé" value={totals.earnedHT} currency={currency} hint="Valeur des travaux faits, hors taxes" />
        <Stat label="Dépenses notées" value={totals.spent} currency={currency} />
        <Stat label="Marge à ce jour" value={totals.margin} currency={currency} tone={totals.margin < 0 ? 'bad' : 'good'} />
        <Count label="À renseigner" value={totals.counts.unknown} hint="Pas encore de dépenses ou d'avancement" />
      </div>

      {best ? (
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          <Highlight title="Le plus rentable" r={best} currency={currency} good={best.verdict === 'profit'} />
          {worst ? <Highlight title="Le moins rentable" r={worst} currency={currency} good={worst.verdict === 'profit'} /> : null}
        </div>
      ) : null}

      <Section title="Tous les chantiers" hint="Du plus rentable au moins rentable. La barre compare la marge de chaque chantier.">
        <Segmented
          label="Filtrer les chantiers"
          value={filter}
          onChange={setFilter}
          className="mb-3"
          options={[
            ['all', `Tous ${rows.length}`],
            ['profit', `Rentables ${totals.counts.profit}`],
            ['loss', `En perte ${totals.counts.loss}`],
            ['unknown', `À renseigner ${totals.counts.unknown}`],
          ]}
        />
        {shown.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted">Aucun chantier dans cette catégorie.</p>
        ) : (
          <ul className="space-y-2">
            {shown.map((r) => (
              <li key={r.id}>
                <ProjectLine r={r} currency={currency} maxAbs={maxAbs} />
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Note>
        La marge à ce jour est la valeur des travaux déjà faits (d&apos;après l&apos;avancement) moins les dépenses que vous avez notées, hors taxes. Un chantier sans dépense notée ou sans avancement n&apos;est pas jugé : sa marge serait fausse.
        La prévision à la fin n&apos;apparaît qu&apos;à partir de {FORECAST_MIN_PROGRESS} % d&apos;avancement. Ces chiffres couvrent toute la vie des chantiers, quelle que soit la période choisie plus haut.
      </Note>
    </>
  );
}

function Highlight({ title, r, currency, good }: { title: string; r: ProjectResult; currency: string; good: boolean }) {
  return (
    <Link href={`/chantiers/${r.id}`} className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
      <Card interactive className="space-y-1">
        <p className="text-xs text-muted">{title}</p>
        <p className="truncate font-medium">{r.name}</p>
        <p className={cn('text-lg font-semibold tabular-nums', good ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400')}>
          <Amount value={r.margin} currency={currency} />
          {r.marginPct != null ? <span className="ml-2 text-sm font-normal text-muted">{r.marginPct} %</span> : null}
        </p>
      </Card>
    </Link>
  );
}

function ProjectLine({ r, currency, maxAbs }: { r: ProjectResult; currency: string; maxAbs: number }) {
  return (
    <Link href={`/chantiers/${r.id}`} className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
      <Card interactive className="space-y-2 p-3 sm:p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate font-medium">{r.name}</p>
            <p className="text-xs text-muted">
              {r.quoteNumber} · {PROJECT_STATUS_LABEL[r.status]} · avancement {Math.round(r.progressPct)} %
            </p>
          </div>
          {r.verdict === 'unknown' ? (
            <Badge tone="neutral">À renseigner</Badge>
          ) : (
            <div className="ml-auto text-right">
              <p className={cn('font-semibold tabular-nums', r.verdict === 'profit' ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400')}>
                <Amount value={r.margin} currency={currency} />
              </p>
              {r.marginPct != null ? <p className="text-xs text-muted">{r.marginPct} % du travail réalisé</p> : null}
            </div>
          )}
        </div>
        {r.verdict === 'unknown' ? (
          <p className="text-xs text-muted">{r.unknownReason === 'no_expenses' ? 'Aucune dépense notée : notez ce que ce chantier coûte pour connaître sa marge.' : "Aucun avancement saisi : indiquez où en sont les travaux pour connaître sa marge."}</p>
        ) : (
          <>
            <Bar value={Math.abs(r.margin)} max={maxAbs} tone={r.verdict === 'profit' ? 'good' : 'bad'} />
            <p className="text-xs text-muted">
              Réalisé {formatMoney(r.earnedHT, currency)} · dépensé {formatMoney(r.spent, currency)}
              {r.forecastMargin != null ? <> · marge attendue à la fin : <span className={cn(r.forecastMargin < 0 && 'text-red-600 dark:text-red-400')}>{formatMoney(r.forecastMargin, currency)}</span></> : null}
            </p>
            {r.verdict === 'loss' && r.worstKind ? (
              <p className="text-xs text-red-700 dark:text-red-300">
                Là où ça coûte trop : {COMPONENT_KIND_LABELS[r.worstKind.kind].toLowerCase()} ({formatMoney(r.worstKind.over, currency)} de plus que prévu à ce stade).
              </p>
            ) : null}
          </>
        )}
      </Card>
    </Link>
  );
}
