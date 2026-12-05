'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { LayoutTemplate, Trash2 } from 'lucide-react';
import { Badge, Button, Card, Dialog, EmptyState, Field, Input, PageHeader, Select, cn, useToast } from '@devispro/ui';
import {
  BUILTIN_TEMPLATES,
  TEMPLATE_TRADES,
  TEMPLATE_TRADE_LABELS,
  countryByCode,
  friendlyError,
  linesFromTemplate,
  parseBreakdown,
  type BuiltinTemplate,
  type TemplateTrade,
} from '@devispro/core';
import { useTenant } from '../tenant-context';
import { useCatalog, useClients, type CatalogRow, type ClientRow, type TemplateRow } from '@/lib/queries';
import { fetchTemplateItems, useCreateQuoteFromLines, useDeleteTemplate, useTemplates, type NewQuoteLine } from '@/lib/template-queries';

type Filter = 'all' | 'own' | TemplateTrade;
type Choice = { kind: 'builtin'; tpl: BuiltinTemplate } | { kind: 'own'; row: TemplateRow };

export function TemplatesView({
  initialTemplates,
  initialClients,
  initialCatalog,
}: {
  initialTemplates: TemplateRow[];
  initialClients: ClientRow[];
  initialCatalog: CatalogRow[];
}) {
  const { tenantId, userId, currency, country, canWrite } = useTenant();
  const router = useRouter();
  const toast = useToast();
  const { data: own = [] } = useTemplates(tenantId, initialTemplates);
  const { data: clients = [] } = useClients(tenantId, initialClients);
  const { data: catalog = [] } = useCatalog(tenantId, initialCatalog);
  const create = useCreateQuoteFromLines(tenantId, userId, currency, countryByCode(country).defaultTva);
  const remove = useDeleteTemplate(tenantId);

  const [filter, setFilter] = React.useState<Filter>('all');
  const [choice, setChoice] = React.useState<Choice | null>(null);
  const [deleting, setDeleting] = React.useState<TemplateRow | null>(null);
  const [titleError, setTitleError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  const builtin = BUILTIN_TEMPLATES.filter((t) => filter === 'all' || filter === t.trade);
  const showOwn = filter === 'all' || filter === 'own';
  const defaultName = choice ? (choice.kind === 'builtin' ? choice.tpl.name : choice.row.name) : '';
  const pricedCount = choice?.kind === 'builtin' ? linesFromTemplate(choice.tpl, catalog).filter((l) => l.priced).length : 0;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!choice || busy) return;
    const f = new FormData(e.currentTarget);
    const title = String(f.get('title') ?? '').trim();
    if (!title) return setTitleError('Titre requis');
    if (title.length > 200) return setTitleError('200 caractères au plus');
    setTitleError(null);
    setBusy(true);
    try {
      let lines: NewQuoteLine[];
      let notes: string | null;
      if (choice.kind === 'builtin') {
        lines = linesFromTemplate(choice.tpl, catalog).map((l) => ({ label: l.label, unit: l.unit, qty: l.qty, unit_price: l.unit_price, breakdown: null }));
        notes = choice.tpl.notes;
      } else {
        const items = await fetchTemplateItems(choice.row.id);
        lines = items.map((i) => ({ label: i.label, unit: i.unit, qty: Number(i.qty), unit_price: Number(i.unit_price), breakdown: parseBreakdown(i.breakdown), kind: i.kind, pct: i.pct == null ? null : Number(i.pct) }));
        notes = choice.row.notes;
      }
      const id = await create.mutateAsync({ title, client_id: String(f.get('client_id') ?? '') || null, notes, lines });
      router.push(`/devis/${id}`);
    } catch (err) {
      toast.error(friendlyError(err));
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="Modèles" description="Démarrez un devis complet en un clic, puis ajustez quantités et prix." />

      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Métiers">
        {(
          [
            ['all', 'Tous'],
            ...TEMPLATE_TRADES.map((t) => [t, TEMPLATE_TRADE_LABELS[t]] as const),
            ['own', `Mes modèles (${own.length})`],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            role="tab"
            aria-selected={filter === value}
            onClick={() => setFilter(value)}
            className={cn(
              'inline-flex h-9 items-center rounded-full border px-4 text-sm font-medium transition-colors',
              filter === value ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-surface text-muted hover:text-ink',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {showOwn && own.length > 0 ? (
        <section className="mb-6" aria-label="Mes modèles">
          <h2 className="mb-2 text-sm font-semibold text-muted">Mes modèles</h2>
          <ul className="space-y-2.5">
            {own.map((t) => (
              <li key={t.id}>
                <Card className="flex items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{t.name}</p>
                    {t.trade ? <Badge className="mt-1">{t.trade}</Badge> : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {canWrite ? (
                      <>
                        <Button onClick={() => setChoice({ kind: 'own', row: t })}>Utiliser</Button>
                        <button type="button" onClick={() => setDeleting(t)} aria-label={`Supprimer ${t.name}`} className="grid size-10 place-items-center rounded-lg text-red-500 hover:bg-red-500/10">
                          <Trash2 className="size-4" />
                        </button>
                      </>
                    ) : null}
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {filter === 'own' && own.length === 0 ? (
        <EmptyState
          icon={<LayoutTemplate className="size-8" />}
          title="Aucun modèle personnel"
          description="Ouvrez un de vos devis et choisissez « Enregistrer comme modèle » : lignes, sous-détails de prix et conditions sont conservés."
        />
      ) : null}

      {builtin.length > 0 ? (
        <section aria-label="Modèles par métier">
          {filter === 'all' ? <h2 className="mb-2 text-sm font-semibold text-muted">Modèles par métier</h2> : null}
          <ul className="grid gap-2.5 sm:grid-cols-2">
            {builtin.map((t) => (
              <li key={t.id}>
                <Card className="flex h-full flex-col justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <Badge>{TEMPLATE_TRADE_LABELS[t.trade]}</Badge>
                    <p className="mt-1.5 font-medium">{t.name}</p>
                    <p className="mt-0.5 text-xs text-muted">{t.description}</p>
                    <p className="mt-1 text-xs text-muted">{t.lines.length} lignes</p>
                  </div>
                  {canWrite ? (
                    <Button variant="secondary" onClick={() => setChoice({ kind: 'builtin', tpl: t })}>
                      Utiliser ce modèle
                    </Button>
                  ) : null}
                </Card>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <Dialog open={choice !== null} onClose={() => !busy && setChoice(null)} title="Nouveau devis depuis un modèle">
        <form key={defaultName} onSubmit={submit} noValidate className="space-y-3">
          <Field label="Titre du devis" htmlFor="t-title" error={titleError}>
            <Input id="t-title" name="title" defaultValue={defaultName} maxLength={200} autoFocus required />
          </Field>
          <Field label="Client" htmlFor="t-client">
            <Select id="t-client" name="client_id" defaultValue="">
              <option value="">— Sans client pour l'instant —</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          {choice?.kind === 'builtin' ? (
            <p className="rounded-xl bg-black/5 p-3 text-xs text-muted dark:bg-white/5">
              {pricedCount > 0
                ? `${pricedCount} ligne${pricedCount > 1 ? 's' : ''} reprennent le prix de votre bibliothèque. `
                : 'Les prix sont à renseigner : '}
              Les autres lignes sont à <strong className="text-ink">0</strong> et les quantités sont indicatives. Aucun prix n'est inventé.
            </p>
          ) : null}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setChoice(null)} disabled={busy}>
              Annuler
            </Button>
            <Button type="submit" loading={busy}>
              Créer le devis
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog open={deleting !== null} onClose={() => setDeleting(null)} title="Supprimer le modèle ?">
        <p className="mb-4 text-sm text-muted">« {deleting?.name} » sera supprimé. Les devis déjà créés ne sont pas modifiés.</p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeleting(null)}>
            Annuler
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              if (deleting) remove.mutate(deleting.id, { onError: (err) => toast.error(friendlyError(err)) });
              setDeleting(null);
            }}
          >
            Supprimer
          </Button>
        </div>
      </Dialog>
    </>
  );
}
