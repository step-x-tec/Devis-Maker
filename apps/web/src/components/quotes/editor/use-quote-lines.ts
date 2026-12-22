'use client';

import * as React from 'react';
import { duplicateLine, moveWithinGroup, nextPosition, quoteItemSchema, renumber, type ImportedLine } from '@devispro/core';
import { writeOrThrow } from '@/lib/outbox';
import { SECTIONS_KEY } from './use-sections';
import { isBlankLine } from './remove-line-dialog';
import { num, type Draft, type SectionDraft } from './types';

const IMPORT_CHUNK = 50;
/** Clé de file des insertions groupées : les lots partent l'un après l'autre, et toute écriture de ligne les attend. */
const IMPORT_KEY = 'import';

interface Queue {
  enqueue: (key: string, op: () => Promise<void>) => void;
  schedule: (key: string, run: () => void, delay?: number) => void;
  cancel: (key: string) => void;
  flushAll: () => void;
  after: (key: string) => Promise<void>;
}

/**
 * Lignes du devis : modification, ajout (dans un lot), suppression, ordre, copie. Chaque écriture passe par la file de l'éditeur
 * (une chaîne par ligne) et attend les écritures de lots déjà rangées, pour qu'un lot existe avant qu'on y range une ligne.
 */
export function useQuoteLines({
  tenantId,
  quoteId,
  scopeKey,
  itemsRef,
  setList,
  sections,
  queue,
}: {
  tenantId: string;
  quoteId: string;
  scopeKey: string;
  itemsRef: React.MutableRefObject<Draft[]>;
  setList: (list: Draft[]) => void;
  sections: readonly SectionDraft[];
  queue: Queue;
}) {
  const { enqueue, schedule, cancel, flushAll, after } = queue;
  const [removing, setRemoving] = React.useState<Draft | null>(null);


  const saveItem = React.useCallback(
    (id: string) => {
      const d = itemsRef.current.find((x) => x.id === id);
      if (!d) return;
      const parsed = quoteItemSchema.safeParse({ label: d.label, unit: d.unit || 'u', qty: num(d.qty), unit_price: num(d.unit_price), kind: d.kind, pct: d.pct === null ? null : Math.min(1000, num(d.pct)) });
      if (!parsed.success) return; // ligne invalide : surlignée en rouge, pas enregistrée
      enqueue(`item:${id}`, async () => {
        await after(SECTIONS_KEY); // le lot visé existe côté serveur avant d'y ranger la ligne
        await after(IMPORT_KEY); // une ligne importée est insérée avant d'être modifiée
        await writeOrThrow({ table: 'quote_items', action: 'update', values: { ...parsed.data, breakdown: d.breakdown, metre: d.metre ?? null, section_id: d.section_id, client_supplied: d.kind === 'article' && d.client_supplied }, match: { column: 'id', value: id }, scope: scopeKey, label: `Ligne « ${parsed.data.label} » : modification` });
      });
    },
    [enqueue, after, scopeKey, itemsRef],
  );

  function editItem(id: string, patch: Partial<Draft>) {
    setList(itemsRef.current.map((d) => (d.id === id ? { ...d, ...patch } : d)));
    schedule(`item:${id}`, () => saveItem(id));
  }

  const insertItem = (d: Draft) =>
    enqueue(`item:${d.id}`, async () => {
      await after(SECTIONS_KEY);
      await writeOrThrow({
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
          metre: d.metre ?? null,
          kind: d.kind,
          pct: d.pct === null ? null : Math.min(1000, num(d.pct)),
          section_id: d.section_id,
          client_supplied: d.kind === 'article' && d.client_supplied,
        },
        scope: scopeKey,
        label: `Ligne « ${d.label.trim() || 'Nouvelle ligne'} » : ajout`,
      });
    });

  const focusLabel = (id: string) => requestAnimationFrame(() => document.getElementById(`label-${id}`)?.focus());

  /** Nouvelle ligne : dans le lot demandé, sinon dans le même lot que la dernière ligne du même type (on remplit un lot à la suite). */
  function addItem(sectionId?: string | null) {
    addDraft({ label: '', unit: 'u', qty: '1', unit_price: '0', kind: 'article', pct: null }, sectionId);
  }

  function addDraft(init: Pick<Draft, 'label' | 'unit' | 'qty' | 'unit_price' | 'kind' | 'pct'>, sectionId?: string | null) {
    const sameKind = itemsRef.current.filter((d) => d.kind === init.kind);
    const last = sameKind.reduce<Draft | null>((m, d) => (!m || d.position > m.position ? d : m), null);
    const section_id = sectionId !== undefined ? sectionId : last?.section_id ?? null;
    const draft: Draft = { id: crypto.randomUUID(), position: nextPosition(itemsRef.current), breakdown: null, metre: null, client_supplied: false, section_id: sections.some((x) => x.id === section_id) ? section_id : null, ...init };
    setList([...itemsRef.current, draft]);
    insertItem(draft);
    focusLabel(draft.id);
  }

  /**
   * Import d'un tableau : les lignes arrivent à la suite des articles, sans lot (on les range ensuite). Insertion GROUPÉE par 50 :
   * un lot passe ou échoue en entier, et 500 lignes ne lancent pas 500 requêtes.
   */
  function importLines(lines: readonly ImportedLine[]) {
    const first = nextPosition(itemsRef.current);
    const drafts: Draft[] = lines.map((l, i) => ({ id: crypto.randomUUID(), position: first + i, label: l.label, unit: l.unit, qty: String(l.qty), unit_price: String(l.unit_price), breakdown: null, metre: null, kind: 'article', pct: null, section_id: null, client_supplied: false }));
    setList([...itemsRef.current, ...drafts]);
    for (let i = 0; i < drafts.length; i += IMPORT_CHUNK) {
      const chunk = drafts.slice(i, i + IMPORT_CHUNK);
      enqueue(IMPORT_KEY, () =>
        writeOrThrow({
          table: 'quote_items',
          action: 'insert',
          values: chunk.map((d) => ({ id: d.id, tenant_id: tenantId, quote_id: quoteId, position: d.position, label: d.label, unit: d.unit, qty: num(d.qty), unit_price: num(d.unit_price), kind: 'article', pct: null, section_id: null, client_supplied: false })),
          scope: scopeKey,
          label: `Import de ${chunk.length} ligne${chunk.length > 1 ? 's' : ''}`,
        }),
      );
    }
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

  function askRemove(id: string) {
    const d = itemsRef.current.find((x) => x.id === id);
    if (d && !isBlankLine(d)) setRemoving(d);
    else removeItem(id);
  }

  function removeItem(id: string) {
    cancel(`item:${id}`);
    setList(itemsRef.current.filter((d) => d.id !== id));
    enqueue(`item:${id}`, async () => {
      await after(IMPORT_KEY);
      await writeOrThrow({ table: 'quote_items', action: 'delete', match: { column: 'id', value: id }, scope: scopeKey, label: 'Ligne : suppression' });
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
          await after(IMPORT_KEY);
          await writeOrThrow({ table: 'quote_items', action: 'update', values: { position: d.position }, match: { column: 'id', value: d.id }, scope: scopeKey, label: 'Ligne : changement d’ordre' });
        });
      }
    }
  }

  /** Monter/descendre parmi les lignes du même type et du même lot (celles que l'écran montre comme voisines). */
  function moveItem(id: string, dir: -1 | 1) {
    const moved = moveWithinGroup(itemsRef.current, id, dir);
    if (moved) commitOrder([...moved].sort((a, b) => a.position - b.position));
  }

  /** Range une ligne dans un lot (ou la sort de son lot). */
  function setItemSection(id: string, sectionId: string | null) {
    editItem(id, { section_id: sectionId });
    flushAll();
  }

  function duplicateItem(id: string) {
    const r = duplicateLine(itemsRef.current, id, crypto.randomUUID());
    if (!r) return;
    commitOrder(r.list, r.copy);
    focusLabel(r.copy.id);
  }

  return { editItem, addItem, importLines, addLabor, setLaborMode, askRemove, removeItem, moveItem, setItemSection, duplicateItem, removing, setRemoving };
}
