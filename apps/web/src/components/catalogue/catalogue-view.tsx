'use client';

import * as React from 'react';
import { BookOpen, HardHat, Languages, Package, Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import { Button, Card, Dialog, EmptyState, Field, IconTile, Input, PageHeader, cn, useToast } from '@devispro/ui';
import { catalogItemSchema, formatMoney, friendlyError, glossaryTermSchema, makeMatcher } from '@devispro/core';
import { useTenant } from '../tenant-context';
import { ConfirmDialog } from '../confirm-dialog';
import { ListMore } from '../list-more';
import { SearchField } from '../search-field';
import { useProgressiveList } from '@/lib/use-progressive-list';
import { LaborRatesPanel } from './labor-rates-panel';
import { useCreateIntent } from '@/lib/use-create-intent';
import {
  useCatalog,
  useCreateCatalogItem,
  useCreateGlossaryTerm,
  useDeleteCatalogItem,
  useDeleteGlossaryTerm,
  useGlossary,
  useUpdateCatalogItem,
  type CatalogRow,
  type GlossaryRow,
  type LaborRateRow,
} from '@/lib/queries';

type Tab = 'items' | 'labor' | 'glossary';

export function CatalogueView({
  initialItems,
  initialGlossary,
  initialRates,
}: {
  initialItems: CatalogRow[];
  initialGlossary: GlossaryRow[];
  initialRates: LaborRateRow[];
}) {
  const { tenantId, currency, canWrite } = useTenant();
  const toast = useToast();
  const { data: items = [] } = useCatalog(tenantId, initialItems);
  const { data: glossary = [] } = useGlossary(tenantId, initialGlossary);
  const create = useCreateCatalogItem(tenantId);
  const update = useUpdateCatalogItem(tenantId);
  const remove = useDeleteCatalogItem(tenantId);
  const addTerm = useCreateGlossaryTerm(tenantId);
  const removeTerm = useDeleteGlossaryTerm(tenantId);

  const [tab, setTab] = React.useState<Tab>('items');
  const [search, setSearch] = React.useState('');
  const deferred = React.useDeferredValue(search);
  const [editing, setEditing] = React.useState<CatalogRow | 'new' | null>(null);
  const [deleting, setDeleting] = React.useState<CatalogRow | null>(null);
  const [deletingTerm, setDeletingTerm] = React.useState<GlossaryRow | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  useCreateIntent(() => { setTab('items'); setEditing('new'); }, canWrite);

  const filtered = React.useMemo(() => {
    const match = makeMatcher(deferred);
    return items.filter((i) => match(i.label, i.category, i.label_en));
  }, [items, deferred]);
  const list = useProgressiveList(filtered, deferred, 50);

  function submitItem(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const parsed = catalogItemSchema.safeParse({
      label: f.get('label'),
      unit: f.get('unit'),
      unit_price: String(f.get('unit_price') ?? '0').replace(',', '.'),
      category: f.get('category') ?? '',
      label_en: f.get('label_en') ?? '',
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      setErrors(next);
      return;
    }
    setErrors({});
    const current = editing;
    const done = { onError: (err: unknown) => toast.error(friendlyError(err)) };
    if (current && current !== 'new') {
      update.mutate({ id: current.id, ...parsed.data }, done);
    } else {
      create.mutate({ id: crypto.randomUUID(), ...parsed.data }, done);
    }
    setEditing(null);
  }

  function submitTerm(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const parsed = glossaryTermSchema.safeParse({ source: f.get('source'), target: f.get('target') });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? 'Invalide');
      return;
    }
    addTerm.mutate({ id: crypto.randomUUID(), ...parsed.data }, { onError: (err) => toast.error(friendlyError(err)) });
    form.reset();
    form.querySelector<HTMLInputElement>('input[name="source"]')?.focus();
  }

  const editingItem = editing && editing !== 'new' ? editing : null;

  return (
    <>
      <PageHeader
        icon={BookOpen}
        title="Articles"
        description={
          tab === 'items'
            ? `${items.length} article${items.length > 1 ? 's' : ''} en bibliothèque`
            : tab === 'labor'
              ? "Coût de vos ouvriers, repris dans le détail des prix"
              : `${glossary.length} terme${glossary.length > 1 ? 's' : ''} imposé${glossary.length > 1 ? 's' : ''}`
        }
        actions={
          canWrite && tab === 'items' ? (
            <Button onClick={() => setEditing('new')}>
              <Plus className="size-4" aria-hidden /> Nouvel article
            </Button>
          ) : null
        }
      >
        <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Sections">
          {(
            [
              ['items', 'Bibliothèque', BookOpen],
              ['labor', "Main d'œuvre", HardHat],
              ['glossary', 'Glossaire de traduction', Languages],
            ] as const
          ).map(([value, label, Icon]) => (
            <button
              key={value}
              role="tab"
              aria-selected={tab === value}
              onClick={() => setTab(value)}
              className={cn(
                'inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-sm font-medium transition-colors',
                tab === value ? 'border-ink bg-ink text-surface' : 'border-line bg-surface text-muted hover:text-ink',
              )}
            >
              <Icon className="size-4" aria-hidden /> {label}
            </button>
          ))}
        </div>
        {tab === 'items' && items.length > 0 ? <SearchField className="min-w-[14rem] flex-1" value={search} onChange={setSearch} placeholder="Rechercher un article (nom, catégorie)…" label="Rechercher un article" /> : null}
        </div>
      </PageHeader>

      {tab === 'items' ? (
        <>
          {items.length === 0 ? (
            <EmptyState
              art="catalogue"
              title="Bibliothèque vide"
              description="Enregistrez vos fournitures et prestations habituelles avec leur prix : elles se retrouvent en quelques lettres dans chaque devis. Vous pouvez aussi enregistrer une ligne directement depuis un devis."
              action={canWrite ? <Button icon={Plus} onClick={() => setEditing('new')}>Ajouter un article</Button> : undefined}
            />
          ) : filtered.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted">Aucun article ne correspond.</p>
          ) : (
            <>
            {deferred.trim() ? <p className="mb-2 text-xs text-muted">{filtered.length.toLocaleString('fr-FR')} résultat{filtered.length > 1 ? 's' : ''}</p> : null}
            <Card className="p-0 sm:p-0">
              <ul className="divide-y divide-line">
                {list.shown.map((i) => (
                  <li key={i.id} className="flex items-center gap-3 px-3 py-2">
                    <IconTile icon={Package} tone="neutral" size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{i.label}</p>
                      <p className="truncate text-xs text-muted">
                        <span className="sm:hidden">
                          {formatMoney(Number(i.unit_price), currency)} / {i.unit}
                          {i.category || i.label_en ? ' · ' : ''}
                        </span>
                        {i.category ? <>{i.category}</> : null}
                        {i.category && i.label_en ? ' · ' : null}
                        {i.label_en ? <>🇬🇧 {i.label_en}</> : null}
                        {!i.category && !i.label_en ? <span className="hidden sm:inline">{i.unit}</span> : null}
                      </p>
                    </div>
                    <p className="hidden shrink-0 text-right text-sm font-semibold tabular-nums sm:block">
                      {formatMoney(Number(i.unit_price), currency)} <span className="text-xs font-normal text-muted">/ {i.unit}</span>
                    </p>
                    {canWrite ? (
                      <div className="flex shrink-0">
                        <button type="button" onClick={() => setEditing(i)} aria-label={`Modifier ${i.label}`} className="grid size-10 place-items-center rounded-lg text-muted hover:bg-black/5 hover:text-ink sm:size-8 dark:hover:bg-white/5">
                          <Pencil className="size-4" />
                        </button>
                        <button type="button" onClick={() => setDeleting(i)} aria-label={`Supprimer ${i.label}`} className="grid size-10 place-items-center rounded-lg text-red-500 hover:bg-red-500/10 sm:size-8">
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            </Card>
            <ListMore hasMore={list.hasMore} remaining={list.remaining} sentinelRef={list.sentinelRef} onMore={list.more} />
            </>
          )}
        </>
      ) : tab === 'labor' ? (
        <LaborRatesPanel initialRates={initialRates} />
      ) : (
        <>
          <Card className="mb-4 space-y-3">
            <p className="text-sm text-muted">
              Imposez la traduction de vos termes maison. Ils <strong className="text-ink">priment sur le glossaire BTP intégré</strong> lors de la traduction d'un devis en anglais.
            </p>
            {canWrite ? (
              <form onSubmit={submitTerm} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                <Field label="En français" htmlFor="g-source">
                  <Input id="g-source" name="source" placeholder="chaînage" maxLength={120} required />
                </Field>
                <Field label="En anglais" htmlFor="g-target">
                  <Input id="g-target" name="target" placeholder="ring beam" maxLength={160} required />
                </Field>
                <Button type="submit" loading={addTerm.isPending}>
                  <Plus className="size-4" aria-hidden /> Ajouter
                </Button>
              </form>
            ) : null}
          </Card>
          {glossary.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">Aucun terme personnalisé : le glossaire BTP intégré (≈ 370 termes) est utilisé.</p>
          ) : (
            <Card className="p-0 sm:p-0">
              <ul className="divide-y divide-line">
                {glossary.map((g) => (
                  <li key={g.id} className="flex items-center justify-between gap-3 px-3 py-1.5">
                    <p className="flex min-w-0 items-center gap-2 truncate text-sm">
                      <Languages className="size-4 shrink-0 text-muted" aria-hidden />
                      <span className="font-medium">{g.source}</span> <span className="text-muted">→</span> {g.target}
                    </p>
                    {canWrite ? (
                      <button type="button" onClick={() => setDeletingTerm(g)} aria-label={`Supprimer le terme ${g.source}`} className="grid size-10 shrink-0 place-items-center rounded-lg text-red-600 hover:bg-red-500/10 sm:size-8">
                        <Trash2 className="size-4" />
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}

      <Dialog open={editing !== null} onClose={() => { setEditing(null); setErrors({}); }} icon={Package} title={editingItem ? "Modifier l'article" : 'Nouvel article'}>
        <form key={editingItem?.id ?? 'new'} onSubmit={submitItem} noValidate className="space-y-3">
          <Field label="Désignation" htmlFor="c-label" error={errors.label}>
            <Input id="c-label" name="label" defaultValue={editingItem?.label ?? ''} maxLength={300} autoFocus required />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Unité" htmlFor="c-unit" error={errors.unit}>
              <Input id="c-unit" name="unit" defaultValue={editingItem?.unit ?? 'u'} maxLength={20} placeholder="u, m², ml, j…" />
            </Field>
            <Field label={`Prix unitaire (${currency})`} htmlFor="c-price" error={errors.unit_price}>
              <Input id="c-price" name="unit_price" inputMode="decimal" defaultValue={editingItem ? String(editingItem.unit_price) : ''} placeholder="0" />
            </Field>
          </div>
          <Field label="Catégorie (facultatif)" htmlFor="c-cat" error={errors.category}>
            <Input id="c-cat" name="category" defaultValue={editingItem?.category ?? ''} maxLength={80} placeholder="Maçonnerie, Électricité…" />
          </Field>
          <Field label="Désignation en anglais (facultatif)" htmlFor="c-en" error={errors.label_en}>
            <Input id="c-en" name="label_en" defaultValue={editingItem?.label_en ?? ''} maxLength={300} placeholder="Utilisée telle quelle lors de la traduction d'un devis" />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button icon={X} variant="secondary" onClick={() => { setEditing(null); setErrors({}); }}>
              Annuler
            </Button>
            <Button icon={Save} type="submit" loading={create.isPending || update.isPending}>
              Enregistrer
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title="Supprimer l'article ?"
        confirmLabel="Supprimer l’article"
        onConfirm={() => {
          if (deleting) remove.mutate(deleting.id, { onError: (err) => toast.error(friendlyError(err)) });
          setDeleting(null);
        }}
      >
        <p>
          <strong>{deleting?.label}</strong> sera retiré de la bibliothèque.
        </p>
        <p className="text-muted">Les devis déjà créés ne sont pas modifiés.</p>
      </ConfirmDialog>

      <ConfirmDialog
        open={deletingTerm !== null}
        onClose={() => setDeletingTerm(null)}
        title="Supprimer ce terme ?"
        confirmLabel="Supprimer le terme"
        onConfirm={() => {
          if (deletingTerm) removeTerm.mutate(deletingTerm.id, { onError: (err) => toast.error(friendlyError(err)) });
          setDeletingTerm(null);
        }}
      >
        <p>
          <strong>{deletingTerm?.source}</strong> → {deletingTerm?.target}
        </p>
        <p className="text-muted">Les traductions suivantes utiliseront de nouveau le glossaire BTP intégré pour ce terme.</p>
      </ConfirmDialog>
    </>
  );
}
