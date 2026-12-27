'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FileText, HardHat, Play, Plus, X } from 'lucide-react';
import { Badge, Button, Card, Dialog, EmptyState, Field, Input, PageHeader, Progress, Select } from '@devispro/ui';
import { PROJECT_STATUS_LABEL, formatDate, friendlyError, makeMatcher, toIsoDate } from '@devispro/core';
import { useTenant } from '../tenant-context';
import { STATUS_TONE } from './project-detail';
import { useProjects, useProjectsProgress, useStartProject, type ProjectRow } from '@/lib/project-queries';
import { useProgressiveList } from '@/lib/use-progressive-list';
import { ListMore } from '../list-more';
import { SearchField } from '../search-field';
import { useQuotes, type QuoteRow } from '@/lib/queries';
import { PROJECT_STATUS_ICON } from '@/lib/icons';
import { useCreateIntent } from '@/lib/use-create-intent';

export function ProjectsView({
  initialProjects,
  initialQuotes,
  progressByProject: knownProgress,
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

  useCreateIntent(openDialog, canWrite);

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
  const [search, setSearch] = React.useState('');
  const deferred = React.useDeferredValue(search);
  const matched = React.useMemo(() => {
    const match = makeMatcher(deferred);
    return projects.filter((p) => {
      const q = quoteById.get(p.quote_id);
      return match(p.name, q?.number, q?.client_id ? clientNames[q.client_id] : null);
    });
  }, [projects, deferred, quoteById, clientNames]);
  const active = React.useMemo(() => matched.filter((p) => p.status !== 'done'), [matched]);
  const done = React.useMemo(() => matched.filter((p) => p.status === 'done'), [matched]);
  const activeList = useProgressiveList(active, deferred, 20);
  const doneList = useProgressiveList(done, deferred, 20);
  const progressByProject = useProjectsProgress(tenantId, [...activeList.shown, ...doneList.shown], quotes, knownProgress);

  const card = (p: ProjectRow) => {
    const q = quoteById.get(p.quote_id);
    const pct = progressByProject[p.id] ?? 0;
    const client = q?.client_id ? clientNames[q.client_id] : undefined;
    return (
      <li key={p.id}>
        <Link href={`/chantiers/${p.id}`} className="block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
          <Card interactive className="space-y-2 p-3 hover:border-brand-500/50 sm:p-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-semibold">{p.name}</p>
                <p className="truncate text-xs text-muted">
                  {q ? `${q.number}` : 'Devis'}
                  {client ? ` · ${client}` : ''} · début {formatDate(p.started_on)}
                  {p.due_on ? ` · échéance ${formatDate(p.due_on)}` : ''}
                </p>
              </div>
              <Badge tone={STATUS_TONE[p.status]} icon={PROJECT_STATUS_ICON[p.status]}>{PROJECT_STATUS_LABEL[p.status]}</Badge>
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
        icon={HardHat}
        title="Chantiers"
        description={projects.length ? `${projects.filter((p) => p.status !== 'done').length} en cours · ${projects.filter((p) => p.status === 'done').length} terminé${projects.filter((p) => p.status === 'done').length > 1 ? 's' : ''}` : 'Suivez l’avancement et vos dépenses jusqu’à la fin'}
        actions={
          canWrite ? (
            <Button onClick={openDialog}>
              <Plus className="size-4" aria-hidden /> Démarrer un chantier
            </Button>
          ) : null
        }
      >
        {projects.length >= 8 ? <SearchField value={search} onChange={setSearch} placeholder="Rechercher un chantier (nom, devis, client)…" label="Rechercher un chantier" /> : null}
      </PageHeader>

      {projects.length === 0 ? (
        <EmptyState
          art="site"
          title="Aucun chantier pour l'instant"
          description="Quand un client accepte un devis, démarrez le chantier : vous suivez l'avancement ligne par ligne, notez vos dépenses et voyez votre marge réelle."
          action={canWrite ? <Button icon={HardHat} onClick={openDialog}>Démarrer un chantier</Button> : undefined}
        />
      ) : (
        <>
          {matched.length === 0 ? <p className="py-10 text-center text-sm text-muted">Aucun chantier ne correspond.</p> : null}
          <div className="space-y-6">
            {active.length > 0 ? (
              <div>
                <ul className="space-y-2">{activeList.shown.map(card)}</ul>
                <ListMore hasMore={activeList.hasMore} remaining={activeList.remaining} sentinelRef={activeList.sentinelRef} onMore={activeList.more} />
              </div>
            ) : null}
            {done.length > 0 ? (
              <section aria-label="Chantiers terminés">
                <h2 className="mb-2 text-sm font-semibold text-muted">Terminés</h2>
                <ul className="space-y-2">{doneList.shown.map(card)}</ul>
                <ListMore hasMore={doneList.hasMore} remaining={doneList.remaining} sentinelRef={doneList.sentinelRef} onMore={doneList.more} />
              </section>
            ) : null}
          </div>
        </>
      )}

      <Dialog open={starting} onClose={() => setStarting(false)} icon={HardHat} title="Démarrer un chantier">
        {available.length === 0 ? (
          <div className="space-y-4">
            <p className="text-sm text-muted">Aucun devis accepté en attente de chantier. Passez un devis au statut « Accepté », puis revenez ici.</p>
            <div className="flex justify-end gap-2">
              <Button icon={X} variant="secondary" onClick={() => setStarting(false)}>
                Fermer
              </Button>
              <Link href="/devis">
                <Button icon={FileText}>Voir mes devis</Button>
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
              <Button icon={X} variant="secondary" onClick={() => setStarting(false)}>
                Annuler
              </Button>
              <Button icon={Play} type="submit" loading={start.isPending}>
                Démarrer
              </Button>
            </div>
          </form>
        )}
      </Dialog>
    </>
  );
}
