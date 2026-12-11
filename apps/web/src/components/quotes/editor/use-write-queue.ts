'use client';

import * as React from 'react';
import { friendlyError } from '@devispro/core';
import { useToast } from '@devispro/ui';

const DEBOUNCE_MS = 600;

/**
 * File d'écriture de l'éditeur : enregistrement automatique sans jamais perdre ni désordonner une modification.
 *
 *  - `enqueue(clé, op)` : une chaîne de promesses PAR CLÉ => jamais d'UPDATE avant la fin de l'INSERT de la même ligne ;
 *  - `schedule(clé, run)` : debounce (un minuteur par clé), exécuté d'office en quittant la page (`pagehide`/démontage) ;
 *  - `waitSaved()` : vide les minuteurs puis attend toutes les écritures (avant dupliquer, traduire…).
 */
export function useWriteQueue(onIdle: () => void) {
  const toast = useToast();
  const [pendingOps, setPendingOps] = React.useState(0);
  const [failed, setFailed] = React.useState(false);
  const chains = React.useRef(new Map<string, Promise<void>>());
  const timers = React.useRef(new Map<string, { t: ReturnType<typeof setTimeout>; run: () => void }>());

  const enqueue = React.useCallback(
    (key: string, op: () => Promise<void>) => {
      setPendingOps((n) => n + 1);
      const prev = chains.current.get(key) ?? Promise.resolve();
      const next = prev
        .then(op)
        .then(() => setFailed(false))
        .catch((e: unknown) => {
          setFailed(true);
          toast.error(friendlyError(e));
        })
        .finally(() => setPendingOps((n) => n - 1));
      chains.current.set(key, next);
    },
    [toast],
  );

  // Quand tout est enregistré, on prévient l'appelant (rafraîchissement des caches : totaux confirmés par le serveur)
  const wasBusy = React.useRef(false);
  const idleRef = React.useRef(onIdle);
  idleRef.current = onIdle;
  React.useEffect(() => {
    if (pendingOps > 0) {
      wasBusy.current = true;
    } else if (wasBusy.current) {
      wasBusy.current = false;
      idleRef.current();
    }
  }, [pendingOps]);

  const schedule = React.useCallback((key: string, run: () => void, delay = DEBOUNCE_MS) => {
    const existing = timers.current.get(key);
    if (existing) clearTimeout(existing.t);
    const t = setTimeout(() => {
      timers.current.delete(key);
      run();
    }, delay);
    timers.current.set(key, { t, run });
  }, []);

  /** Annule un enregistrement différé (ex. ligne supprimée entre-temps). */
  const cancel = React.useCallback((key: string) => {
    const t = timers.current.get(key);
    if (t) {
      clearTimeout(t.t);
      timers.current.delete(key);
    }
  }, []);

  const flushAll = React.useCallback(() => {
    for (const [key, { t, run }] of timers.current) {
      clearTimeout(t);
      timers.current.delete(key);
      run();
    }
  }, []);

  React.useEffect(() => {
    const onHide = () => flushAll();
    window.addEventListener('pagehide', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      flushAll();
    };
  }, [flushAll]);

  /** Attend les écritures déjà rangées sous une clé (ex. créer un lot avant d'y ranger une ligne). Ne rejette jamais. */
  const after = React.useCallback((key: string) => chains.current.get(key) ?? Promise.resolve(), []);

  const waitSaved = React.useCallback(async () => {
    flushAll();
    await Promise.all([...chains.current.values()]);
  }, [flushAll]);

  const saveState: 'saving' | 'saved' | 'error' = failed ? 'error' : pendingOps > 0 || timers.current.size > 0 ? 'saving' : 'saved';

  return { enqueue, schedule, cancel, flushAll, waitSaved, after, saveState };
}
