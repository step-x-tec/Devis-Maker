'use client';

import { BarChart3, Boxes, HardHat, Scale, TrendingUp, Trophy } from 'lucide-react';
import * as React from 'react';
import { PageHeader } from '@devispro/ui';
import {
  PERIOD_IDS,
  PERIOD_SHORT_LABEL,
  activityReport,
  inRange,
  laborByPerson,
  laborByProject,
  projectResults,
  resolvePeriod,
  toIsoDate,
  topClients,
  topItems,
  type PeriodId,
  type ReportData,
} from '@devispro/core';
import { useTenant } from '../tenant-context';
import { BilanTab } from './bilan-tab';
import { LaborTab } from './labor-tab';
import { MaterialsTab } from './materials-tab';
import { ProfitTab } from './profit-tab';
import { Segmented } from './shared';
import { TopsTab } from './tops-tab';

type Tab = 'bilan' | 'profit' | 'labor' | 'materials' | 'tops';
const TABS = [
  ['bilan', 'Bilan', Scale],
  ['profit', 'Rentabilité', TrendingUp],
  ['labor', "Main d'œuvre", HardHat],
  ['materials', 'Matériaux', Boxes],
  ['tops', 'Classements', Trophy],
] as const;
/** Onglets qui dépendent de la période choisie (la rentabilité et les matériaux couvrent toute la vie d'un chantier). */
const USES_PERIOD: ReadonlySet<Tab> = new Set(['bilan', 'labor', 'tops']);

/** Bilans, rentabilité, main d'œuvre, matériaux et classements : tout est calculé ici à partir des lignes lues par le serveur. */
export function ReportsView({ data }: { data: ReportData }) {
  const { currency } = useTenant();
  const [today] = React.useState(() => toIsoDate());
  const [tab, setTab] = React.useState<Tab>('bilan');
  const [periodId, setPeriodId] = React.useState<PeriodId>('month');
  const range = React.useMemo(() => resolvePeriod(periodId, today), [periodId, today]);

  const results = React.useMemo(() => projectResults(data), [data]);
  const activity = React.useMemo(() => activityReport(data, range, today), [data, range, today]);
  const byProject = React.useMemo(() => laborByProject(results), [results]);
  const byPerson = React.useMemo(() => laborByPerson(data.expenses, (d) => inRange(d, range)), [data.expenses, range]);
  const clients = React.useMemo(() => topClients(data, range, 5), [data, range]);
  const items = React.useMemo(() => topItems(data, range, 5), [data, range]);

  return (
    <>
      <PageHeader icon={BarChart3} title="Rapports" description="Où en est votre activité : ce qui rapporte, ce qui coûte, ce qui reste à faire." />
      <Segmented label="Choisir un rapport" value={tab} onChange={setTab} options={TABS} className="mb-1" />
      {USES_PERIOD.has(tab) ? (
        <Segmented label="Choisir la période" value={periodId} onChange={setPeriodId} options={PERIOD_IDS.map((id) => [id, PERIOD_SHORT_LABEL[id]] as const)} className="mb-4" />
      ) : (
        <div className="mb-4" />
      )}
      {tab === 'bilan' ? <BilanTab a={activity} currency={currency} /> : null}
      {tab === 'profit' ? <ProfitTab rows={results} currency={currency} /> : null}
      {tab === 'labor' ? <LaborTab byProject={byProject} byPerson={byPerson} currency={currency} periodLabel={range.label} /> : null}
      {tab === 'materials' ? <MaterialsTab projects={results} data={data} /> : null}
      {tab === 'tops' ? <TopsTab clients={clients} items={items} currency={currency} periodLabel={range.label} /> : null}
    </>
  );
}
