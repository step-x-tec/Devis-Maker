'use client';

import * as React from 'react';
import { classifyWrite, friendlyError } from '@devispro/core';
import { idbDel, idbGet, idbList, idbSet } from './idb';
import { supabaseBrowser } from './supabase/client';

/**
 * Boîte d'envoi : toute écriture simple (insertion, modification, suppression) passe par `dbWrite`.
 *  - En ligne et boîte vide : envoi direct, comme avant (l'appelant reçoit l'erreur réelle du serveur).
 *  - Hors ligne, réseau défaillant, ou envois déjà en attente (l'ordre doit être respecté) : l'écriture est rangée
 *    sur l'appareil (IndexedDB) puis rejouée dans l'ordre au retour du réseau. L'appelant reçoit `queued: true`.
 * Règles : insertions avec identifiant généré côté client (rejouer une insertion déjà passée est sans effet),
 * modifications et suppressions naturellement rejouables, dernière écriture gagnante. Un refus franc du serveur
 * (droits, devis verrouillé…) n'est jamais rejoué : l'écriture passe en « refusée » et l'utilisateur décide.
 */
export interface OutboxOp {
  key: string;
  table: string;
  action: 'insert' | 'update' | 'delete';
  values?: Record<string, unknown>;
  match?: { column: string; value: string };
  /** Regroupe les écritures d'un même objet (ex. l'identifiant du devis) */
  scope?: string;
  label: string;
  createdAt: number;
  status: 'pending' | 'failed';
  error?: string;
}

export type WriteInput = Pick<OutboxOp, 'table' | 'action' | 'values' | 'match' | 'scope'> & { label: string };

const PREFIX = 'op:';
let counter = 0;
const newKey = () => `${PREFIX}${String(Date.now()).padStart(15, '0')}-${String(counter++).padStart(6, '0')}-${Math.random().toString(36).slice(2, 6)}`;

/* ───────────── État observable ───────────── */
export interface OutboxState {
  pending: number;
  failed: number;
  flushing: boolean;
  ops: readonly OutboxOp[];
}
let state: OutboxState = { pending: 0, failed: 0, flushing: false, ops: [] };
const listeners = new Set<() => void>();
const emit = (next: Partial<OutboxState>) => {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
};
const SERVER_STATE: OutboxState = { pending: 0, failed: 0, flushing: false, ops: [] };
export const getOutboxState = () => state;
export const subscribeOutbox = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};
export function useOutbox(): OutboxState {
  return React.useSyncExternalStore(subscribeOutbox, getOutboxState, () => SERVER_STATE);
}
/** Écritures en attente d'envoi pour un objet donné (ex. un devis). */
export const pendingForScope = (scope: string) => state.ops.some((o) => o.status === 'pending' && o.scope === scope);

async function refresh() {
  const ops = await idbList<OutboxOp>(PREFIX);
  emit({ ops, pending: ops.filter((o) => o.status === 'pending').length, failed: ops.filter((o) => o.status === 'failed').length });
}

let loaded: Promise<void> | null = null;
export const loadOutbox = () => (loaded ??= refresh());

/* ───────────── Exécution d'une écriture ───────────── */
type DbResult = { data: unknown[] | null; error: { message: string; code?: string } | null };
interface DynamicQuery extends PromiseLike<DbResult> {
  eq(column: string, value: string): DynamicQuery;
  select(columns: string): DynamicQuery;
}
interface DynamicTable {
  insert(values: unknown): DynamicQuery;
  update(values: unknown): DynamicQuery;
  delete(): DynamicQuery;
}
type Outcome = { kind: 'ok' } | { kind: 'network' } | { kind: 'refused'; message: string };

async function execute(op: WriteInput, mode: 'direct' | 'replay'): Promise<Outcome> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return { kind: 'network' };
  // Le client typé ne connaît pas un nom de table dynamique : l'accès est volontairement localisé ici
  const table = (supabaseBrowser() as unknown as { from: (t: string) => DynamicTable }).from(op.table);
  let req: DynamicQuery;
  if (op.action === 'insert') req = table.insert(op.values);
  else if (op.action === 'update') req = table.update(op.values).eq(op.match!.column, op.match!.value).select(op.match!.column);
  else req = table.delete().eq(op.match!.column, op.match!.value).select(op.match!.column);
  let res: DbResult;
  try {
    res = await req;
  } catch {
    return { kind: 'network' };
  }
  const outcome = classifyWrite(op.action, mode, { error: res.error, rows: res.data?.length ?? 0 });
  if (outcome === 'network') return { kind: 'network' };
  if (outcome === 'refused') return { kind: 'refused', message: res.error ? friendlyError(res.error) : 'Modification refusée ou élément introuvable.' };
  return { kind: 'ok' };
}

/* ───────────── API publique ───────────── */
export async function dbWrite(input: WriteInput): Promise<{ error: { message: string } | null; queued: boolean }> {
  await loadOutbox();
  if (state.pending === 0) {
    const r = await execute(input, 'direct');
    if (r.kind === 'ok') return { error: null, queued: false };
    if (r.kind === 'refused') return { error: { message: r.message }, queued: false };
  }
  const op: OutboxOp = { ...input, key: newKey(), createdAt: Date.now(), status: 'pending' };
  await idbSet(op.key, op);
  await refresh();
  void flushOutbox();
  return { error: null, queued: true };
}

type FlushHooks = { onDone?: (applied: number) => void };
let flushing = false;

/** Rejoue les écritures en attente, dans l'ordre. S'arrête au premier échec réseau ; un refus franc est mis de côté. */
export async function flushOutbox(hooks: FlushHooks = {}): Promise<void> {
  if (flushing || typeof navigator === 'undefined' || !navigator.onLine) return;
  flushing = true;
  emit({ flushing: true });
  let applied = 0;
  try {
    await loadOutbox();
    const run = async () => {
      const ops = (await idbList<OutboxOp>(PREFIX)).filter((o) => o.status === 'pending');
      for (const op of ops) {
        const r = await execute(op, 'replay');
        if (r.kind === 'network') break;
        if (r.kind === 'ok') {
          await idbDel(op.key);
          applied++;
        } else {
          await idbSet(op.key, { ...op, status: 'failed', error: r.message } satisfies OutboxOp);
        }
        await refresh();
      }
    };
    const locks = (navigator as Navigator & { locks?: { request: (n: string, f: () => Promise<void>) => Promise<void> } }).locks;
    if (locks) await locks.request('dp-outbox', run);
    else await run();
  } finally {
    flushing = false;
    await refresh();
    emit({ flushing: false });
    hooks.onDone?.(applied);
  }
}

/** Abandonne une écriture refusée (ou en attente). L'écran retrouvera la version du serveur au prochain rafraîchissement. */
export async function discardOp(key: string) {
  await idbDel(key);
  await refresh();
}

/** Remet une écriture refusée en file pour un nouvel essai. */
export async function retryOp(key: string) {
  const op = await idbGet<OutboxOp>(key);
  if (op) await idbSet(key, { ...op, status: 'pending', error: undefined } satisfies OutboxOp);
  await refresh();
  void flushOutbox();
}

/** Aide à la déconnexion : le service worker efface tout, y compris ce qui n'est pas encore parti. */
export function confirmSignOut(e: { preventDefault: () => void }) {
  const n = state.pending;
  if (n > 0 && !window.confirm(`${n} modification${n > 1 ? 's ne sont' : ' n’est'} pas encore envoyée${n > 1 ? 's' : ''}. Se déconnecter maintenant les supprimera. Continuer ?`)) e.preventDefault();
}

/** Comme `dbWrite`, mais lève l'erreur du serveur (forme attendue par les mutations et la file de l'éditeur). */
export async function writeOrThrow(input: WriteInput): Promise<void> {
  const r = await dbWrite(input);
  if (r.error) throw new Error(r.error.message);
}
