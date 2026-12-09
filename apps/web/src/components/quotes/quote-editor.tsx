'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Lock } from 'lucide-react';
import { Badge, useToast } from '@devispro/ui';
import {
  QUOTE_STATUS_LABEL,
  computeLineAmounts,
  computeTotals,
  duplicateLine,
  formatMoney,
  friendlyError,
  moveWithinKind,
  nextPosition,
  quoteItemSchema,
  renumber,
  type Breakdown,
  type TranslationSource,
} from '@devispro/core';
import { useTenant } from '../tenant-context';
import { keys, useClients, useDuplicateQuote, useLaborRates, useQuoteTranslation, type ClientRow, type QuoteItemRow, type QuoteRow } from '@/lib/queries';
import { useSaveQuoteAsTemplate } from '@/lib/template-queries';
import { useOutbox, writeOrThrow } from '@/lib/outbox';
import dynamic from 'next/dynamic';
import { translationStatus, useSourceHash } from './translation-status';

import { ActionsBar } from './editor/actions-bar';
import { ProjectLink } from './editor/project-link';
import { BillingLink } from './editor/billing-link';
import { HeaderCard } from './editor/header-card';
import { LinesCard } from './editor/lines-card';
import { LaborCard } from './editor/labor-card';
import { SaveTemplateDialog } from './editor/save-template-dialog';
import { RemoveLineDialog, isBlankLine } from './editor/remove-line-dialog';
import { SaveIndicator } from './editor/save-indicator';
import { MobileTotalBar, TotalsCard } from './editor/totals-card';
import { num, toDraft, toLineInput, type Draft, type Head } from './editor/types';
import { useWriteQueue } from './editor/use-write-queue';
import { useQuoteSnapshot } from './editor/use-quote-snapshot';
import { useLibrary } from './editor/use-library';

// Panneau de traduction : chargé à la première ouverture seulement (poids de la page d'édition)
// Chargés à la demande : le détail de prix n'est ouvert que sur une ligne, et le panneau de traduction presque jamais
const PriceDetail = dynamic(() => import('./editor/price-detail').then((m) => m.PriceDetail), { ssr: false });
const TranslatePanel = dynamic(() => import('./translate-panel').then((m) => m.TranslatePanel), { ssr: false });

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
  const { data: clients = [] } = useClients(tenantId, initialClients);
  const duplicateQuote = useDuplicateQuote(tenantId);
  const { data: laborRates = [] } = useLaborRates(tenantId);
  const saveTemplate = useSaveQuoteAsTemplate(tenantId);
  const [detailId, setDetailId] = React.useState<string | null>(null);
  const [savingTemplate, setSavingTemplate] = React.useState(false);
  const { data: translation, isLoading: translationLoading } = useQuoteTranslation(initialQuote.id);
  const [translating, setTranslating] = React.useState(false);
  const [translateLoaded, setTranslateLoaded] = React.useState(false);

  const quoteId = initialQuote.id;
  const scopeKey = `quote:${quoteId}`;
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
  const outbox = useOutbox();
  const queued = outbox.ops.some((o) => o.status === 'pending' && o.scope === scopeKey);
  useQuoteSnapshot(quoteId, head, items, (snap) => {
    setHead(snap.head);
    headRef.current = snap.head;
    setItems(snap.items);
    itemsRef.current = snap.items;
  });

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
    enqueue('head', () =>
      writeOrThrow({
        table: 'quotes',
        action: 'update',
        values: {
          title,
          client_id: h.client_id || null,
          status: h.status,
          tva_rate: Math.min(100, num(h.tva_rate)),
          discount_pct: Math.min(100, num(h.discount_pct)),
          valid_until: h.valid_until || null,
          notes: h.notes.trim() || null,
        },
        match: { column: 'id', value: quoteId },
        scope: scopeKey,
        label: `Devis « ${title} » : en-tête`,
      }),
    );
  }, [enqueue, quoteId, scopeKey]);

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
      const parsed = quoteItemSchema.safeParse({ label: d.label, unit: d.unit || 'u', qty: num(d.qty), unit_price: num(d.unit_price), kind: d.kind, pct: d.pct === null ? null : Math.min(1000, num(d.pct)) });
      if (!parsed.success) return; // ligne invalide : surlignée en rouge, pas enregistrée
      enqueue(`item:${id}`, () =>
        writeOrThrow({ table: 'quote_items', action: 'update', values: { ...parsed.data, breakdown: d.breakdown }, match: { column: 'id', value: id }, scope: scopeKey, label: `Ligne « ${parsed.data.label} » : modification` }),
      );
    },
    [enqueue, scopeKey],
  );

  function editItem(id: string, patch: Partial<Draft>) {
    setList(itemsRef.current.map((d) => (d.id === id ? { ...d, ...patch } : d)));
    schedule(`item:${id}`, () => saveItem(id));
  }

  const insertItem = (d: Draft) =>
    enqueue(`item:${d.id}`, () =>
      writeOrThrow({
        table: 'quote_items',
        action: 'insert',
        values: {
          id: d.id,
          tenant_id: tenantId,
          quote_id: quoteId,
          position: d.position,
          label: d.label.trim() || 'Nouvelle ligne',
          unit: d.unit.trim() || 'u',
          qty: num(d.qty),
          unit_price: num(d.unit_price),
          breakdown: d.breakdown,
          kind: d.kind,
          pct: d.pct === null ? null : Math.min(1000, num(d.pct)),
        },
        scope: scopeKey,
        label: `Ligne « ${d.label.trim() || 'Nouvelle ligne'} » : ajout`,
      }),
    );

  const focusLabel = (id: string) => requestAnimationFrame(() => document.getElementById(`label-${id}`)?.focus());

  function addItem() {
    addDraft({ label: 'Nouvelle ligne', unit: 'u', qty: '1', unit_price: '0', kind: 'article', pct: null });
  }

  function addDraft(init: Pick<Draft, 'label' | 'unit' | 'qty' | 'unit_price' | 'kind' | 'pct'>) {
    const draft: Draft = { id: crypto.randomUUID(), position: nextPosition(itemsRef.current), breakdown: null, ...init };
    setList([...itemsRef.current, draft]);
    insertItem(draft);
    focusLabel(draft.id);
  }

  /** Main d'œuvre : ligne à montant fixe (jours × tarif), en % des articles, ou depuis un tarif enregistré. */
  const addLabor = (mode: 'fixed' | 'percent', rate?: { trade: string; unit: string; rate: number }) =>
    mode === 'percent'
      ? addDraft({ label: "Main d'œuvre", unit: '%', qty: '1', unit_price: '0', kind: 'labor', pct: '30' })
      : addDraft({ label: rate?.trade ?? "Main d'œuvre", unit: rate?.unit ?? 'jour', qty: '1', unit_price: String(rate?.rate ?? 0), kind: 'labor', pct: null });

  /** Bascule montant fixe ↔ pourcentage : on garde la désignation, les autres champs reprennent des valeurs sûres. */
  function setLaborMode(id: string, mode: 'fixed' | 'percent') {
    const d = itemsRef.current.find((x) => x.id === id);
    if (!d || d.kind !== 'labor') return;
    if (mode === 'percent' && d.pct === null) editItem(id, { pct: '30', unit: '%', qty: '1', unit_price: '0', breakdown: null });
    if (mode === 'fixed' && d.pct !== null) editItem(id, { pct: null, unit: 'jour', qty: '1', unit_price: '0' });
    flushAll();
  }

  const [removing, setRemoving] = React.useState<Draft | null>(null);
  function askRemove(id: string) {
    const d = itemsRef.current.find((x) => x.id === id);
    if (d && !isBlankLine(d)) setRemoving(d);
    else removeItem(id);
  }

  function removeItem(id: string) {
    cancel(`item:${id}`);
    setList(itemsRef.current.filter((d) => d.id !== id));
    enqueue(`item:${id}`, () => writeOrThrow({ table: 'quote_items', action: 'delete', match: { column: 'id', value: id }, scope: scopeKey, label: 'Ligne : suppression' }));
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
        enqueue(`item:${d.id}`, () => writeOrThrow({ table: 'quote_items', action: 'update', values: { position: d.position }, match: { column: 'id', value: d.id }, scope: scopeKey, label: 'Ligne : changement d’ordre' }));
      }
    }
  }

  /** Monter/descendre parmi les lignes du même type (articles entre eux, main d'œuvre entre elle). */
  function moveItem(id: string, dir: -1 | 1) {
    const moved = moveWithinKind(itemsRef.current, id, dir);
    if (moved) commitOrder([...moved].sort((a, b) => a.position - b.position));
  }

  function duplicateItem(id: string) {
    const r = duplicateLine(itemsRef.current, id, crypto.randomUUID());
    if (!r) return;
    commitOrder(r.list, r.copy);
    focusLabel(r.copy.id);
  }

  /* ── Bibliothèque d'articles (articles seulement : la main d'œuvre n'y entre pas) ── */
  const articles = items.filter((d) => d.kind === 'article');
  const laborItems = items.filter((d) => d.kind === 'labor');
  const { catalog, inLibrary, onLabelChange, saveToLibrary, saveAllToLibrary, notInLibraryCount } = useLibrary({ tenantId, articles, translation, editItem });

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
        items.map(toLineInput),
        Math.min(100, num(head.tva_rate)),
        Math.min(100, num(head.discount_pct)),
      ),
    [items, head.tva_rate, head.discount_pct],
  );

  /** Montant de chaque ligne et sous-totaux (le pourcentage de main d'œuvre porte sur le total des articles) */
  const { sections, amountById } = React.useMemo(() => {
    const r = computeLineAmounts(items.map(toLineInput));
    return { sections: { articles: r.articles, labor: r.labor }, amountById: new Map(items.map((d, i) => [d.id, r.amounts[i]!])) };
  }, [items]);

  /** Partage WhatsApp : texte seulement, aucun lien privé n'est créé. */
  function shareWhatsApp() {
    const text = `${tenantName}\nDevis ${initialQuote.number} — ${head.title.trim()}\nTotal TTC : ${formatMoney(totals.total, currency)}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  }

  return (
    <div className="pb-16 lg:pb-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href="/devis" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden /> Devis
        </Link>
        <SaveIndicator state={saveState} queued={queued} />
      </div>

      <ActionsBar
        quoteId={quoteId}
        canWrite={canWrite}
        translationStatus={trStatus}
        duplicating={duplicateQuote.isPending}
        onTranslate={() => {
          setTranslateLoaded(true);
          setTranslating(true);
        }}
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
        {locked ? <BillingLink quoteId={quoteId} /> : null}
        {locked ? <ProjectLink quoteId={quoteId} title={head.title} canWrite={canWrite} projectId={projectId} onStarted={setProjectId} /> : null}
      </div>

      <HeaderCard head={head} clients={clients} canWrite={canWrite} editable={editable} locked={locked} hasProject={projectId !== null} onField={setField} onBlur={flushAll} />

      <LinesCard
        items={articles}
        currency={currency}
        canWrite={canWrite}
        editable={editable}
        catalogListId={CATALOG_LIST_ID}
        inLibrary={inLibrary}
        notInLibraryCount={notInLibraryCount}
        onLabelChange={onLabelChange}
        onEdit={editItem}
        onBlur={flushAll}
        onAdd={addItem}
        onRemove={askRemove}
        onMove={moveItem}
        onDuplicate={duplicateItem}
        onSaveToLibrary={saveToLibrary}
        onSaveAllToLibrary={saveAllToLibrary}
        onOpenDetail={setDetailId}
      />

      <LaborCard
        items={laborItems}
        articlesTotal={sections.articles}
        amounts={amountById}
        currency={currency}
        editable={editable}
        canWrite={canWrite}
        rates={laborRates}
        onEdit={editItem}
        onBlur={flushAll}
        onAdd={addLabor}
        onMode={setLaborMode}
        onRemove={askRemove}
        onMove={moveItem}
        onDuplicate={duplicateItem}
      />

      <TotalsCard totals={totals} sections={laborItems.length > 0 ? sections : null} currency={currency} discountPct={num(head.discount_pct)} tvaRate={num(head.tva_rate)} />

      <MobileTotalBar total={totals.total} currency={currency} />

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

      <RemoveLineDialog line={removing} currency={currency} hasProject={projectId !== null} onClose={() => setRemoving(null)} onConfirm={removeItem} />

      <SaveTemplateDialog open={savingTemplate} defaultName={head.title.trim()} pending={saveTemplate.isPending} onClose={() => setSavingTemplate(false)} onSubmit={saveAsTemplate} />

      {translateLoaded ? <TranslatePanel open={translating} onClose={() => setTranslating(false)} quoteId={quoteId} source={translationSource} hash={sourceHash} beforeRun={waitSaved} /> : null}
    </div>
  );
}
