'use client';

import * as React from 'react';
import { dehydrate, hydrate, onlineManager, useQueryClient, type DehydratedState } from '@tanstack/react-query';
import { supabaseBrowser } from '@/lib/supabase/client';
import { idbDel, idbGet, idbSet } from '@/lib/idb';
import { flushOutbox, getOutboxState, loadOutbox, subscribeOutbox } from '@/lib/outbox';

const KEY_STATE = 'queries';
const KEY_OWNER = 'owner';
const PREPARED_AT = 'dp_offline_prepared';
const PREPARE_EVERY_MS = 6 * 3_600_000;
const MAIN_PAGES = ['/dashboard', '/devis', '/chantiers', '/factures', '/rapports', '/clients', '/catalogue', '/modeles', '/reglages', '/licence'];

/** Demande une page au serveur avec l'en-tête que le service worker reconnaît : il en garde une copie pour le hors-ligne. */
const warm = (path: string) => fetch(path, { headers: { 'x-dp-prefetch': '1', accept: 'text/html' }, credentials: 'same-origin' }).catch(() => undefined);

/**
 * Hors connexion :
 *  1. enregistre le service worker (copies des pages et des fichiers de l'application) ;
 *  2. garde les données déjà chargées sur l'appareil (IndexedDB) et les restaure au démarrage ;
 *  3. prépare discrètement les écrans principaux et les devis récents pendant que le réseau est bon.
 * Les données sont effacées à la déconnexion, et si un autre utilisateur se connecte sur le même appareil.
 */
export function OfflineSupport({ userId, tenantId }: { userId: string; tenantId: string }) {
  const qc = useQueryClient();

  React.useEffect(() => {
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
    }
  }, []);

  // Tant que des modifications n'ont pas été envoyées, on ne relit pas le serveur (il écraserait l'écran avec une version plus ancienne) ;
  // dès que la boîte est vide, les lectures reprennent et tout est rafraîchi.
  React.useEffect(() => {
    const sync = () => onlineManager.setOnline(navigator.onLine && getOutboxState().pending === 0);
    const flush = () => void flushOutbox({ onDone: (n) => n > 0 && void qc.invalidateQueries() });
    onlineManager.setEventListener((setOnline) => {
      const update = () => setOnline(navigator.onLine && getOutboxState().pending === 0);
      window.addEventListener('online', update);
      window.addEventListener('offline', update);
      const unsub = subscribeOutbox(update);
      return () => {
        window.removeEventListener('online', update);
        window.removeEventListener('offline', update);
        unsub();
      };
    });
    void loadOutbox().then(() => {
      sync();
      flush();
    });
    window.addEventListener('online', flush);
    const retry = setInterval(() => getOutboxState().pending > 0 && flush(), 20_000); // réseau instable : on réessaie sans intervention
    return () => {
      window.removeEventListener('online', flush);
      clearInterval(retry);
    };
  }, [qc]);

  React.useEffect(() => {
    let stopped = false;
    let cleanup = () => {};
    let timer: ReturnType<typeof setTimeout> | undefined;

    const save = () => {
      if (stopped) return;
      const state = dehydrate(qc, { shouldDehydrateQuery: (q) => q.state.status === 'success' });
      void idbSet(KEY_STATE, state);
    };
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(save, 1500);
    };

    (async () => {
      const owner = await idbGet<string>(KEY_OWNER);
      await loadOutbox();
      if (owner !== userId) {
        await idbDel(KEY_STATE);
        await idbSet(KEY_OWNER, userId);
      } else {
        const state = await idbGet<DehydratedState>(KEY_STATE);
        if (state && !stopped) {
          if (navigator.onLine && getOutboxState().pending === 0) hydrate(qc, state); // en ligne et rien en attente : le serveur fait foi, on ne garde que ce qui manque
          else
            for (const q of state.queries) {
              // hors ligne, ou modifications pas encore envoyées : la copie locale (qui contient vos dernières modifications) l'emporte sur la page enregistrée
              if (q.state.data !== undefined) qc.setQueryData(q.queryKey, q.state.data, { updatedAt: q.state.dataUpdatedAt });
            }
        }
      }
      if (stopped) return;
      const unsub = qc.getQueryCache().subscribe(schedule);
      cleanup = () => unsub();
    })();

    const flush = () => document.visibilityState === 'hidden' && save();
    document.addEventListener('visibilitychange', flush);
    return () => {
      stopped = true;
      clearTimeout(timer);
      cleanup();
      document.removeEventListener('visibilitychange', flush);
    };
  }, [qc, userId]);

  React.useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string; downlink?: number; rtt?: number } }).connection;
    if (conn?.saveData) return; // mode économie de données : on n'utilise pas le réseau en douce
    // Réseau faible : la préparation (une vingtaine de pages) ralentirait ce que vous faites. On la repousse à une meilleure connexion.
    if (conn && ((conn.effectiveType && conn.effectiveType !== '4g') || (conn.downlink !== undefined && conn.downlink < 1.5) || (conn.rtt !== undefined && conn.rtt > 400))) return;
    let last = 0;
    try {
      last = Number(localStorage.getItem(PREPARED_AT) ?? 0);
    } catch {}
    if (Date.now() - last < PREPARE_EVERY_MS) return;

    const t = setTimeout(async () => {
      if (!navigator.onLine) return;
      try {
        localStorage.setItem(PREPARED_AT, String(Date.now()));
      } catch {}
      for (const p of MAIN_PAGES) {
        if (!navigator.onLine) return;
        await warm(p);
      }
      // Les devis récents : ouvrables et modifiables sans réseau
      const { data } = await supabaseBrowser().from('quotes').select('id').eq('tenant_id', tenantId).order('updated_at', { ascending: false }).limit(8);
      for (const q of data ?? []) {
        if (!navigator.onLine) return;
        await warm(`/devis/${q.id}`);
      }
    }, 8000); // après le chargement : jamais en concurrence avec ce que vous regardez
    return () => clearTimeout(t);
  }, [tenantId]);

  return null;
}
