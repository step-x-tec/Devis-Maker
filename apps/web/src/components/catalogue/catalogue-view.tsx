'use client';

import * as React from 'react';
import { BookOpen, HardHat, Languages, Pencil, Plus, Trash2 } from 'lucide-react';
import { Badge, Button, Card, Dialog, EmptyState, Field, Input, PageHeader, cn, useToast } from '@devispro/ui';
import { catalogItemSchema, formatMoney, friendlyError, glossaryTermSchema, makeMatcher } from '@devispro/core';
import { useTenant } from '../tenant-context';
import { ConfirmDialog } from '../confirm-dialog';
import { ListMore } from '../list-more';
import { SearchField } from '../search-field';
import { useProgressiveList } from '@/lib/use-progressive-list';
import { LaborRatesPanel } from './labor-rates-panel';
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
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="tablist" aria-label="Sections">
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
                'inline-flex h-9 items-center gap-1.5 rounded-lg border px-4 text-sm font-medium transition-colors',
                tab === value ? 'border-ink bg-ink text-surface' : 'border-line bg-surface text-muted hover:text-ink',
              )}
            >
              <Icon className="size-4" aria-hidden /> {label}
            </button>
          ))}
        </div>
        {tab === 'items' && items.length > 0 ? <SearchField value={search} onChange={setSearch} placeholder="Rechercher un article (nom, catégorie)…" label="Rechercher un article" /> : null}
      </PageHeader>

      {tab === 'items' ? (
        <>
          {items.length === 0 ? (
            <EmptyState
              art="catalogue"
              title="Bibliothèque vide"
              description="Enregistrez vos fournitures et prestations habituelles avec leur prix : elles se retrouvent en quelques lettres dans chaque devis. Vous pouvez aussi enregistrer une ligne directement depuis un devis."
              action={canWrite ? <Button onClick={() => setEditing('new')}>Ajouter un article</Button> : undefined}
            />
          ) : filtered.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted">Aucun article ne correspond.</p>
          ) : (
            <>
            {deferred.trim() ? <p className="mb-2 text-xs text-muted">{filtered.length.toLocaleString('fr-FR')} résultat{filtered.length > 1 ? 's' : ''}</p> : null}
            <ul className="space-y-2.5">
              {list.shown.map((i) => (
                <li key={i.id}>
                  <Card className="flex items-center justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{i.label}</p>
                      <p className="truncate text-xs text-muted">
                        {formatMoney(Number(i.unit_price), currency)} / {i.unit}
                        {i.label_en ? <> · 🇬🇧 {i.label_en}</> : null}
                      </p>
                      {i.category ? <Badge className="mt-1.5">{i.category}</Badge> : null}
                    </div>
                    {canWrite ? (
                      <div className="flex shrink-0 gap-1">
                        <button type="button" onClick={() => setEditing(i)} aria-label={`Modifier ${i.label}`} className="grid size-10 place-items-center rounded-lg text-muted hover:bg-black/5 hover:text-ink dark:hover:bg-white/5">
                          <Pencil className="size-4" />
                        </button>
                        <button type="button" onClick={() => setDeleting(i)} aria-label={`Supprimer ${i.label}`} className="grid size-10 place-items-center rounded-lg text-red-500 hover:bg-red-500/10">
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    ) : null}
                  </Card>
                </li>
              ))}
            </ul>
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
            <ul className="space-y-2">
              {glossary.map((g) => (
                <li key={g.id}>
                  <Card className="flex items-center justify-between gap-3 px-4 py-3">
                    <p className="min-w-0 truncate text-sm">
                      <span className="font-medium">{g.source}</span> <span className="text-muted">→</span> {g.target}
                    </p>
                    {canWrite ? (
                      <button type="button" onClick={() => setDeletingTerm(g)} aria-label={`Supprimer le terme ${g.source}`} className="grid size-11 shrink-0 place-items-center rounded-lg text-red-600 hover:bg-red-500/10 sm:size-9">
                        <Trash2 className="size-4" />
                      </button>
                    ) : null}
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <Dialog open={editing !== null} onClose={() => { setEditing(null); setErrors({}); }} title={editingItem ? "Modifier l'article" : 'Nouvel article'}>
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
            <Button variant="secondary" onClick={() => { setEditing(null); setErrors({}); }}>
              Annuler
            </Button>
            <Button type="submit" loading={create.isPending || update.isPending}>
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
