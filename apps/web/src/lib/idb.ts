/** Mini stockage clé/valeur dans IndexedDB (aucune dépendance). Toutes les fonctions échouent en silence : le hors-ligne est un plus, jamais un blocage. */
const DB = 'dp-offline';
const STORE = 'kv';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  try {
    const db = await open();
    return await new Promise<T | undefined>((resolve) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => {
        db.close();
        resolve(req.result);
      };
      tx.onerror = tx.onabort = () => {
        db.close();
        resolve(undefined);
      };
    });
  } catch {
    return undefined;
  }
}

export const idbGet = <T>(key: string) => run<T>('readonly', (s) => s.get(key) as IDBRequest<T>);
export const idbSet = (key: string, value: unknown) => run('readwrite', (s) => s.put(value, key));
export const idbDel = (key: string) => run('readwrite', (s) => s.delete(key));

/** Toutes les valeurs dont la clé commence par `prefix`, dans l'ordre des clés. */
export async function idbList<T>(prefix: string): Promise<T[]> {
  try {
    const db = await open();
    return await new Promise<T[]>((resolve) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).getAll(IDBKeyRange.bound(prefix, prefix + '\uffff'));
      tx.oncomplete = () => {
        db.close();
        resolve((req.result as T[]) ?? []);
      };
      tx.onerror = tx.onabort = () => {
        db.close();
        resolve([]);
      };
    });
  } catch {
    return [];
  }
}
