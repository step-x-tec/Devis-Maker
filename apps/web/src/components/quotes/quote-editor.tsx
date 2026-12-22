'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { PageHeader, useToast } from '@devispro/ui';
import {
  QUOTE_STATUS_LABEL,
  formatDate,
  formatMoney,
  friendlyError,
  quoteMessage,
  whatsappNumber,
  whatsappUrl,
  type Breakdown,
  type Metre,
  type QuoteStatus,
  type TranslationSource,
} from '@devispro/core';
import { useTenant } from '../tenant-context';
import { keys, useClients, useDuplicateQuote, useLaborRates, useQuoteTranslation, type ClientRow, type QuoteItemRow, type QuoteRow, type QuoteSectionRow } from '@/lib/queries';
import { useSaveQuoteAsTemplate } from '@/lib/template-queries';
import { useOutbox, writeOrThrow } from '@/lib/outbox';
import dynamic from 'next/dynamic';
import { translationStatus, useSourceHash } from './translation-status';

import { EditorRibbon } from './editor/editor-ribbon';
import { NextStep } from './editor/next-step';
import { HeaderCard } from './editor/header-card';
import { LinesCard } from './editor/lines-card';
import { LaborCard } from './editor/labor-card';
import { SectionsCard } from './editor/sections-card';
import { RemoveSectionDialog } from './editor/remove-section-dialog';
import { useSections } from './editor/use-sections';
import { SaveTemplateDialog } from './editor/save-template-dialog';
import { RemoveLineDialog } from './editor/remove-line-dialog';
import { SaveIndicator } from './editor/save-indicator';
import { MobileTotalBar, TotalsCard } from './editor/totals-card';
import { num, numberingOf, toDraft, toSectionDraft, type Draft, type Head, type SectionDraft } from './editor/types';
import { useWriteQueue } from './editor/use-write-queue';
import { useQuoteSnapshot } from './editor/use-quote-snapshot';
import { useLibrary } from './editor/use-library';
import { useQuoteAmounts } from './editor/use-quote-amounts';
import { useQuoteLines } from './editor/use-quote-lines';
import { downloadQuoteCsv, toExportLines } from './editor/export-csv';

// Panneau de traduction : chargé à la première ouverture seulement (poids de la page d'édition)
// Chargés à la demande : le détail de prix n'est ouvert que sur une ligne, et le panneau de traduction presque jamais
const PriceDetail = dynamic(() => import('./editor/price-detail').then((m) => m.PriceDetail), { ssr: false });
const ImportDialog = dynamic(() => import('./editor/import-dialog').then((m) => m.ImportDialog), { ssr: false });
const MetreDialog = dynamic(() => import('./editor/metre-dialog').then((m) => m.MetreDialog), { ssr: false });
const TranslatePanel = dynamic(() => import('./translate-panel').then((m) => m.TranslatePanel), { ssr: false });


/**
 * Éditeur de devis. Ce composant orchestre l'état et les écritures ; l'affichage est dans `./editor/*`,
 * l'enregistrement automatique dans `useWriteQueue`, et les opérations sur les lignes (ordre, copie) dans
 * `@devispro/core` (fonctions pures testées). Les droits sont appliqués par la base (RLS) : l'interface ne fait que les refléter.
 */
export function QuoteEditor({
  initialQuote,
  initialItems,
  initialSections,
  initialClients,
  initialProjectId,
}: {
  initialQuote: QuoteRow;
  initialItems: QuoteItemRow[];
  initialSections: QuoteSectionRow[];
  initialClients: ClientRow[];
  /** Chantier déjà démarré à partir de ce devis (s'il existe). */
  initialProjectId: string | null;
}) {
  const { tenantId, tenantName, country, canWrite } = useTenant();
  const router = useRouter();
  const [projectId, setProjectId] = React.useState(initialProjectId);
  const toast = useToast();
  const qc = useQueryClient();
  const { data: clients = [] } = useClients(tenantId, initialClients);
  const duplicateQuote = useDuplicateQuote(tenantId);
  const { data: laborRates = [] } = useLaborRates(tenantId);
  const saveTemplate = useSaveQuoteAsTemplate(tenantId);
  const [detailId, setDetailId] = React.useState<string | null>(null);
  const [metreId, setMetreId] = React.useState<string | null>(null);
  const [importing, setImporting] = React.useState(false);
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
    numbering: numberingOf(initialQuote.numbering),
  });
  const [statusRequest, setStatusRequest] = React.useState<QuoteStatus | null>(null);
  const [items, setItems] = React.useState<Draft[]>(() => initialItems.map(toDraft));
  // Copies « à jour à l'instant T » lues par les enregistrements différés (évite les valeurs périmées)
  const itemsRef = React.useRef(items);
  itemsRef.current = items;
  const headRef = React.useRef(head);
  headRef.current = head;
  const outbox = useOutbox();
  const queued = outbox.ops.some((o) => o.status === 'pending' && o.scope === scopeKey);
  const locked = head.status === 'accepted';
  const editable = canWrite && !locked;

  // Quand tout est enregistré : on rafraîchit la liste des devis (totaux confirmés par le serveur)
  const { enqueue, schedule, cancel, flushAll, waitSaved, after, saveState } = useWriteQueue(
    React.useCallback(() => void qc.invalidateQueries({ queryKey: keys.quotes(tenantId) }), [qc, tenantId]),
  );

  /* ── Lots ── */
  const setList = (list: Draft[]) => {
    setItems(list);
    itemsRef.current = list;
  };
  const sec = useSections({
    tenantId,
    quoteId,
    scopeKey,
    initial: React.useMemo(() => initialSections.map(toSectionDraft), [initialSections]),
    queue: { enqueue, schedule, cancel },
    getItems: () => itemsRef.current,
    setItems: setList,
  });
  useQuoteSnapshot(quoteId, head, items, sec.sections, (snap) => {
    setHead({ ...snap.head, numbering: numberingOf(snap.head.numbering) });
    headRef.current = snap.head;
    setItems(snap.items.map((d) => ({ ...d, section_id: d.section_id ?? null })));
    itemsRef.current = snap.items;
    if (snap.sections) sec.setSections(snap.sections);
  });
  const [removingSection, setRemovingSection] = React.useState<SectionDraft | null>(null);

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
          numbering: h.numbering,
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

  /* ── Lignes (hook dédié) ── */
  const ln = useQuoteLines({ tenantId, quoteId, scopeKey, itemsRef, setList, sections: sec.sections, queue: { enqueue, schedule, cancel, flushAll, after } });
  const { editItem, addItem, importLines, addLabor, setLaborMode, askRemove, removeItem, moveItem, setItemSection, duplicateItem, removing, setRemoving } = ln;

  /* ── Bibliothèque d'articles (articles seulement : la main d'œuvre n'y entre pas) ── */
  const articles = items.filter((d) => d.kind === 'article');
  const laborItems = items.filter((d) => d.kind === 'labor');
  const { catalog, inLibrary, onLabelChange, saveToLibrary, saveAllToLibrary, notInLibraryCount } = useLibrary({ tenantId, articles, translation, editItem });
  const catalogSuggestions = React.useMemo(() => (editable ? catalog.map((c) => ({ value: c.label, hint: `${formatMoney(Number(c.unit_price), currency)} / ${c.unit}` })) : null), [editable, catalog, currency]);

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

  /** Métré appliqué : la quantité (et l'unité si elle était vide ou « u ») est écrite dans la ligne ; retirer le métré ne touche pas à la quantité. */
  function applyMetre(id: string, metre: Metre | null, qty: number | null, unit: string | null) {
    editItem(id, { metre, ...(qty !== null ? { qty: String(qty) } : {}), ...(unit ? { unit } : {}) });
    flushAll();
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

  /* ── Totaux instantanés (même formule que le trigger SQL), montants de ligne, lots numérotés et sous-totaux ── */
  const { totals, sections, amountById, groups } = useQuoteAmounts(items, sec.sections, head);

  /** Partage WhatsApp : message complet vers le numéro du client s'il est connu ; texte seulement, aucun lien privé n'est créé. */
  function shareWhatsApp() {
    const client = clients.find((c) => c.id === head.client_id) ?? null;
    const text = quoteMessage({
      company: tenantName,
      client: client?.name ?? null,
      number: initialQuote.number,
      title: head.title,
      total: totals.total,
      currency,
      validUntil: head.valid_until ? formatDate(head.valid_until) : null,
    });
    window.open(whatsappUrl(whatsappNumber(client?.phone, country), text), '_blank', 'noopener');
  }

  return (
    <div className="pb-16 lg:pb-6">
      <PageHeader
        lead={
          <Link href="/devis" aria-label="Retour aux devis" title="Retour aux devis" className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-black/5 hover:text-ink dark:hover:bg-white/10">
            <ArrowLeft className="size-5" aria-hidden />
          </Link>
        }
        title={head.title.trim() || 'Devis sans titre'}
        description={`${initialQuote.number} · ${QUOTE_STATUS_LABEL[head.status]}${locked ? ' · lignes verrouillées' : ''}`}
        actions={<SaveIndicator state={saveState} queued={queued} />}
      >
        <EditorRibbon
          quoteId={quoteId}
          title={head.title}
          status={head.status}
          itemCount={items.length}
          canWrite={canWrite}
          translationStatus={trStatus}
          duplicating={duplicateQuote.isPending}
          projectId={projectId}
          onStarted={setProjectId}
          onShare={shareWhatsApp}
          onTranslate={() => {
            setTranslateLoaded(true);
            setTranslating(true);
          }}
          onDuplicate={duplicateThisQuote}
          onSaveTemplate={() => setSavingTemplate(true)}
          onImport={() => setImporting(true)}
          onExport={() => downloadQuoteCsv(toExportLines(items, sec.sections, amountById), initialQuote.number)}
          onSent={() => setField('status', 'sent', true)}
          onAccepted={() => setStatusRequest('accepted')}
        />
      </PageHeader>

      <NextStep status={head.status} itemCount={items.length} />

      <HeaderCard head={head} clients={clients} canWrite={canWrite} editable={editable} locked={locked} hasProject={projectId !== null} onField={setField} onBlur={flushAll} statusRequest={statusRequest} onStatusRequestDone={() => setStatusRequest(null)} />

      <SectionsCard
        sections={sec.sections}
        groups={groups}
        numbering={head.numbering}
        currency={currency}
        editable={editable}
        canWrite={canWrite}
        onAdd={() => sec.add()}
        onRename={sec.rename}
        onBlur={flushAll}
        onMove={sec.move}
        onRemove={(id) => setRemovingSection(sec.sections.find((x) => x.id === id) ?? null)}
        onNumbering={(v) => setField('numbering', v, true)}
      />

      <LinesCard
        items={articles}
        sections={sec.sections}
        currency={currency}
        canWrite={canWrite}
        editable={editable}
        catalogSuggestions={catalogSuggestions}
        inLibrary={inLibrary}
        notInLibraryCount={notInLibraryCount}
        onLabelChange={onLabelChange}
        onEdit={editItem}
        onBlur={flushAll}
        onAdd={addItem}
        onSection={setItemSection}
        onRemove={askRemove}
        onMove={moveItem}
        onDuplicate={duplicateItem}
        onSaveToLibrary={saveToLibrary}
        onSaveAllToLibrary={saveAllToLibrary}
        onOpenDetail={setDetailId}
        onOpenMetre={setMetreId}
      />

      <LaborCard
        items={laborItems}
        sections={sec.sections}
        onSection={setItemSection}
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

      {metreId && items.some((d) => d.id === metreId) ? (
        <MetreDialog key={metreId} line={items.find((d) => d.id === metreId)!} editable={editable} onApply={(m, qty, unit) => applyMetre(metreId, m, qty, unit)} onClose={() => setMetreId(null)} />
      ) : null}

      {importing ? <ImportDialog currency={currency} onImport={importLines} onClose={() => setImporting(false)} /> : null}

      <RemoveSectionDialog section={removingSection} lineCount={removingSection ? items.filter((d) => d.section_id === removingSection.id).length : 0} onClose={() => setRemovingSection(null)} onConfirm={sec.remove} />

      <RemoveLineDialog line={removing} currency={currency} hasProject={projectId !== null} onClose={() => setRemoving(null)} onConfirm={removeItem} />

      <SaveTemplateDialog open={savingTemplate} defaultName={head.title.trim()} pending={saveTemplate.isPending} onClose={() => setSavingTemplate(false)} onSubmit={saveAsTemplate} />

      {translateLoaded ? <TranslatePanel open={translating} onClose={() => setTranslating(false)} quoteId={quoteId} source={translationSource} hash={sourceHash} beforeRun={waitSaved} /> : null}
    </div>
  );
}
