'use client';

import * as React from 'react';
import { CircleCheck, Pencil, Plus, RotateCcw, Trash2, TriangleAlert } from 'lucide-react';
import { Badge, Button, Card, Dialog, EmptyState, TabButton } from '@devispro/ui';
import { SNAG_STATUS_LABEL, daysBetween, formatDate, makeMatcher, snagCounts, toIsoDate, type SnagStatus } from '@devispro/core';
import { useTenant } from '../tenant-context';
import { ConfirmDialog } from '../confirm-dialog';
import { SearchField } from '../search-field';
import { SnagForm } from './snag-form';
import { ToolbarSlot } from './toolbar-slot';
import { useCreateSiteSnag, useDeleteSiteSnag, useSiteSnags, useUpdateSiteSnag, type SiteSnagRow } from '@/lib/site-journal-queries';
import { SNAG_STATUS_ICON } from '@/lib/icons';

type Filter = 'open' | 'resolved' | 'all';

/** Réserves : les défauts à reprendre avant la réception. On les lève une à une ; la date de levée est celle du jour. */
export function SnagsPanel({ toolbar, projectId, initialSnags }: { toolbar: HTMLElement | null; projectId: string; initialSnags: SiteSnagRow[] }) {
  const { tenantId, userId, canWrite } = useTenant();
  const { data: snags = [] } = useSiteSnags(projectId, initialSnags);
  const create = useCreateSiteSnag(tenantId, projectId, userId);
  const update = useUpdateSiteSnag(projectId);
  const remove = useDeleteSiteSnag(projectId);
  const [adding, setAdding] = React.useState(false);
  const [editing, setEditing] = React.useState<SiteSnagRow | null>(null);
  const [deleting, setDeleting] = React.useState<SiteSnagRow | null>(null);
  const [filter, setFilter] = React.useState<Filter>('open');
  const [search, setSearch] = React.useState('');
  const deferred = React.useDeferredValue(search);
  const counts = snagCounts(snags);
  const today = toIsoDate();
  const shown = React.useMemo(() => {
    const match = makeMatcher(deferred);
    return snags.filter((s) => (filter === 'all' || s.status === filter) && match(s.title, s.location, s.detail));
  }, [snags, filter, deferred]);

  const toggle = (s: SiteSnagRow) => update.mutate(s.status === 'open' ? { id: s.id, kind: 'status', status: 'resolved', resolved_on: today } : { id: s.id, kind: 'status', status: 'open', resolved_on: null });

  return (
    <div className="space-y-3">
      <ToolbarSlot slot={toolbar}>
        {snags.length > 0 ? <SearchField className="min-w-0 flex-1" value={search} onChange={setSearch} placeholder="Chercher une réserve" label="Chercher une réserve" /> : <div className="flex-1" />}
        {canWrite ? (
          <Button className="!h-10 shrink-0" icon={Plus} onClick={() => setAdding(true)}>
            Ajouter <span className="hidden sm:inline">une réserve</span>
          </Button>
        ) : null}
      </ToolbarSlot>

      {snags.length > 0 ? (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrer les réserves">
          {(
            [
              ['open', `À reprendre (${counts.open})`],
              ['resolved', `Levées (${counts.resolved})`],
              ['all', `Toutes (${snags.length})`],
            ] as Array<[Filter, string]>
          ).map(([value, label]) => (
            <TabButton key={value} selected={filter === value} onClick={() => setFilter(value)}>
              {label}
            </TabButton>
          ))}
        </div>
      ) : null}

      {snags.length === 0 ? (
        <EmptyState art="invoices" title="Aucune réserve" description="Notez ici ce qui est à reprendre avant la réception (fissure, peinture, finition…). Chaque réserve se lève d'un geste quand c'est corrigé." />
      ) : shown.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted">{filter === 'open' && !deferred.trim() ? 'Aucune réserve à reprendre : tout est levé.' : 'Aucune réserve ne correspond.'}</p>
      ) : (
        <Card className="p-0 sm:p-0">
          <ul className="divide-y divide-line">
            {shown.map((s) => {
              const waiting = s.status === 'open' ? daysBetween(s.raised_on, today) : 0;
              const StatusIcon = SNAG_STATUS_ICON[s.status as SnagStatus];
              return (
                <li key={s.id} className="flex items-start gap-2 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{s.title}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                      <Badge tone={s.status === 'open' ? 'warning' : 'success'} icon={StatusIcon}>
                        {SNAG_STATUS_LABEL[s.status]}
                      </Badge>
                      {s.location ? <span>{s.location}</span> : null}
                      <span>Constatée le {formatDate(s.raised_on)}</span>
                      {s.status === 'open' && waiting >= 7 ? <span className="text-amber-700 dark:text-amber-300">depuis {waiting} jours</span> : null}
                      {s.status === 'resolved' && s.resolved_on ? <span>Levée le {formatDate(s.resolved_on)}</span> : null}
                    </p>
                    {s.detail ? <p className="mt-1 whitespace-pre-line text-sm text-muted">{s.detail}</p> : null}
                  </div>
                  {canWrite ? (
                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
                      <Button size="sm" variant={s.status === 'open' ? 'primary' : 'ghost'} icon={s.status === 'open' ? CircleCheck : RotateCcw} onClick={() => toggle(s)}>
                        {s.status === 'open' ? 'Lever' : 'Rouvrir'}
                      </Button>
                      <button type="button" onClick={() => setEditing(s)} aria-label={`Modifier ${s.title}`} className="grid size-10 place-items-center rounded-lg text-muted hover:bg-black/5 hover:text-ink sm:size-8 dark:hover:bg-white/5">
                        <Pencil className="size-4" aria-hidden />
                      </button>
                      <button type="button" onClick={() => setDeleting(s)} aria-label={`Supprimer ${s.title}`} className="grid size-10 place-items-center rounded-lg text-red-500 hover:bg-red-500/10 sm:size-8">
                        <Trash2 className="size-4" aria-hidden />
                      </button>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <Dialog open={adding} onClose={() => setAdding(false)} icon={TriangleAlert} title="Ajouter une réserve">
        {adding ? (
          <SnagForm
            submitLabel="Ajouter"
            onCancel={() => setAdding(false)}
            onSubmit={(v) => {
              create.mutate({ id: crypto.randomUUID(), ...v });
              setFilter('open');
              setAdding(false);
            }}
          />
        ) : null}
      </Dialog>

      <Dialog open={editing !== null} onClose={() => setEditing(null)} icon={Pencil} title="Modifier la réserve">
        {editing ? (
          <SnagForm
            key={editing.id}
            initial={editing}
            submitLabel="Enregistrer"
            onCancel={() => setEditing(null)}
            onSubmit={(v) => {
              update.mutate({ id: editing.id, kind: 'edit', title: v.title, location: v.location, detail: v.detail });
              setEditing(null);
            }}
          />
        ) : null}
      </Dialog>

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title="Supprimer cette réserve ?"
        confirmLabel="Supprimer la réserve"
        onConfirm={() => {
          if (deleting) remove.mutate(deleting.id);
          setDeleting(null);
        }}
      >
        <p>
          <strong>{deleting?.title}</strong> sera retirée de la liste.
        </p>
        <p className="text-muted">Si elle est simplement corrigée, utilisez plutôt « Lever » : vous gardez la trace.</p>
      </ConfirmDialog>
    </div>
  );
}
