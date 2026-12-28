'use client';

import { BackButton } from '@/components/back-button';
import * as React from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Banknote, CalendarDays, ClipboardList, FileText, Flag, ListChecks, NotebookPen, Pencil, Save, Scale, Trash2, TriangleAlert, Wallet, X, type LucideIcon } from 'lucide-react';
import { Badge, Button, Dialog, Field, Glyph, Input, PageHeader, RibbonButton, ribbonItemClass, Select, TabButton, Textarea, useToast } from '@devispro/ui';
import { CONFIRM_WORDS, PROJECT_STATUSES, PROJECT_STATUS_LABEL, formatDate, friendlyError, marketTotals, projectSchema, summarizeProject, type ProjectStatus } from '@devispro/core';
import { useTenant } from '../tenant-context';
import { ConfirmDialog } from '../confirm-dialog';
import { BalancePanel } from './balance-panel';
import { ExpensesPanel } from './expenses-panel';
import { AmendmentProgress } from './amendment-progress';
import { ProgressPanel } from './progress-panel';
import { ReceivedPanel } from './received-panel';
import type { InvoiceRow, PaymentRow } from '@/lib/billing-queries';
import type { PhaseRow, StepRow } from '@/lib/progress-queries';
import { SaveNotice } from './save-notice';
import {
  useDeleteProject,
  useExpenses,
  useProgress,
  useProject,
  useUpdateProject,
  type ExpenseRow,
  type ProgressRow,
  type ProjectRow,
} from '@/lib/project-queries';
import type { LaborRateRow, QuoteItemRow } from '@/lib/queries';
import { PROJECT_STATUS_ICON } from '@/lib/icons';
import { useQuoteAmendments } from '@/lib/amendment-queries';
import type { QuoteAmendments } from '@/lib/amendment-data';
import { useSiteLogs, useSiteSnags, type SiteLogRow, type SiteSnagRow } from '@/lib/site-journal-queries';

// Onglets chargés à la demande : ils ne pèsent pas sur l'ouverture de la fiche.
const JournalPanel = dynamic(() => import('./journal-panel').then((m) => m.JournalPanel));
const SnagsPanel = dynamic(() => import('./snags-panel').then((m) => m.SnagsPanel));
const ProjectPhoto = dynamic(() => import('./project-photo').then((m) => m.ProjectPhoto));

export const STATUS_TONE: Record<ProjectStatus, 'success' | 'warning' | 'neutral'> = { active: 'success', paused: 'warning', done: 'neutral' };

type Tab = 'progress' | 'journal' | 'snags' | 'expenses' | 'received' | 'balance';
const TABS: Array<[Tab, string, LucideIcon, string]> = [
  ['progress', 'Avancement', ListChecks, 'Suivi'],
  ['journal', 'Journal', NotebookPen, 'Journal'],
  ['snags', 'Réserves', TriangleAlert, 'Réserves'],
  ['expenses', 'Dépenses', Wallet, 'Dépenses'],
  ['received', 'Argent reçu', Banknote, 'Reçu'],
  ['balance', 'Bilan', Scale, 'Bilan'],
];

export function ProjectDetail({
  initialProject,
  quote,
  items,
  initialProgress,
  initialPhases,
  initialSteps,
  initialExpenses,
  initialLogs,
  initialSnags,
  initialRates,
  initialInvoices,
  initialPayments,
  initialAmendments,
}: {
  initialProject: ProjectRow;
  quote: { id: string; number: string; title: string; discount_pct: number; currency: string; total: number; status: string };
  items: QuoteItemRow[];
  initialProgress: ProgressRow[];
  initialPhases: PhaseRow[];
  initialSteps: StepRow[];
  initialExpenses: ExpenseRow[];
  initialLogs: SiteLogRow[];
  initialSnags: SiteSnagRow[];
  initialRates: LaborRateRow[];
  initialInvoices: InvoiceRow[];
  initialPayments: PaymentRow[];
  initialAmendments: QuoteAmendments;
}) {
  const { tenantId, currency, canWrite, canDelete } = useTenant();
  const router = useRouter();
  const toast = useToast();
  const projectId = initialProject.id;
  const { data: project = initialProject } = useProject(projectId, initialProject);
  const { data: progress = [] } = useProgress(projectId, initialProgress);
  const { data: expenses = [] } = useExpenses(projectId, initialExpenses);
  const { data: logs = [] } = useSiteLogs(projectId, initialLogs);
  const { data: snags = [] } = useSiteSnags(projectId, initialSnags);
  const { data: amendmentData = initialAmendments } = useQuoteAmendments(quote.id, initialAmendments);
  const update = useUpdateProject(tenantId, projectId);
  const remove = useDeleteProject(tenantId);
  const [tab, setTab] = React.useState<Tab>('progress');
  const [toolbar, setToolbar] = React.useState<HTMLElement | null>(null);
  const [editing, setEditing] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  // « Terminé » se propose seulement quand CHAQUE ligne est à 100 % (la moyenne pondérée arrondie peut afficher 100 % trop tôt)
  const allDone = React.useMemo(() => {
    const pct = new Map(progress.map((p) => [p.item_id, Number(p.pct)]));
    return items.length > 0 && items.every((i) => (pct.get(i.id) ?? 0) >= 100);
  }, [items, progress]);

  const acceptedLines = React.useMemo(() => {
    const ok = new Set(amendmentData.amendments.filter((a) => a.status === 'accepted').map((a) => a.id));
    return amendmentData.items.filter((i) => ok.has(i.amendment_id)).map((i) => ({ id: i.id, qty: Number(i.qty), unit_price: Number(i.unit_price), sign: (i.sign === -1 ? -1 : 1) as 1 | -1, pct: Number(i.pct) }));
  }, [amendmentData]);

  const summary = React.useMemo(
    () =>
      summarizeProject(
        items.map((i) => ({ id: i.id, qty: Number(i.qty), unit_price: Number(i.unit_price), kind: i.kind, pct: i.pct == null ? null : Number(i.pct), client_supplied: i.client_supplied, breakdown: i.breakdown })),
        progress.map((p) => ({ item_id: p.item_id, pct: Number(p.pct) })),
        expenses.map((e) => ({ kind: e.kind, amount: Number(e.amount) })),
        Number(quote.discount_pct),
        acceptedLines,
      ),
    [items, progress, expenses, quote.discount_pct, acceptedLines],
  );
  // Marché = devis + avenants acceptés (même calcul que la base) : c'est lui que l'argent reçu se compare
  const market = React.useMemo(() => marketTotals({ total: quote.total, tax_amount: 0 }, amendmentData.amendments).total, [quote.total, amendmentData.amendments]);

  const [deleteError, setDeleteError] = React.useState<string | null>(null);
  const progressed = progress.filter((p) => Number(p.pct) > 0).length;
  // Un chantier vide se supprime avec une confirmation simple ; avec des données : il faut taper le mot
  const hasData = expenses.length > 0 || progressed > 0 || logs.length > 0 || snags.length > 0;

  function submitEdit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const parsed = projectSchema.safeParse({ name: f.get('name'), started_on: f.get('started_on'), due_on: f.get('due_on') ?? '', notes: f.get('notes') ?? '' });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      setErrors(next);
      return;
    }
    setErrors({});
    update.mutate(parsed.data);
    setEditing(false);
  }

  return (
    <div className="pb-6">
      <PageHeader
        wrapTitle
        pinChildren
        lead={<BackButton href="/chantiers" label="Retour aux chantiers" />}
        title={project.name}
        description={
          // Ligne d'état : statut + dates, qui passent à la ligne au lieu d'être coupés
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {canWrite ? (
              <Select aria-label="Statut du chantier" value={project.status} onChange={(e) => update.mutate({ status: e.target.value as ProjectStatus })} className="!h-7 !w-auto shrink-0 !py-0 text-sm">
                {PROJECT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {PROJECT_STATUS_LABEL[s]}
                  </option>
                ))}
              </Select>
            ) : (
              <Badge tone={STATUS_TONE[project.status]} icon={PROJECT_STATUS_ICON[project.status]}>{PROJECT_STATUS_LABEL[project.status]}</Badge>
            )}
            <span className="inline-flex items-center gap-1.5 max-sm:hidden">
              <CalendarDays className="size-4 shrink-0" aria-hidden /> <span>Début {formatDate(project.started_on)}{project.due_on ? ` · échéance ${formatDate(project.due_on)}` : ''}</span>
            </span>
          </span>
        }
        actions={
          <div role="toolbar" aria-label="Actions du chantier" className="flex items-center gap-0.5 rounded-lg border border-line bg-surface p-0.5">
            {canWrite ? (
              <RibbonButton onClick={() => setEditing(true)} aria-label="Modifier le chantier" title="Modifier le chantier">
                <Glyph icon={Pencil} /> <span className="max-sm:hidden">Modifier</span>
              </RibbonButton>
            ) : null}
            <Link href={`/chantiers/${project.id}/rapport`} aria-label="Rapport de chantier" title="Rapport de chantier" className={ribbonItemClass()}>
              <Glyph icon={ClipboardList} /> <span className="max-sm:hidden">Rapport</span>
            </Link>
            <Link href={`/devis/${quote.id}`} aria-label={`Voir le devis ${quote.number}`} title={`Devis ${quote.number} · ${quote.title}`} className={ribbonItemClass()}>
              <Glyph icon={FileText} /> <span className="max-sm:hidden">Devis<span className="hidden md:inline"> {quote.number}</span></span>
            </Link>
            {canWrite && canDelete ? (
              <>
                {/* La suppression est mise à part : on ne la touche pas par erreur en visant « Devis » */}
                <span aria-hidden className="mx-1 h-5 w-px bg-line" />
                <RibbonButton
                  danger
                  aria-label="Supprimer le chantier"
                  title="Supprimer le chantier"
                  onClick={() => {
                    setDeleteError(null);
                    setDeleting(true);
                  }}
                >
                  <Glyph icon={Trash2} />
                </RibbonButton>
              </>
            ) : null}
          </div>
        }
      >
        <div
          className="grid grid-cols-6 gap-x-1 sm:flex sm:min-w-0 sm:flex-wrap sm:gap-1"
          role="tablist"
          aria-label="Sections du chantier"
          onKeyDown={(e) => {
            // Flèches gauche/droite : passer d'un onglet à l'autre (clavier et lecteurs d'écran)
            if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
            e.preventDefault();
            const i = TABS.findIndex(([v]) => v === tab);
            const next = TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length]![0];
            setTab(next);
            document.getElementById(`tab-${next}`)?.focus();
          }}
        >
          {TABS.map(([value, label, icon, short]) => (
            <TabButton
              key={value}
              id={`tab-${value}`}
              selected={tab === value}
              tile
              icon={icon}
              aria-controls={`panel-${value}`}
              tabIndex={tab === value ? 0 : -1}
              onClick={() => setTab(value)}
            >
              <span className="max-sm:hidden">{label}</span>
              <span aria-hidden className="max-w-full truncate sm:hidden">{short}</span>
              <span className="sr-only sm:hidden">{label}</span>
            </TabButton>
          ))}
        </div>
      </PageHeader>
      <p className="-mt-1 mb-3 inline-flex items-center gap-1.5 text-sm text-muted sm:hidden">
        <CalendarDays className="size-4 shrink-0" aria-hidden /> Début {formatDate(project.started_on)}
        {project.due_on ? ` · échéance ${formatDate(project.due_on)}` : ''}
      </p>
      <div ref={setToolbar} className="mb-4 flex min-w-0 items-center gap-2 empty:hidden" />

      <ProjectPhoto projectId={projectId} projectName={project.name} />

      {project.notes ? <p className="mb-4 whitespace-pre-line rounded-xl bg-black/[0.03] p-3 text-sm dark:bg-white/[0.04]">{project.notes}</p> : null}

      {canWrite && project.status === 'active' && allDone ? (
        <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">
          <span>Toutes les lignes sont terminées.</span>
          <Button icon={Flag} size="sm" onClick={() => update.mutate({ status: 'done' })}>
            Marquer le chantier terminé
          </Button>
        </div>
      ) : null}

      <SaveNotice />

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === 'progress' ? (
          <>
            <ProgressPanel toolbar={toolbar} project={project} items={items} initialProgress={initialProgress} initialPhases={initialPhases} initialSteps={initialSteps} />
            <AmendmentProgress quoteId={quote.id} currency={quote.currency || currency} canWrite={canWrite} quickPctsSetting={project.quick_pcts} initial={initialAmendments} />
          </>
        ) : tab === 'journal' ? (
          <JournalPanel toolbar={toolbar} projectId={projectId} projectName={project.name} initialLogs={initialLogs} initialSnags={initialSnags} />
        ) : tab === 'snags' ? (
          <SnagsPanel toolbar={toolbar} projectId={projectId} initialSnags={initialSnags} />
        ) : tab === 'expenses' ? (
          <ExpensesPanel toolbar={toolbar} projectId={projectId} initialExpenses={initialExpenses} initialRates={initialRates} />
        ) : tab === 'received' ? (
          <ReceivedPanel quote={{ ...quote, total: market }} initialInvoices={initialInvoices} initialPayments={initialPayments} />
        ) : (
          <BalancePanel s={summary} currency={quote.currency || currency} />
        )}
      </div>

      <Dialog open={editing} onClose={() => { setEditing(false); setErrors({}); }} icon={Pencil} title="Modifier le chantier">
        <form key={`${project.updated_at}`} onSubmit={submitEdit} noValidate className="space-y-3">
          <Field label="Nom du chantier" htmlFor="p-name" error={errors.name}>
            <Input id="p-name" name="name" defaultValue={project.name} maxLength={200} required autoFocus />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Début" htmlFor="p-start" error={errors.started_on}>
              <Input id="p-start" name="started_on" type="date" defaultValue={project.started_on} required />
            </Field>
            <Field label="Échéance (facultatif)" htmlFor="p-due" error={errors.due_on}>
              <Input id="p-due" name="due_on" type="date" defaultValue={project.due_on ?? ''} />
            </Field>
          </div>
          <Field label="Notes (facultatif)" htmlFor="p-notes" error={errors.notes}>
            <Textarea id="p-notes" name="notes" defaultValue={project.notes ?? ''} maxLength={4000} rows={3} />
          </Field>
          <div className="flex justify-end gap-2 pt-1">
            <Button icon={X} variant="secondary" onClick={() => { setEditing(false); setErrors({}); }}>
              Annuler
            </Button>
            <Button icon={Save} type="submit">Enregistrer</Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={deleting}
        onClose={() => setDeleting(false)}
        loading={remove.isPending}
        error={deleteError}
        title="Supprimer ce chantier ?"
        confirmLabel="Supprimer le chantier"
        typed={hasData ? { word: CONFIRM_WORDS.delete } : undefined}
        onConfirm={() =>
          remove.mutate(projectId, {
            onSuccess: () => {
              toast.success('Chantier supprimé.');
              router.push('/chantiers');
              router.refresh();
            },
            onError: (err) => setDeleteError(friendlyError(err)),
          })
        }
      >
        <p>
          Le chantier <strong>{project.name}</strong> sera supprimé définitivement.
        </p>
        {hasData ? (
          <ul className="list-disc space-y-1 pl-5">
            {progressed > 0 ? (
              <li>
                l’avancement de <strong>{progressed} ligne{progressed > 1 ? 's' : ''}</strong>
              </li>
            ) : null}
            {expenses.length > 0 ? (
              <li>
                <strong>{expenses.length} dépense{expenses.length > 1 ? 's' : ''}</strong> saisie{expenses.length > 1 ? 's' : ''}
              </li>
            ) : null}
            {logs.length > 0 ? (
              <li>
                <strong>{logs.length} entrée{logs.length > 1 ? 's' : ''}</strong> du journal
              </li>
            ) : null}
            {snags.length > 0 ? (
              <li>
                <strong>{snags.length} réserve{snags.length > 1 ? 's' : ''}</strong>
              </li>
            ) : null}
          </ul>
        ) : null}
        <p className="text-muted">Le devis reste intact. Cette action ne peut pas être annulée.</p>
      </ConfirmDialog>
    </div>
  );
}
