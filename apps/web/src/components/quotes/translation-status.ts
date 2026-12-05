import * as React from 'react';
import { sourceHash, type TranslationSource } from '@devispro/core';
import type { LoadedTranslation } from '@/lib/queries';

/** Empreinte du texte actuel du devis (recalculée à chaque modification de titre, conditions ou désignations). */
export function useSourceHash(source: TranslationSource): string | null {
  const [hash, setHash] = React.useState<string | null>(null);
  const key = JSON.stringify([source.title, source.notes, source.items.map((i) => [i.label, i.unit])]);
  React.useEffect(() => {
    let alive = true;
    const [title, notes, items] = JSON.parse(key) as [string, string | null, Array<[string, string]>];
    void sourceHash({ title, notes, items: items.map(([label, unit]) => ({ id: '', label, unit })) }).then((h) => {
      if (alive) setHash(h);
    });
    return () => {
      alive = false;
    };
  }, [key]);
  return hash;
}

export type TranslationStatus = 'loading' | 'none' | 'current' | 'stale';

export function translationStatus(t: LoadedTranslation | null | undefined, hash: string | null, loading: boolean): TranslationStatus {
  if (loading) return 'loading';
  if (!t) return 'none';
  if (!hash) return 'loading';
  return t.row.source_hash === hash ? 'current' : 'stale';
}
