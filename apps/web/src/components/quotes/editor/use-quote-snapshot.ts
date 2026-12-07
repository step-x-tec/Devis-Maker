'use client';

import * as React from 'react';
import { idbDel, idbGet, idbSet } from '@/lib/idb';
import { loadOutbox, pendingForScope, subscribeOutbox } from '@/lib/outbox';
import type { Draft, Head } from './types';

interface Snapshot {
  head: Head;
  items: Draft[];
}

/**
 * L'éditeur garde ses lignes en mémoire. Tant que des modifications du devis n'ont pas été envoyées au serveur,
 * on en garde aussi une copie sur l'appareil : si la page est rechargée hors connexion (ou avant l'envoi),
 * elle repart de CETTE version et non de la page enregistrée, plus ancienne.
 * La copie disparaît dès que tout est envoyé.
 */
export function useQuoteSnapshot(quoteId: string, head: Head, items: Draft[], apply: (s: Snapshot) => void) {
  const scope = `quote:${quoteId}`;
  const key = `snap:${quoteId}`;
  const latest = React.useRef<Snapshot>({ head, items });
  latest.current = { head, items };
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const applyRef = React.useRef(apply);
  applyRef.current = apply;

  const persist = React.useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (pendingForScope(scope)) void idbSet(key, latest.current);
      else void idbDel(key);
    }, 400);
  }, [scope, key]);

  // Au chargement : des modifications locales non envoyées existent-elles ? Alors on les reprend.
  React.useEffect(() => {
    let alive = true;
    void loadOutbox().then(async () => {
      if (!pendingForScope(scope)) return void idbDel(key);
      const snap = await idbGet<Snapshot>(key);
      if (alive && snap) applyRef.current(snap);
    });
    const unsub = subscribeOutbox(persist);
    return () => {
      alive = false;
      unsub();
      clearTimeout(timer.current);
    };
  }, [scope, key, persist]);

  // À chaque modification de l'écran
  React.useEffect(() => {
    if (pendingForScope(scope)) persist();
  }, [head, items, scope, persist]);
}
