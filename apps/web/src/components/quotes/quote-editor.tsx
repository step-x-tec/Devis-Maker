'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Lock } from 'lucide-react';
import { Badge, useToast } from '@devispro/ui';
import {
  QUOTE_STATUS_LABEL,
  catalogItemSchema,
  computeTotals,
  duplicateLine,
  formatMoney,
  friendlyError,
  memoryKey,
  moveLine,
  nextPosition,
  normalize,
  quoteItemSchema,
  renumber,
  type Breakdown,
  type TranslationSource,
} from '@devispro/core';
import { useTenant } from '../tenant-context';
import { keys, useCatalog, useClients, useCreateCatalogItem, useDuplicateQuote, useLaborRates, useQuoteTranslation, type ClientRow, type QuoteItemRow, type QuoteRow } from '@/lib/queries';
import { useSaveQuoteAsTemplate } from '@/lib/template-queries';
import { supabaseBrowser } from '@/lib/supabase/client';
import { TranslatePanel, translationStatus, useSourceHash } from './translate-panel';
import { ActionsBar } from './editor/actions-bar';
import { ProjectLink } from './editor/project-link';
import { HeaderCard } from './editor/header-card';
import { LinesCard } from './editor/lines-card';
import { PriceDetail } from './editor/price-detail';
import { SaveTemplateDialog } from './editor/save-template-dialog';
import { SaveIndicator } from './editor/save-indicator';
import { TotalsCard } from './editor/totals-card';
import { num, toDraft, type Draft, type Head } from './editor/types';
import { useWriteQueue } from './editor/use-write-queue';

const CATALOG_LIST_ID = 'catalog-options';

/**
 * Éditeur de devis. Ce composant orchestre l'état et les écritures ; l'affichage est dans `./editor/*`,
 * l'enregistrement automatique dans `useWriteQueue`, et les opérations sur les lignes (ordre, copie) dans
 * `@devispro/core` (fonctions pures testées). Les droits sont appliqués par la base (RLS) : l'interface ne fait que les refléter.
 */
export function QuoteEditor({
  initialQuote,
  initialItems,
  initialClients,
  initialProjectId,
}: {
  initialQuote: QuoteRow;
  initialItems: QuoteItemRow[];
  initialClients: ClientRow[];
  /** Chantier déjà démarré à partir de ce devis (s'il existe). */
  initialProjectId: string | null;
}) {
  const { tenantId, tenantName, canWrite } = useTenant();
  const router = useRouter();
  const [projectId, setProjectId] = React.useState(initialProjectId);
  const toast = useToast();
  const qc = useQueryClient();
  const sb = React.useMemo(() => supabaseBrowser(), []);
  const { data: clients = [] } = useClients(tenantId, initialClients);
  const { data: catalog = [] } = useCatalog(tenantId);
  const createCatalogItem = useCreateCatalogItem(tenantId);
  const duplicateQuote = useDuplicateQuote(tenantId);
  const { data: laborRates = [] } = useLaborRates(tenantId);
  const saveTemplate = useSaveQuoteAsTemplate(tenantId);
  const [detailId, setDetailId] = React.useState<string | null>(null);
  const [savingTemplate, setSavingTemplate] = React.useState(false);
  const { data: translation, isLoading: translationLoading } = useQuoteTranslation(initialQuote.id);
  const [translating, setTranslating] = React.useState(false);

  const quoteId = initialQuote.id;
  const currency = initialQuote.currency;

  const [head, setHead] = React.useState<Head>({
    title: initialQuote.title,
    client_id: initialQuote.client_id ?? '',
    status: initialQuote.status,
    tva_rate: String(initialQuote.tva_rate),
    discount_pct: String(initialQuote.discount_pct),
    valid_until: initialQuote.valid_until ?? '',
    notes: initialQuote.notes ?? '',
  });
  const [items, setItems] = React.useState<Draft[]>(() => initialItems.map(toDraft));
  // Copies « à jour à l'instant T » lues par les enregistrements différés (évite les valeurs périmées)
  const itemsRef = React.useRef(items);
  itemsRef.current = items;
  const headRef = React.useRef(head);
  headRef.current = head;

  const locked = head.status === 'accepted';
  const editable = canWrite && !locked;

  // Quand tout est enregistré : on rafraîchit la liste des devis (totaux confirmés par le serveur)
  const { enqueue, schedule, cancel, flushAll, waitSaved, saveState } = useWriteQueue(
    React.useCallback(() => void qc.invalidateQueries({ queryKey: keys.quotes(tenantId) }), [qc, tenantId]),
  );

  /* ── En-tête du devis ── */
  const saveHead = React.useCallback(() => {
    const h = headRef.current;
    const title = h.title.trim();
    if (!title) return; // titre vide : on n'enregistre pas
    enqueue('head', async () => {
      const { error } = await sb
        .from('quotes')
        .update({
          title,
          client_id: h.client_id || null,
          status: h.status,
          tva_rate: Math.min(100, num(h.tva_rate)),
          discount_pct: Math.min(100, num(h.discount_pct)),
          valid_until: h.valid_until || null,
          notes: h.notes.trim() || null,
        })
        .eq('id', quoteId);
      if (error) throw new Error(error.message);
    });
  }, [enqueue, sb, quoteId]);

  function setField<K extends keyof Head>(key: K, value: Head[K], immediate = false) {
    setHead((h) => ({ ...h, [key]: value }));
    headRef.current = { ...headRef.current, [key]: value };
    schedule('head', saveHead, immediate ? 0 : undefined);
  }

  /* ── Lignes ── */
  const setList = (list: Draft[]) => {
    setItems(list);
    itemsRef.current = list;
  };

  const saveItem = React.useCallback(
    (id: string) => {
      const d = itemsRef.current.find((x) => x.id === id);
      if (!d) return;
      const parsed = quoteItemSchema.safeParse({ label: d.label, unit: d.unit || 'u', qty: num(d.qty), unit_price: num(d.unit_price) });
      if (!parsed.success) return; // ligne invalide : surlignée en rouge, pas enregistrée
      enqueue(`item:${id}`, async () => {
        const { error } = await sb.from('quote_items').update({ ...parsed.data, breakdown: d.breakdown }).eq('id', id);
        if (error) throw new Error(error.message);
      });
    },
    [enqueue, sb],
  );

  function editItem(id: string, patch: Partial<Draft>) {
    setList(itemsRef.current.map((d) => (d.id === id ? { ...d, ...patch } : d)));
    schedule(`item:${id}`, () => saveItem(id));
  }

  const insertItem = (d: Draft) =>
    enqueue(`item:${d.id}`, async () => {
      const { error } = await sb.from('quote_items').insert({
        id: d.id,
        tenant_id: tenantId,
        quote_id: quoteId,
        position: d.position,
        label: d.label.trim() || 'Nouvelle ligne',
        unit: d.unit.trim() || 'u',
        qty: num(d.qty),
        unit_price: num(d.unit_price),
        breakdown: d.breakdown,
      });
      if (error) throw new Error(error.message);
    });

  const focusLabel = (id: string) => requestAnimationFrame(() => document.getElementById(`label-${id}`)?.focus());

  function addItem() {
    const draft: Draft = { id: crypto.randomUUID(), position: nextPosition(itemsRef.current), label: 'Nouvelle ligne', unit: 'u', qty: '1', unit_price: '0', breakdown: null };
    setList([...itemsRef.current, draft]);
    insertItem(draft);
    focusLabel(draft.id);
  }

  function removeItem(id: string) {
    cancel(`item:${id}`);
    setList(itemsRef.current.filter((d) => d.id !== id));
    enqueue(`item:${id}`, async () => {
      const { error } = await sb.from('quote_items').delete().eq('id', id);
      if (error) throw new Error(error.message);
    });
  }

  /** Ordre des lignes : on renumérote 1..n et on n'écrit que les positions qui changent (+ l'insertion d'une copie). */
  function commitOrder(list: Draft[], inserted?: Draft) {
    const before = new Map(itemsRef.current.map((d) => [d.id, d.position]));
    const renumbered = renumber(list);
    setList(renumbered);
    for (const d of renumbered) {
      if (inserted && d.id === inserted.id) {
        insertItem(d);
      } else if (before.get(d.id) !== d.position) {
        enqueue(`item:${d.id}`, async () => {
          const { error } = await sb.from('quote_items').update({ position: d.position }).eq('id', d.id);
          if (error) throw new Error(error.message);
        });
      }
    }
  }

  function moveItem(id: string, dir: -1 | 1) {
    const moved = moveLine(itemsRef.current, id, dir);
    if (moved) commitOrder(moved);
  }

  function duplicateItem(id: string) {
    const r = duplicateLine(itemsRef.current, id, crypto.randomUUID());
    if (!r) return;
    commitOrder(r.list, r.copy);
    focusLabel(r.copy.id);
  }

  /* ── Bibliothèque d'articles ── */
  const catalogByLabel = React.useMemo(() => {
    const m = new Map<string, (typeof catalog)[number]>();
    for (const c of catalog) if (!m.has(normalize(c.label))) m.set(normalize(c.label), c);
    return m;
  }, [catalog]);
  const libraryKeys = React.useMemo(() => new Set(catalog.map((c) => memoryKey(c.label, c.unit))), [catalog]);
  const inLibrary = (d: Draft) => libraryKeys.has(memoryKey(d.label, d.unit.trim() || 'u'));

  /** Choisir un article de la bibliothèque remplit l'unité et le prix, sans jamais écraser un prix déjà saisi. */
  function onLabelChange(d: Draft, value: string) {
    const match = catalogByLabel.get(normalize(value));
    if (match && num(d.unit_price) === 0) {
      editItem(d.id, { label: value, unit: match.unit, unit_price: String(match.unit_price) });
    } else {
      editItem(d.id, { label: value });
    }
  }

  /** Désignation anglaise relue (si elle existe) : enregistrée avec l'article pour les traductions futures. */
  const translatedLabel = (id: string) => {
    if (!translation?.row.reviewed) return null;
    return translation.content.items.find((i) => i.id === id)?.label.trim() || null;
  };

  const toCatalogInput = (d: Draft) =>
    catalogItemSchema.safeParse({ label: d.label, unit: d.unit.trim() || 'u', unit_price: num(d.unit_price), category: '', label_en: translatedLabel(d.id) ?? '' });

  function saveToLibrary(d: Draft) {
    const parsed = toCatalogInput(d);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? 'Ligne invalide');
      return;
    }
    createCatalogItem.mutate(
      { id: crypto.randomUUID(), ...parsed.data },
      { onSuccess: () => toast.success('Article enregistré dans la bibliothèque.'), onError: (e) => toast.error(friendlyError(e)) },
    );
  }

  const notInLibrary = items.filter((d) => d.label.trim() && !inLibrary(d));
  function saveAllToLibrary() {
    const seen = new Set<string>();
    let saved = 0;
    for (const d of notInLibrary) {
      const k = memoryKey(d.label, d.unit.trim() || 'u');
      if (seen.has(k)) continue;
      seen.add(k);
      const parsed = toCatalogInput(d);
      if (!parsed.success) continue;
      saved += 1;
      createCatalogItem.mutate({ id: crypto.randomUUID(), ...parsed.data }, { onError: (e) => toast.error(friendlyError(e)) });
    }
    if (saved > 0) toast.success(`${saved} article${saved > 1 ? 's' : ''} enregistré${saved > 1 ? 's' : ''} dans la bibliothèque.`);
  }

  /* ── Duplication du devis ── */
  async function duplicateThisQuote() {
    await waitSaved();
    duplicateQuote.mutate(
      { sourceId: quoteId, title: `${head.title.trim().slice(0, 188)} (copie)` },
      {
        onSuccess: (newId) => {
          toast.success('Copie créée en brouillon.');
          router.push(`/devis/${newId}`);
        },
        onError: (e) => toast.error(friendlyError(e)),
      },
    );
  }

  /** Appliquer un sous-détail : le prix unitaire calculé est écrit avec le détail (la base ne lit que le prix). */
  function applyDetail(id: string, breakdown: Breakdown | null, unitPrice: number) {
    editItem(id, { breakdown, unit_price: String(unitPrice) });
    flushAll();
  }

  async function saveAsTemplate(v: { name: string; trade: string | null }) {
    await waitSaved();
    saveTemplate.mutate(
      { quoteId, ...v },
      {
        onSuccess: () => {
          setSavingTemplate(false);
          toast.success('Modèle enregistré : retrouvez-le dans « Modèles ».');
        },
        onError: (e) => toast.error(friendlyError(e)),
      },
    );
  }

  /* ── Traduction ── */
  const translationSource = React.useMemo<TranslationSource>(
    () => ({
      title: head.title.trim(),
      notes: head.notes.trim() || null,
      items: items.map((d) => ({ id: d.id, label: d.label.trim(), unit: d.unit.trim() || 'u' })),
    }),
    [head.title, head.notes, items],
  );
  const sourceHash = useSourceHash(translationSource);
  const trStatus = translationStatus(translation, sourceHash, translationLoading);

  /* ── Totaux instantanés (même formule que le trigger SQL) ── */
  const totals = React.useMemo(
    () =>
      computeTotals(
        items.map((d) => ({ qty: num(d.qty), unit_price: num(d.unit_price) })),
        Math.min(100, num(head.tva_rate)),
        Math.min(100, num(head.discount_pct)),
      ),
    [items, head.tva_rate, head.discount_pct],
  );

  /** Partage WhatsApp : texte seulement, aucun lien privé n'est créé. */
  function shareWhatsApp() {
    const text = `${tenantName}\nDevis ${initialQuote.number} — ${head.title.trim()}\nTotal TTC : ${formatMoney(totals.total, currency)}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  }

  return (
    <div className="pb-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href="/devis" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden /> Devis
        </Link>
        <SaveIndicator state={saveState} />
      </div>

      <ActionsBar
        quoteId={quoteId}
        canWrite={canWrite}
        translationStatus={trStatus}
        duplicating={duplicateQuote.isPending}
        onTranslate={() => setTranslating(true)}
        onDuplicate={duplicateThisQuote}
        onSaveTemplate={() => setSavingTemplate(true)}
        onShare={shareWhatsApp}
      />

      <div className="mb-1 flex flex-wrap items-center gap-2">
        <span className="font-mono text-sm text-muted">{initialQuote.number}</span>
        <Badge tone={locked ? 'success' : 'neutral'}>{QUOTE_STATUS_LABEL[head.status]}</Badge>
        {locked ? (
          <span className="inline-flex items-center gap-1 text-xs text-muted">
            <Lock className="size-3.5" aria-hidden /> Devis accepté : lignes verrouillées
          </span>
        ) : null}
        {locked ? <ProjectLink quoteId={quoteId} title={head.title} canWrite={canWrite} projectId={projectId} onStarted={setProjectId} /> : null}
      </div>

      <HeaderCard head={head} clients={clients} canWrite={canWrite} editable={editable} locked={locked} hasProject={projectId !== null} onField={setField} onBlur={flushAll} />

      <LinesCard
        items={items}
        currency={currency}
        canWrite={canWrite}
        editable={editable}
        catalogListId={CATALOG_LIST_ID}
        inLibrary={inLibrary}
        notInLibraryCount={notInLibrary.length}
        onLabelChange={onLabelChange}
        onEdit={editItem}
        onBlur={flushAll}
        onAdd={addItem}
        onRemove={removeItem}
        onMove={moveItem}
        onDuplicate={duplicateItem}
        onSaveToLibrary={saveToLibrary}
        onSaveAllToLibrary={saveAllToLibrary}
        onOpenDetail={setDetailId}
      />

      <TotalsCard totals={totals} currency={currency} discountPct={num(head.discount_pct)} tvaRate={num(head.tva_rate)} />

      {editable ? (
        <datalist id={CATALOG_LIST_ID}>
          {catalog.slice(0, 1500).map((c) => (
            <option key={c.id} value={c.label}>
              {formatMoney(Number(c.unit_price), currency)} / {c.unit}
            </option>
          ))}
        </datalist>
      ) : null}

      {detailId && items.some((d) => d.id === detailId) ? (
        <PriceDetail
          key={detailId}
          line={items.find((d) => d.id === detailId)!}
          currency={currency}
          rates={laborRates}
          editable={editable}
          onApply={(b, price) => applyDetail(detailId, b, price)}
          onClose={() => setDetailId(null)}
        />
      ) : null}

      <SaveTemplateDialog open={savingTemplate} defaultName={head.title.trim()} pending={saveTemplate.isPending} onClose={() => setSavingTemplate(false)} onSubmit={saveAsTemplate} />

      <TranslatePanel open={translating} onClose={() => setTranslating(false)} quoteId={quoteId} source={translationSource} hash={sourceHash} beforeRun={waitSaved} />
    </div>
  );
}
