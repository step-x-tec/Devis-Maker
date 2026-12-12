/* DevisPro — service worker (hors connexion).
 *
 * - Fichiers de l'application (/_next/static, icônes) : cache d'abord (noms à empreinte, jamais périmés).
 * - Pages : réseau d'abord ; si le réseau échoue ou dépasse 4 s, on sert la dernière copie vue sur cet appareil.
 *   Sans copie : page « hors connexion ».
 * - Jamais mis en cache : /api, /auth (connexion, déconnexion), toute requête qui n'est pas un GET.
 * - Déconnexion : tout est effacé (copies de pages et données locales) pour qu'un téléphone prêté ne garde rien.
 */
const V = 'dp-v2';
const STATIC = V + '-static';
const PAGES = V + '-pages';
const OFFLINE = '/offline.html';
const SLOW_MS = 4000;
const MAX_STATIC = 400;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(PAGES).then((c) => c.add(OFFLINE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (!k.startsWith(V + '-')) await caches.delete(k);
      await self.clients.claim();
    })(),
  );
});

async function wipe() {
  for (const k of await caches.keys()) await caches.delete(k);
  await new Promise((resolve) => {
    const r = indexedDB.deleteDatabase('dp-offline');
    r.onsuccess = r.onerror = r.onblocked = () => resolve();
  });
  // L'écran « hors connexion » doit rester disponible pour la prochaine session
  const c = await caches.open(PAGES);
  await c.add(OFFLINE).catch(() => {});
}

const pageKey = (url) => new Request(url.origin + url.pathname);

function cacheable(res) {
  if (!res || !res.ok || res.type !== 'basic' || res.redirected) return false;
  const ct = res.headers.get('content-type') || '';
  return ct.includes('text/html');
}

async function trim(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_STATIC; i++) await cache.delete(keys[i]);
}

async function cacheFirst(req) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok && res.type === 'basic') {
    await cache.put(req, res.clone());
    trim(cache);
  }
  return res;
}

async function page(event, req) {
  const url = new URL(req.url);
  const cache = await caches.open(PAGES);
  const key = pageKey(url);

  const network = fetch(req).then(async (res) => {
    if (cacheable(res)) await cache.put(key, res.clone());
    return res;
  });
  // Une réponse tardive doit quand même mettre la copie à jour
  event.waitUntil(network.catch(() => {}));

  const timeout = new Promise((resolve) => setTimeout(() => resolve(null), SLOW_MS));
  try {
    const first = await Promise.race([network, timeout]);
    if (first) return first;
    const stale = await cache.match(key);
    return stale || (await network);
  } catch {
    return (await cache.match(key)) || (await cache.match(OFFLINE)) || Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.method === 'POST' && url.pathname === '/auth/signout') {
    event.waitUntil(wipe());
    return;
  }
  if (req.method !== 'GET') return;
  // /prix/<jeton> : page publique d'un fournisseur, le jeton est un secret : jamais de copie sur l'appareil
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/') || url.pathname.startsWith('/prix/') || url.pathname === '/sw.js') return;

  if (url.pathname.startsWith('/_next/static/') || /\.(?:png|svg|ico|webp|woff2?)$/.test(url.pathname)) {
    event.respondWith(cacheFirst(req));
    return;
  }

  // Navigation, ou préparation hors connexion demandée par l'application (en-tête dédié)
  if (req.mode === 'navigate' || req.headers.get('x-dp-prefetch') === '1') {
    event.respondWith(page(event, req));
  }
});
