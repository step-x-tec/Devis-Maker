import * as React from 'react';
import { useToast } from '@devispro/ui';
import { catalogItemSchema, friendlyError, memoryKey, normalize } from '@devispro/core';
import { useCatalog, useCreateCatalogItem, type useQuoteTranslation } from '@/lib/queries';
import { num, type Draft } from './types';

/**
 * Bibliothèque d'articles de l'entreprise côté éditeur : saisie assistée (choisir un article remplit l'unité et le prix),
 * et enregistrement des lignes du devis en bibliothèque. Ne concerne que les ARTICLES (la main d'œuvre a ses tarifs).
 */
export function useLibrary({
  tenantId,
  articles,
  translation,
  editItem,
}: {
  tenantId: string;
  articles: Draft[];
  translation: ReturnType<typeof useQuoteTranslation>['data'];
  editItem: (id: string, patch: Partial<Draft>) => void;
}) {
  const toast = useToast();
  const { data: catalog = [] } = useCatalog(tenantId);
  const createCatalogItem = useCreateCatalogItem(tenantId);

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

  const notInLibrary = articles.filter((d) => d.label.trim() && !inLibrary(d));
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

  return { catalog, inLibrary, onLabelChange, saveToLibrary, saveAllToLibrary, notInLibraryCount: notInLibrary.length };
}
