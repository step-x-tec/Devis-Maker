'use client';

import * as React from 'react';
import { MAX_SECTIONS_PER_QUOTE, MAX_SECTION_TITLE, nextSectionPosition, orderSections } from '@devispro/core';
import { useToast } from '@devispro/ui';
import { writeOrThrow } from '@/lib/outbox';
import type { Draft, SectionDraft } from './types';

/** Toutes les écritures de lots partagent UNE file (clé ci-dessous) : un lot existe toujours avant qu'on y range une ligne. */
export const SECTIONS_KEY = 'sections';

interface Queue {
  enqueue: (key: string, op: () => Promise<void>) => void;
  schedule: (key: string, run: () => void, delay?: number) => void;
  cancel: (key: string) => void;
}

/**
 * Lots d'un devis : état local + écritures. Supprimer un lot ne supprime pas ses lignes (elles redeviennent « sans lot »,
 * comme le fait la base). Les droits et le verrouillage d'un devis accepté sont appliqués par la base.
 */
export function useSections({
  tenantId,
  quoteId,
  scopeKey,
  initial,
  queue,
  getItems,
  setItems,
}: {
  tenantId: string;
  quoteId: string;
  scopeKey: string;
  initial: SectionDraft[];
  queue: Queue;
  getItems: () => Draft[];
  setItems: (list: Draft[]) => void;
}) {
  const toast = useToast();
  const [sections, setSectionsState] = React.useState<SectionDraft[]>(() => orderSections(initial));
  const ref = React.useRef(sections);
  ref.current = sections;
  const { enqueue, schedule, cancel } = queue;

  const setSections = React.useCallback((list: SectionDraft[]) => {
    ref.current = list;
    setSectionsState(list);
  }, []);

  const saveTitle = React.useCallback(
    (id: string) => {
      const s = ref.current.find((x) => x.id === id);
      const title = s?.title.trim();
      if (!s || !title) return; // titre vide : on n'enregistre pas (le champ reste surligné)
      enqueue(SECTIONS_KEY, () =>
        writeOrThrow({ table: 'quote_sections', action: 'update', values: { title: title.slice(0, MAX_SECTION_TITLE) }, match: { column: 'id', value: id }, scope: scopeKey, label: `Lot « ${title} » : renommage` }),
      );
    },
    [enqueue, scopeKey],
  );

  /** Crée un lot ; renvoie son identifiant (pour y ranger une ligne), ou null si la limite est atteinte. */
  const add = React.useCallback(
    (title?: string): string | null => {
      if (ref.current.length >= MAX_SECTIONS_PER_QUOTE) {
        toast.error(`Un devis compte au plus ${MAX_SECTIONS_PER_QUOTE} lots.`);
        return null;
      }
      const s: SectionDraft = { id: crypto.randomUUID(), title: title?.trim() || `Lot ${ref.current.length + 1}`, position: nextSectionPosition(ref.current) };
      setSections([...ref.current, s]);
      enqueue(SECTIONS_KEY, () =>
        writeOrThrow({
          table: 'quote_sections',
          action: 'insert',
          values: { id: s.id, tenant_id: tenantId, quote_id: quoteId, title: s.title, position: s.position },
          scope: scopeKey,
          label: `Lot « ${s.title} » : ajout`,
        }),
      );
      requestAnimationFrame(() => {
        const el = document.getElementById(`section-${s.id}`) as HTMLInputElement | null;
        el?.focus();
        el?.select();
      });
      return s.id;
    },
    [enqueue, quoteId, scopeKey, setSections, tenantId, toast],
  );

  const rename = React.useCallback(
    (id: string, title: string) => {
      setSections(ref.current.map((s) => (s.id === id ? { ...s, title } : s)));
      schedule(`section:${id}`, () => saveTitle(id));
    },
    [saveTitle, schedule, setSections],
  );

  /** Monte/descend un lot : on échange les positions des deux voisins. */
  const move = React.useCallback(
    (id: string, dir: -1 | 1) => {
      const list = orderSections(ref.current);
      const i = list.findIndex((s) => s.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= list.length) return;
      const a = list[i]!;
      const b = list[j]!;
      // Positions déjà distinctes : un simple échange. Égales (anciennes données) : on renumérote tout 1..n.
      const renum = a.position === b.position;
      const next = list.map((s) => (s.id === a.id ? { ...s, position: b.position } : s.id === b.id ? { ...s, position: a.position } : s));
      const final = renum ? swap(list, i, j).map((s, k) => ({ ...s, position: k + 1 })) : next;
      const before = new Map(ref.current.map((s) => [s.id, s.position]));
      setSections(final);
      for (const s of final) {
        if (before.get(s.id) !== s.position) {
          enqueue(SECTIONS_KEY, () =>
            writeOrThrow({ table: 'quote_sections', action: 'update', values: { position: s.position }, match: { column: 'id', value: s.id }, scope: scopeKey, label: 'Lot : changement d’ordre' }),
          );
        }
      }
    },
    [enqueue, scopeKey, setSections],
  );

  const remove = React.useCallback(
    (id: string) => {
      cancel(`section:${id}`);
      setSections(ref.current.filter((s) => s.id !== id));
      setItems(getItems().map((d) => (d.section_id === id ? { ...d, section_id: null } : d)));
      enqueue(SECTIONS_KEY, () => writeOrThrow({ table: 'quote_sections', action: 'delete', match: { column: 'id', value: id }, scope: scopeKey, label: 'Lot : suppression' }));
    },
    [cancel, enqueue, getItems, scopeKey, setItems, setSections],
  );

  return { sections, setSections, add, rename, move, remove, flushTitle: saveTitle };
}

function swap<T>(list: T[], i: number, j: number): T[] {
  const out = [...list];
  [out[i], out[j]] = [out[j]!, out[i]!];
  return out;
}
