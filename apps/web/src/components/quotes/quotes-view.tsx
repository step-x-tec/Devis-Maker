'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Copy, FileText, Plus, Search } from 'lucide-react';
import { Badge, Button, Card, Dialog, EmptyState, Field, Input, PageHeader, Select, cn, useToast } from '@devispro/ui';
import {
  QUOTE_STATUS_LABEL,
  countryByCode,
  formatDate,
  formatMoney,
  friendlyError,
  quoteCreateSchema,
  type QuoteStatus,
} from '@devispro/core';
import { useTenant } from '../tenant-context';
import { useClients, useCreateQuote, useDuplicateQuote, useQuotes, type ClientRow, type QuoteRow } from '@/lib/queries';

export const STATUS_TONE: Record<QuoteStatus, 'neutral' | 'info' | 'success' | 'danger' | 'warning'> = {
  draft: 'neutral',
  sent: 'info',
  accepted: 'success',
  rejected: 'danger',
  expired: 'warning',
};

const FILTERS: Array<{ value: QuoteStatus | 'all'; label: string }> = [
  { value: 'all', label: 'Tous' },
  { value: 'draft', label: 'Brouillons' },
  { value: 'sent', label: 'Envoyés' },
  { value: 'accepted', label: 'Acceptés' },
  { value: 'rejected', label: 'Refusés' },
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
  const [titleError, setTitleError] = React.useState<string | null>(null);

  const clientName = React.useMemo(() => new Map(clients.map((c) => [c.id, c.name])), [clients]);

  const visible = React.useMemo(() => {
    const q = deferred.trim().toLowerCase();
    return quotes.filter(
      (x) =>
        (filter === 'all' || x.status === filter) &&
        (!q || x.title.toLowerCase().includes(q) || x.number.toLowerCase().includes(q) || (clientName.get(x.client_id ?? '') ?? '').toLowerCase().includes(q)),
    );
  }, [quotes, filter, deferred, clientName]);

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
        title="Devis"
        description={`${quotes.length} devis`}
        actions={
          canWrite ? (
            <Button onClick={() => setCreating(true)}>
              <Plus className="size-4" aria-hidden /> Nouveau devis
            </Button>
          ) : null
        }
      />

      {quotes.length > 0 ? (
        <div className="mb-4 space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <Input
              type="search"
              placeholder="Rechercher par titre, numéro ou client…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
              aria-label="Rechercher un devis"
            />
          </div>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0" role="tablist" aria-label="Filtrer par statut">
            {FILTERS.map((f) => (
              <button
                key={f.value}
                role="tab"
                aria-selected={filter === f.value}
                onClick={() => setFilter(f.value)}
                className={cn(
                  'h-10 shrink-0 rounded-lg border px-4 text-sm font-medium transition-colors',
                  filter === f.value ? 'border-ink bg-ink text-surface' : 'border-line bg-surface text-muted hover:text-ink',
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {quotes.length === 0 ? (
        <EmptyState
          icon={<FileText className="size-8" />}
          title="Aucun devis"
          description="Créez votre premier devis : titre, client, puis ajoutez vos lignes."
          action={canWrite ? <Button onClick={() => setCreating(true)}>Créer un devis</Button> : undefined}
        />
      ) : visible.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">Aucun devis ne correspond.</p>
      ) : (
        <ul className="space-y-2.5">
          {visible.map((q) => (
            <li key={q.id} className="relative">
              <Link href={`/devis/${q.id}`} prefetch className="block min-w-0">
                <Card className="space-y-1.5 p-4 transition-shadow hover:shadow-md">
                  <div className="flex items-start justify-between gap-3">
                    <p className="line-clamp-2 min-w-0 break-words font-semibold">{q.title}</p>
                    <Badge tone={STATUS_TONE[q.status]} className="shrink-0">
                      {QUOTE_STATUS_LABEL[q.status]}
                    </Badge>
                  </div>
                  <p className="truncate text-xs text-muted">
                    <span className="font-mono">{q.number}</span> · {q.client_id ? (clientName.get(q.client_id) ?? 'Client') : 'Sans client'} · {formatDate(q.issued_on)}
                  </p>
                  <p className="text-lg font-semibold tabular-nums">{formatMoney(Number(q.total), q.currency)}</p>
                </Card>
              </Link>
              {canWrite ? (
                <button
                  type="button"
                  onClick={() => duplicateQuote(q)}
                  disabled={duplicate.isPending}
                  aria-label={`Dupliquer ${q.title}`}
                  title="Dupliquer en brouillon"
                  className="absolute bottom-1 right-1 grid size-11 place-items-center rounded-xl text-muted transition-colors hover:text-ink active:bg-black/5 disabled:opacity-50"
                >
                  <Copy className={cn('size-4', duplicatingId === q.id && 'animate-pulse')} aria-hidden />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <Dialog open={creating} onClose={() => setCreating(false)} title="Nouveau devis">
        <form onSubmit={submit} noValidate className="space-y-3">
          <Field label="Titre du devis" htmlFor="q-title" error={titleError}>
            <Input id="q-title" name="title" placeholder="Ex. Construction villa R+1" autoFocus required />
          </Field>
          <Field label="Client" htmlFor="q-client">
            <Select id="q-client" name="client_id" defaultValue="">
              <option value="">— Sans client pour l'instant —</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setCreating(false)}>
              Annuler
            </Button>
            <Button type="submit" loading={create.isPending}>
              Créer
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
