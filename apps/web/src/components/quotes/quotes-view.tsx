'use client';

import * as React from 'react';
import Link from 'next/link';
import { Amount } from '../amount';
import { useRouter } from 'next/navigation';
import { Copy, FilePlus2, FileText, List, Plus, X, type LucideIcon } from 'lucide-react';
import { Badge, Button, Card, Dialog, EmptyState, Field, Input, PageHeader, TabButton, cn, useToast } from '@devispro/ui';
import {
  QUOTE_STATUS_LABEL,
  countryByCode,
  formatDate,
  friendlyError,
  makeMatcher,
  quoteCreateSchema,
  type QuoteStatus,
} from '@devispro/core';
import { useTenant } from '../tenant-context';
import { ListMore } from '../list-more';
import { SearchField } from '../search-field';
import { ClientPicker } from '../clients/client-picker';
import { useProgressiveList } from '@/lib/use-progressive-list';
import { useClients, useCreateQuote, useDuplicateQuote, useQuotes, type ClientRow, type QuoteRow } from '@/lib/queries';
import { QUOTE_STATUS_ICON } from '@/lib/icons';

export const STATUS_TONE: Record<QuoteStatus, 'neutral' | 'info' | 'success' | 'danger' | 'warning'> = {
  draft: 'neutral',
  sent: 'info',
  accepted: 'success',
  rejected: 'danger',
  expired: 'warning',
};

const FILTERS: Array<{ value: QuoteStatus | 'all'; label: string; icon: LucideIcon }> = [
  { value: 'all', label: 'Tous', icon: List },
  { value: 'draft', label: 'Brouillons', icon: QUOTE_STATUS_ICON.draft },
  { value: 'sent', label: 'Envoyés', icon: QUOTE_STATUS_ICON.sent },
  { value: 'accepted', label: 'Acceptés', icon: QUOTE_STATUS_ICON.accepted },
  { value: 'rejected', label: 'Refusés', icon: QUOTE_STATUS_ICON.rejected },
];

export function QuotesView({
  initialQuotes,
  initialClients,
  openNew,
}: {
  initialQuotes: QuoteRow[];
  initialClients: ClientRow[];
  openNew: boolean;
}) {
  const { tenantId, userId, currency, country, canWrite } = useTenant();
  const router = useRouter();
  const toast = useToast();
  const { data: quotes = [] } = useQuotes(tenantId, initialQuotes);
  const { data: clients = [] } = useClients(tenantId, initialClients);
  const create = useCreateQuote(tenantId, userId, currency, countryByCode(country).defaultTva);
  const duplicate = useDuplicateQuote(tenantId);
  const [duplicatingId, setDuplicatingId] = React.useState<string | null>(null);

  const [filter, setFilter] = React.useState<QuoteStatus | 'all'>('all');
  const [search, setSearch] = React.useState('');
  const deferred = React.useDeferredValue(search);
  const [creating, setCreating] = React.useState(openNew && canWrite);
  // Le bouton « + » de la barre du haut mène à /devis?nouveau=1. Quand on est déjà sur /devis, la page n'est pas recréée : seul le
  // paramètre change. On ouvre donc la fenêtre à chaque arrivée du paramètre, puis on l'efface pour que le « + » suivant agisse encore.
  React.useEffect(() => {
    if (!openNew) return;
    if (canWrite) setCreating(true);
    router.replace('/devis', { scroll: false });
  }, [openNew, canWrite, router]);
  const [newClient, setNewClient] = React.useState('');
  React.useEffect(() => {
    if (!creating) setNewClient('');
  }, [creating]);
  const [titleError, setTitleError] = React.useState<string | null>(null);

  const clientName = React.useMemo(() => new Map(clients.map((c) => [c.id, c.name])), [clients]);

  const visible = React.useMemo(() => {
    const match = makeMatcher(deferred);
    return quotes.filter((x) => (filter === 'all' || x.status === filter) && match(x.title, x.number, clientName.get(x.client_id ?? '')));
  }, [quotes, filter, deferred, clientName]);
  const list = useProgressiveList(visible, `${filter}|${deferred}`);

  function duplicateQuote(q: QuoteRow) {
    setDuplicatingId(q.id);
    duplicate.mutate(
      { sourceId: q.id, title: `${q.title.trim().slice(0, 188)} (copie)` },
      {
        onSuccess: (newId) => {
          toast.success('Copie créée en brouillon.');
          router.push(`/devis/${newId}`);
        },
        onError: (err) => toast.error(friendlyError(err)),
        onSettled: () => setDuplicatingId(null),
      },
    );
  }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const parsed = quoteCreateSchema.safeParse({ title: f.get('title'), client_id: f.get('client_id') });
    if (!parsed.success) {
      setTitleError(parsed.error.issues[0]?.message ?? 'Invalide');
      return;
    }
    setTitleError(null);
    const id = crypto.randomUUID();
    create.mutate(
      { id, ...parsed.data },
      {
        onSuccess: () => {
          setCreating(false);
          router.push(`/devis/${id}`);
        },
        onError: (err) => toast.error(friendlyError(err)),
      },
    );
  }

  return (
    <>
      <PageHeader
        icon={FileText}
        title="Devis"
        description={`${quotes.length} devis`}
        actions={
          canWrite ? (
            <Button onClick={() => setCreating(true)}>
              <Plus className="size-4" aria-hidden /> Nouveau devis
            </Button>
          ) : null
        }
      >
        {quotes.length > 0 ? (
          // Recherche et filtres sur UNE ligne de la barre d'outils (la recherche prend la place qui reste, les filtres passent dessous si l'écran est étroit)
          <div className="flex flex-wrap items-center gap-2">
            <SearchField className="min-w-[14rem] flex-1" value={search} onChange={setSearch} placeholder="Rechercher par titre, numéro ou client…" label="Rechercher un devis" />
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filtrer par statut">
              {FILTERS.map((f) => (
                <TabButton key={f.value} selected={filter === f.value} icon={f.icon} onClick={() => setFilter(f.value)}>
                  {f.label}
                </TabButton>
              ))}
            </div>
          </div>
        ) : null}
      </PageHeader>

      {quotes.length === 0 ? (
        <EmptyState
          art="quotes"
          title="Aucun devis"
          description="Créez votre premier devis : titre, client, puis ajoutez vos lignes."
          action={canWrite ? <Button icon={FilePlus2} onClick={() => setCreating(true)}>Créer un devis</Button> : undefined}
        />
      ) : visible.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">Aucun devis ne correspond.</p>
      ) : (
        <>
        {deferred.trim() || filter !== 'all' ? <p className="mb-2 text-xs text-muted">{visible.length.toLocaleString('fr-FR')} résultat{visible.length > 1 ? 's' : ''}</p> : null}
        <Card className="p-0 sm:p-0">
          <ul className="divide-y divide-line">
            {list.shown.map((q) => (
              <li key={q.id} className="flex items-center transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.04]">
                <Link href={`/devis/${q.id}`} className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{q.title}</p>
                    <p className="truncate text-xs text-muted">
                      <span className="font-mono">{q.number}</span> · {q.client_id ? (clientName.get(q.client_id) ?? 'Client') : 'Sans client'} · {formatDate(q.issued_on)}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-0.5 sm:flex-row sm:items-center sm:gap-3">
                    <p className="text-sm font-semibold tabular-nums">
                      <Amount value={Number(q.total)} currency={q.currency} />
                    </p>
                    <Badge tone={STATUS_TONE[q.status]} icon={QUOTE_STATUS_ICON[q.status]} className="sm:w-24">
                      {QUOTE_STATUS_LABEL[q.status]}
                    </Badge>
                  </div>
                </Link>
                {canWrite ? (
                  <button
                    type="button"
                    onClick={() => duplicateQuote(q)}
                    disabled={duplicate.isPending}
                    aria-label={`Dupliquer ${q.title}`}
                    title="Dupliquer en brouillon"
                    className="mr-1 grid size-10 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:text-ink active:bg-black/5 disabled:opacity-50 sm:size-9"
                  >
                    <Copy className={cn('size-4', duplicatingId === q.id && 'animate-pulse')} aria-hidden />
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </Card>
        <ListMore hasMore={list.hasMore} remaining={list.remaining} sentinelRef={list.sentinelRef} onMore={list.more} />
        </>
      )}

      <Dialog open={creating} onClose={() => setCreating(false)} icon={FilePlus2} title="Nouveau devis">
        <form onSubmit={submit} noValidate className="space-y-3">
          <Field label="Titre du devis" htmlFor="q-title" error={titleError}>
            <Input id="q-title" name="title" placeholder="Ex. Construction villa R+1" autoFocus required />
          </Field>
          <Field label="Client" htmlFor="q-client">
            <ClientPicker id="q-client" name="client_id" value={newClient} onChange={setNewClient} clients={clients} emptyLabel="— Sans client pour l'instant —" />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button icon={X} variant="secondary" onClick={() => setCreating(false)}>
              Annuler
            </Button>
            <Button icon={Plus} type="submit" loading={create.isPending}>
              Créer
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
