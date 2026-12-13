import * as React from 'react';
import Link from 'next/link';
import { Badge, Card, Select } from '@devispro/ui';
import { MATERIAL_FLAG_LABEL, PROJECT_STATUS_LABEL, materialLines, type MaterialFlag, type ProjectResult, type ReportData } from '@devispro/core';
import { Headline, Note } from './shared';

const FLAG_TONE: Record<Exclude<MaterialFlag, null>, 'danger' | 'warning' | 'info'> = { negative: 'danger', overused: 'danger', overbought: 'warning', idle: 'info' };
const qty = (n: number) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 3 }).format(n);

/** Inventaire des matériaux d'un chantier : prévu au devis, acheté, utilisé, reste sur place. */
export function MaterialsTab({ projects, data }: { projects: ProjectResult[]; data: Pick<ReportData, 'projects' | 'items' | 'progress'> }) {
  const [projectId, setProjectId] = React.useState(() => (projects.find((p) => p.status === 'active') ?? projects[0])?.id ?? '');
  const quoteId = data.projects.find((p) => p.id === projectId)?.quote_id;
  const lines = React.useMemo(
    () =>
      materialLines(
        data.items.filter((i) => i.quote_id === quoteId),
        data.progress.filter((p) => p.project_id === projectId),
      ),
    [data.items, data.progress, quoteId, projectId],
  );
  if (projects.length === 0) return <p className="py-10 text-center text-sm text-muted">Aucun chantier pour l&apos;instant. L&apos;inventaire se fait chantier par chantier.</p>;

  const alerts = lines.filter((l) => l.flag && l.flag !== 'idle');
  const noEntries = lines.length > 0 && lines.every((l) => l.purchased === 0 && l.used === 0);
  return (
    <>
      <div className="mb-4 max-w-md">
        <label htmlFor="rep-project" className="mb-1 block text-sm font-medium">
          Chantier
        </label>
        <Select id="rep-project" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({PROJECT_STATUS_LABEL[p.status].toLowerCase()})
            </option>
          ))}
        </Select>
      </div>

      {lines.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">Ce chantier n&apos;a aucune ligne de matériau dans son devis.</p>
      ) : (
        <>
          <Headline>
            {noEntries ? (
              <>Aucun achat ni usage n&apos;est noté pour ce chantier. Ouvrez-le, onglet avancement, et indiquez les quantités achetées et utilisées pour suivre ce qui reste.</>
            ) : alerts.length > 0 ? (
              <>
                <strong className="text-red-600 dark:text-red-400">{alerts.length}</strong> matériau{alerts.length > 1 ? 'x' : ''} à vérifier sur {lines.length}.
              </>
            ) : (
              <>Rien d&apos;anormal sur les {lines.length} matériaux de ce chantier.</>
            )}
          </Headline>

          <ul className="space-y-2">
            {lines.map((l) => (
              <li key={l.itemId}>
                <Card className="space-y-2 p-3 sm:p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="min-w-0 truncate font-medium">{l.label}</p>
                    {l.flag ? <Badge tone={FLAG_TONE[l.flag]}>{MATERIAL_FLAG_LABEL[l.flag]}</Badge> : null}
                  </div>
                  <dl className="grid grid-cols-4 gap-2 text-sm">
                    <Cell label="Prévu" value={`${qty(l.planned)} ${l.unit}`} />
                    <Cell label={l.clientSupplied ? 'Reçu du client' : 'Acheté'} value={qty(l.purchased)} />
                    <Cell label="Utilisé" value={qty(l.used)} />
                    <Cell label="Reste" value={qty(l.stock)} bad={l.stock < 0} strong />
                  </dl>
                </Card>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm">
            <Link href={`/chantiers/${projectId}`} className="font-medium text-brand-700 underline-offset-2 hover:underline dark:text-brand-300">
              Ouvrir le chantier pour noter les achats et l&apos;usage
            </Link>
          </p>
        </>
      )}
      <Note>
        « Reste » = quantité achetée − quantité utilisée, pour ce chantier seulement. Le stock de votre dépôt (entrées, sorties, seuil d&apos;alerte) viendra dans une seconde étape.
      </Note>
    </>
  );
}

function Cell({ label, value, bad, strong }: { label: string; value: string; bad?: boolean; strong?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`num truncate tabular-nums ${strong ? 'font-semibold' : ''} ${bad ? 'text-red-600 dark:text-red-400' : ''}`}>{value}</dd>
    </div>
  );
}
