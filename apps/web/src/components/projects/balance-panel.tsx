'use client';

import { Card, Progress, cn } from '@devispro/ui';
import { COMPONENT_KINDS, COMPONENT_KIND_LABELS, formatMoney, type ProjectSummary } from '@devispro/core';

function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: 'good' | 'bad' }) {
  return (
    <Card className="p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
      <p className={cn('mt-1 text-xl font-semibold tabular-nums', tone === 'good' && 'text-emerald-600 dark:text-emerald-400', tone === 'bad' && 'text-red-600 dark:text-red-400')}>{value}</p>
      {hint ? <p className="mt-0.5 text-xs text-muted">{hint}</p> : null}
    </Card>
  );
}

/** Bilan du chantier : marge à date, dépensé et budget par nature. Tout est HORS TAXES. */
export function BalancePanel({ s, currency }: { s: ProjectSummary; currency: string }) {
  const m = (n: number) => formatMoney(n, currency);
  const hasBudget = s.budgetCoveragePct > 0;
  const nothingDone = s.earnedHT === 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Marché HT" value={m(s.contractHT)} hint="Devis accepté, remise comprise" />
        <Stat label="Réalisé HT" value={m(s.earnedHT)} hint={`${s.progressPct.toLocaleString('fr-FR')} % du marché`} />
        <Stat label="Dépensé" value={m(s.spent)} />
        <Stat
          label="Marge à date"
          value={m(s.marginToDate)}
          tone={nothingDone && s.spent === 0 ? undefined : s.marginToDate >= 0 ? 'good' : 'bad'}
          hint={s.marginPct === null ? 'Rien de réalisé pour l’instant' : `${s.marginPct.toLocaleString('fr-FR')} % du réalisé`}
        />
      </div>

      <Card className="space-y-2">
        <div className="flex items-baseline justify-between text-sm">
          <span className="font-medium">Avancement global</span>
          <span className="tabular-nums">{s.progressPct.toLocaleString('fr-FR')} %</span>
        </div>
        <Progress value={s.progressPct} label="Avancement global du chantier" />
        <p className="text-xs text-muted">Reste à réaliser : {m(s.remainingHT)} HT</p>
      </Card>

      {s.marginToDate < 0 && s.earnedHT > 0 ? (
        <p role="status" className="rounded-xl border border-red-500/30 bg-red-500/5 p-3 text-sm text-red-700 dark:text-red-300">
          Vos dépenses dépassent la valeur des travaux réalisés. Vérifiez vos saisies, ou l'avancement des lignes terminées.
        </p>
      ) : null}

      <Card className="overflow-x-auto p-0 sm:p-0">
        <table className="w-full min-w-[30rem] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
              <th className="px-4 py-3 font-medium">Nature</th>
              <th className="px-3 py-3 text-right font-medium">Prévu (total)</th>
              <th className="px-3 py-3 text-right font-medium">Prévu à ce stade</th>
              <th className="px-3 py-3 text-right font-medium">Dépensé</th>
              <th className="px-4 py-3 text-right font-medium">Écart</th>
            </tr>
          </thead>
          <tbody>
            {COMPONENT_KINDS.map((k) => {
              const gap = s.spentByKind[k] - s.plannedToDateByKind[k];
              return (
                <tr key={k} className="border-b border-line/60 last:border-0">
                  <td className="px-4 py-3 font-medium">{COMPONENT_KIND_LABELS[k]}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{hasBudget ? m(s.budgetByKind[k]) : '—'}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{hasBudget ? m(s.plannedToDateByKind[k]) : '—'}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{m(s.spentByKind[k])}</td>
                  <td className={cn('px-4 py-3 text-right tabular-nums', hasBudget && gap > 0 && 'text-red-600 dark:text-red-400', hasBudget && gap < 0 && 'text-emerald-600 dark:text-emerald-400')}>
                    {hasBudget ? `${gap > 0 ? '+' : ''}${m(gap)}` : '—'}
                  </td>
                </tr>
              );
            })}
            <tr className="bg-black/[0.02] font-semibold dark:bg-white/[0.03]">
              <td className="px-4 py-3">Total</td>
              <td className="px-3 py-3 text-right tabular-nums">{hasBudget ? m(s.budgetTotal) : '—'}</td>
              <td className="px-3 py-3 text-right tabular-nums">{hasBudget ? m(s.plannedToDate) : '—'}</td>
              <td className="px-3 py-3 text-right tabular-nums">{m(s.spent)}</td>
              <td className="px-4 py-3 text-right tabular-nums">{hasBudget ? `${s.spent - s.plannedToDate > 0 ? '+' : ''}${m(s.spent - s.plannedToDate)}` : '—'}</td>
            </tr>
          </tbody>
        </table>
      </Card>

      <div className="space-y-1.5 px-1 text-xs text-muted">
        <p>
          <strong className="text-ink">Marge à date</strong> = valeur des travaux réalisés − dépenses saisies. Saisissez vos dépenses <strong className="text-ink">hors taxes</strong>, comme les montants ci-dessus.
        </p>
        <p>
          <strong className="text-ink">Prévu</strong> vient du détail des prix de vos lignes de devis (déboursé sec, sans frais généraux ni marge). Un écart positif = vous avez dépensé plus que prévu à ce stade.
        </p>
        {!hasBudget ? (
          <p>Aucune ligne de ce devis n'a de détail de prix : le tableau « prévu » reste vide. Ajoutez un détail de prix à vos lignes pour comparer prévu et dépensé.</p>
        ) : s.budgetCoveragePct < 100 ? (
          <p>
            Le « prévu » ne couvre que <strong className="text-ink">{s.budgetCoveragePct.toLocaleString('fr-FR')} %</strong> de la valeur du devis (les lignes qui ont un détail de prix). L'écart est donc à lire avec prudence.
          </p>
        ) : null}
      </div>
    </div>
  );
}
