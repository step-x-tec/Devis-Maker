'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { HardHat, Plus } from 'lucide-react';
import { Badge, Button, Card, Dialog, EmptyState, Field, Input, PageHeader, Progress, Select } from '@devispro/ui';
import { PROJECT_STATUS_LABEL, formatDate, friendlyError, toIsoDate } from '@devispro/core';
import { useTenant } from '../tenant-context';
import { STATUS_TONE } from './project-detail';
import { useProjects, useStartProject, type ProjectRow } from '@/lib/project-queries';
import { useQuotes, type QuoteRow } from '@/lib/queries';

export function ProjectsView({
  initialProjects,
  initialQuotes,
  progressByProject,
  clientNames,
}: {
  initialProjects: ProjectRow[];
  initialQuotes: QuoteRow[];
  /** Avancement global (0–100) de chaque chantier, calculé par le serveur au chargement de la page. */
  progressByProject: Record<string, number>;
  clientNames: Record<string, string>;
}) {
  const { tenantId, userId, canWrite } = useTenant();
  const router = useRouter();
  const { data: projects = [] } = useProjects(tenantId, initialProjects);
  const { data: quotes = [] } = useQuotes(tenantId, initialQuotes);
  const start = useStartProject(tenantId, userId);
  const [starting, setStarting] = React.useState(false);
  const [quoteId, setQuoteId] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);

  const quoteById = React.useMemo(() => new Map(quotes.map((q) => [q.id, q])), [quotes]);
  const used = React.useMemo(() => new Set(projects.map((p) => p.quote_id)), [projects]);
  const available = React.useMemo(() => quotes.filter((q) => q.status === 'accepted' && !used.has(q.id)), [quotes, used]);

  function openDialog() {
    setQuoteId(available[0]?.id ?? '');
    setError(null);
    setStarting(true);
  }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const q = quoteById.get(String(f.get('quote_id') ?? ''));
    const name = String(f.get('name') ?? '').trim();
    if (!q) return setError('Choisissez un devis accepté.');
    if (!name) return setError('Donnez un nom au chantier.');
    start.mutate(
      { quoteId: q.id, name: name.slice(0, 200), startedOn: toIsoDate() },
      {
        onSuccess: (id) => {
          setStarting(false);
          router.push(`/chantiers/${id}`);
        },
        onError: (err) => setError(friendlyError(err)),
      },
    );
  }

  const selected = quoteById.get(quoteId);
  const active = projects.filter((p) => p.status !== 'done');
  const done = projects.filter((p) => p.status === 'done');

  const card = (p: ProjectRow) => {
    const q = quoteById.get(p.quote_id);
    const pct = progressByProject[p.id] ?? 0;
    const client = q?.client_id ? clientNames[q.client_id] : undefined;
    return (
      <li key={p.id}>
        <Link href={`/chantiers/${p.id}`} className="block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
          <Card className="space-y-3 transition-colors hover:border-brand-500/50">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-semibold">{p.name}</p>
                <p className="truncate text-xs text-muted">
                  {q ? `${q.number}` : 'Devis'}
                  {client ? ` · ${client}` : ''} · début {formatDate(p.started_on)}
                  {p.due_on ? ` · échéance ${formatDate(p.due_on)}` : ''}
                </p>
              </div>
              <Badge tone={STATUS_TONE[p.status]}>{PROJECT_STATUS_LABEL[p.status]}</Badge>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex-1">
                <Progress value={pct} label={`Avancement : ${p.name}`} />
              </div>
              <span className="w-12 text-right text-sm font-medium tabular-nums">{pct.toLocaleString('fr-FR')} %</span>
            </div>
          </Card>
        </Link>
      </li>
    );
  };

  return (
    <>
      <PageHeader
        title="Chantiers"
        description={projects.length ? `${active.length} en cours · ${done.length} terminé${done.length > 1 ? 's' : ''}` : 'Suivez l’avancement et vos dépenses jusqu’à la fin'}
        actions={
          canWrite ? (
            <Button onClick={openDialog}>
              <Plus className="size-4" aria-hidden /> Démarrer un chantier
            </Button>
          ) : null
        }
      />

      {projects.length === 0 ? (
        <EmptyState
          icon={<HardHat className="size-8" />}
          title="Aucun chantier pour l'instant"
          description="Quand un client accepte un devis, démarrez le chantier : vous suivez l'avancement ligne par ligne, notez vos dépenses et voyez votre marge réelle."
          action={canWrite ? <Button onClick={openDialog}>Démarrer un chantier</Button> : undefined}
        />
      ) : (
        <div className="space-y-6">
          {active.length > 0 ? <ul className="space-y-3">{active.map(card)}</ul> : null}
          {done.length > 0 ? (
            <section aria-label="Chantiers terminés">
              <h2 className="mb-2 text-sm font-semibold text-muted">Terminés</h2>
              <ul className="space-y-3">{done.map(card)}</ul>
            </section>
          ) : null}
        </div>
      )}

      <Dialog open={starting} onClose={() => setStarting(false)} title="Démarrer un chantier">
        {available.length === 0 ? (
          <div className="space-y-4">
            <p className="text-sm text-muted">Aucun devis accepté en attente de chantier. Passez un devis au statut « Accepté », puis revenez ici.</p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setStarting(false)}>
                Fermer
              </Button>
              <Link href="/devis">
                <Button>Voir mes devis</Button>
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="space-y-3">
            <Field label="Devis accepté" htmlFor="s-quote">
              <Select id="s-quote" name="quote_id" value={quoteId} onChange={(e) => setQuoteId(e.target.value)}>
                {available.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.number} · {q.title}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Nom du chantier" htmlFor="s-name" error={error}>
              <Input id="s-name" name="name" key={selected?.id} defaultValue={selected?.title ?? ''} maxLength={200} required autoFocus />
            </Field>
            <p className="text-xs text-muted">Une fois le chantier démarré, le devis reste verrouillé tant que le chantier existe.</p>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="secondary" onClick={() => setStarting(false)}>
                Annuler
              </Button>
              <Button type="submit" loading={start.isPending}>
                Démarrer
              </Button>
            </div>
          </form>
        )}
      </Dialog>
    </>
  );
}
