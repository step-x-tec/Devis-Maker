'use client';

import * as React from 'react';
import { NotebookPen, Pencil, Plus, Send, Trash2, Users } from 'lucide-react';
import { Badge, Button, Card, Dialog, EmptyState } from '@devispro/ui';
import { WEATHER_LABEL, formatDate, makeMatcher, siteReportText, toIsoDate, whatsappUrl } from '@devispro/core';
import { useTenant } from '../tenant-context';
import { ConfirmDialog } from '../confirm-dialog';
import { SearchField } from '../search-field';
import { JournalForm } from './journal-form';
import { ToolbarSlot } from './toolbar-slot';
import { useCreateSiteLog, useDeleteSiteLog, useSiteLogs, useSiteSnags, useUpdateSiteLog, type SiteLogRow, type SiteSnagRow } from '@/lib/site-journal-queries';
import { WEATHER_ICON } from '@/lib/icons';

/** Journal de chantier : une entrée par passage (travaux, météo, effectif, difficultés), la plus récente en haut. */
export function JournalPanel({ toolbar, projectId, projectName, initialLogs, initialSnags }: { toolbar: HTMLElement | null; projectId: string; projectName: string; initialLogs: SiteLogRow[]; initialSnags: SiteSnagRow[] }) {
  const { tenantId, userId, tenantName, canWrite } = useTenant();
  const { data: logs = [] } = useSiteLogs(projectId, initialLogs);
  const { data: snags = [] } = useSiteSnags(projectId, initialSnags);
  const create = useCreateSiteLog(tenantId, projectId, userId);
  const update = useUpdateSiteLog(projectId);
  const remove = useDeleteSiteLog(projectId);
  const [adding, setAdding] = React.useState(false);
  const [editing, setEditing] = React.useState<SiteLogRow | null>(null);
  const [deleting, setDeleting] = React.useState<SiteLogRow | null>(null);
  const [search, setSearch] = React.useState('');
  const deferred = React.useDeferredValue(search);
  const shown = React.useMemo(() => {
    const match = makeMatcher(deferred);
    return logs.filter((l) => match(l.summary, l.issues, l.log_on, l.weather ? WEATHER_LABEL[l.weather] : null));
  }, [logs, deferred]);

  const openSnags = snags.filter((s) => s.status === 'open');
  /** Point à envoyer au client par WhatsApp : travaux récents et réserves ouvertes, sans montant. Le contact se choisit dans WhatsApp. */
  function sendReport() {
    const text = siteReportText({ project: projectName, company: tenantName, today: toIsoDate(), logs, openSnags });
    window.open(whatsappUrl(null, text), '_blank', 'noopener');
  }

  return (
    <div className="space-y-3">
      <ToolbarSlot slot={toolbar}>
        {logs.length > 0 ? <SearchField className="min-w-0 flex-1" value={search} onChange={setSearch} placeholder="Chercher dans le journal" label="Chercher dans le journal" /> : <div className="flex-1" />}
        {logs.length > 0 || openSnags.length > 0 ? (
          <Button variant="secondary" className="!h-10 shrink-0" icon={Send} onClick={sendReport}>
            <span className="hidden sm:inline">Envoyer le </span>point
          </Button>
        ) : null}
        {canWrite ? (
          <Button className="!h-10 shrink-0" icon={Plus} onClick={() => setAdding(true)}>
            Ajouter <span className="hidden sm:inline">une entrée</span>
          </Button>
        ) : null}
      </ToolbarSlot>

      {logs.length === 0 ? (
        <EmptyState art="invoices" title="Le journal est vide" description="Notez chaque jour ce qui a été fait, la météo et le nombre d'ouvriers. En cas de litige ou de retard, vous avez une trace datée." />
      ) : shown.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted">Aucune entrée ne correspond.</p>
      ) : (
        <Card className="p-0 sm:p-0">
          <ul className="divide-y divide-line">
            {shown.map((l) => {
              const Weather = l.weather ? WEATHER_ICON[l.weather] : null;
              return (
                <li key={l.id} className="flex items-start gap-2 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                      <strong className="text-sm text-ink">{formatDate(l.log_on)}</strong>
                      {l.weather && Weather ? (
                        <Badge tone="neutral" icon={Weather}>
                          {WEATHER_LABEL[l.weather]}
                        </Badge>
                      ) : null}
                      {l.workers !== null ? (
                        <Badge tone="neutral" icon={Users}>
                          {l.workers} ouvrier{l.workers > 1 ? 's' : ''}
                        </Badge>
                      ) : null}
                    </p>
                    <p className="mt-1 whitespace-pre-line text-sm">{l.summary}</p>
                    {l.issues ? <p className="mt-1 whitespace-pre-line text-sm text-amber-700 dark:text-amber-300">Difficultés : {l.issues}</p> : null}
                  </div>
                  {canWrite ? (
                    <div className="flex shrink-0">
                      <button type="button" onClick={() => setEditing(l)} aria-label={`Modifier l'entrée du ${formatDate(l.log_on)}`} className="grid size-10 place-items-center rounded-lg text-muted hover:bg-black/5 hover:text-ink sm:size-8 dark:hover:bg-white/5">
                        <Pencil className="size-4" aria-hidden />
                      </button>
                      <button type="button" onClick={() => setDeleting(l)} aria-label={`Supprimer l'entrée du ${formatDate(l.log_on)}`} className="grid size-10 place-items-center rounded-lg text-red-500 hover:bg-red-500/10 sm:size-8">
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

      <Dialog open={adding} onClose={() => setAdding(false)} icon={NotebookPen} title="Ajouter une entrée au journal">
        {adding ? (
          <JournalForm
            submitLabel="Ajouter"
            onCancel={() => setAdding(false)}
            onSubmit={(v) => {
              create.mutate({ id: crypto.randomUUID(), ...v });
              setAdding(false);
            }}
          />
        ) : null}
      </Dialog>

      <Dialog open={editing !== null} onClose={() => setEditing(null)} icon={Pencil} title="Modifier l'entrée">
        {editing ? (
          <JournalForm
            key={editing.id}
            initial={editing}
            submitLabel="Enregistrer"
            onCancel={() => setEditing(null)}
            onSubmit={(v) => {
              update.mutate({ id: editing.id, ...v });
              setEditing(null);
            }}
          />
        ) : null}
      </Dialog>

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title="Supprimer cette entrée ?"
        confirmLabel="Supprimer l'entrée"
        onConfirm={() => {
          if (deleting) remove.mutate(deleting.id);
          setDeleting(null);
        }}
      >
        <p>
          L'entrée du <strong>{deleting ? formatDate(deleting.log_on) : ''}</strong> sera retirée du journal.
        </p>
        <p className="text-muted">Cette trace datée ne pourra pas être récupérée.</p>
      </ConfirmDialog>
    </div>
  );
}
