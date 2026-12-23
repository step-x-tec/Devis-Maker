/**
 * Faux Supabase pour les tests e2e « simulés » (aucune base réelle) : `server.cjs` l'expose en HTTP sur localhost,
 * et le serveur Next comme le navigateur lui parlent comme à un vrai projet (même état des deux côtés).
 *  - Mémoire simple : tables = tableaux d'objets ; filtres PostgREST courants (eq, neq, in, is, not.*, gt…) ; écritures POST/PATCH/DELETE.
 *  - Ne prouve RIEN sur la base : droits, RLS, triggers et contraintes sont couverts par `supabase/tests/*.sql`.
 *    Seule contrainte rejouée ici : la clé primaire de `project_images` (une seule photo par chantier).
 */
const HOST = 'localhost';
const PORT = 54399;
const IDS = {
  user: '11111111-1111-4111-8111-111111111111',
  tenant: '22222222-2222-4222-8222-222222222222',
  quote: '33333333-3333-4333-8333-333333333333',
  project: '44444444-4444-4444-8444-444444444444',
  item1: '55555555-5555-4555-8555-555555555551',
  item2: '55555555-5555-4555-8555-555555555552',
  draft: '66666666-6666-4666-8666-666666666666',
  draftItem: '77777777-7777-4777-8777-777777777777',
};
const NOW = '2026-12-20T08:00:00.000Z';
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
  'access-control-allow-headers': 'authorization,apikey,content-type,prefer,range,range-unit,accept,accept-profile,content-profile,x-client-info,x-supabase-api-version',
  'access-control-expose-headers': 'content-range',
};

function b64url(obj) {
  return Buffer.from(JSON.stringify(obj)).toString('base64url');
}

function session() {
  const exp = 4102444800; // 2100-01-01 : le jeton ne expire jamais pendant le test
  const user = { id: IDS.user, aud: 'authenticated', role: 'authenticated', email: 'chef.chantier@exemple.test', email_confirmed_at: NOW, app_metadata: { provider: 'email' }, user_metadata: {}, created_at: NOW };
  // HS256 « factice » : le client ne peut pas le vérifier localement et interroge /auth/v1/user (qui répond ici).
  const token = [b64url({ alg: 'HS256', typ: 'JWT' }), b64url({ sub: IDS.user, email: user.email, role: 'authenticated', aud: 'authenticated', exp, iat: 1767225600, session_id: 'sess-1', aal: 'aal1' }), 'c2lnbmF0dXJl'].join('.');
  return { access_token: token, refresh_token: 'refresh-1', expires_in: 3600, expires_at: exp, token_type: 'bearer', user };
}

function seed(role) {
  const tenant = { id: IDS.tenant, name: 'Bâti Lomé', country: 'TG', currency: 'XOF', plan_code: 'enterprise', plan_expires_at: null, suspended_at: null, quote_seq: 1, invoice_seq: 0, created_by: IDS.user, created_at: NOW, updated_at: NOW };
  const quote = { id: IDS.quote, tenant_id: IDS.tenant, client_id: null, number: 'DEV-2026-0001', title: 'Villa R+1', status: 'accepted', currency: 'XOF', tva_rate: 18, discount_pct: 0, issued_on: '2026-12-01', valid_until: null, notes: null, numbering: 'none', subtotal: 3000000, discount_amount: 0, tax_amount: 540000, total: 3540000, created_by: IDS.user, created_at: NOW, updated_at: NOW };
  const item = (id, position, label, qty, price) => ({ id, tenant_id: IDS.tenant, quote_id: IDS.quote, position, label, unit: 'u', qty, unit_price: price, breakdown: null, kind: 'article', pct: null, client_supplied: false, metre: null, section_id: null, created_at: NOW });
  // Devis BROUILLON (modifiable) : une ligne, pour les parcours de l'éditeur
  const draft = { ...quote, id: IDS.draft, number: 'DEV-2026-0002', title: 'Clôture et portail', status: 'draft', subtotal: 10000, tax_amount: 1800, total: 11800 };
  const draftItem = { ...item(IDS.draftItem, 1, 'Mur en agglos', 1, 10000), quote_id: IDS.draft };
  return {
    tenants: [tenant],
    memberships: [{ tenant_id: IDS.tenant, user_id: IDS.user, role: role || 'owner', created_at: NOW }],
    profiles: [{ user_id: IDS.user, display_name: 'Chef de chantier', phone: null, locale: 'fr', created_at: NOW, updated_at: NOW }],
    quotes: [quote, draft],
    quote_items: [item(IDS.item1, 1, 'Fondations', 1, 2000000), item(IDS.item2, 2, 'Élévation des murs', 1, 1000000), draftItem],
    projects: [{ id: IDS.project, tenant_id: IDS.tenant, quote_id: IDS.quote, name: 'Villa R+1 — Lomé', status: 'active', started_on: '2026-12-05', due_on: null, notes: null, quick_pcts: null, created_by: IDS.user, created_at: NOW, updated_at: NOW }],
    item_progress: [IDS.item1, IDS.item2].map((i) => ({ item_id: i, tenant_id: IDS.tenant, quote_id: IDS.quote, project_id: IDS.project, pct: 0, note: null, done_on: null, qty_purchased: 0, qty_used: 0, phase_id: null, updated_at: NOW })),
  };
}

function matches(row, key, expr) {
  let negate = false;
  let e = expr;
  if (e.startsWith('not.')) { negate = true; e = e.slice(4); }
  const dot = e.indexOf('.');
  const op = e.slice(0, dot);
  const val = e.slice(dot + 1);
  const cell = row[key];
  let ok;
  if (op === 'eq') ok = String(cell) === val;
  else if (op === 'neq') ok = String(cell) !== val;
  else if (op === 'is') ok = val === 'null' ? cell == null : String(cell) === val;
  else if (op === 'in') ok = val.replace(/^\(|\)$/g, '').split(',').map((s) => s.replace(/^"|"$/g, '')).includes(String(cell));
  else if (op === 'gt') ok = cell > val;
  else if (op === 'gte') ok = cell >= val;
  else if (op === 'lt') ok = cell < val;
  else if (op === 'lte') ok = cell <= val;
  else ok = true; // opérateur non géré : on ne filtre pas
  return negate ? !ok : ok;
}

const RESERVED = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns']);

function createMock(options) {
  const db = seed(options && options.role);
  const uuid = () => '00000000-0000-4000-8000-' + String(Math.floor(Math.random() * 1e12)).padStart(12, '0');
  const json = (status, body, extra) => ({ status, headers: { 'content-type': 'application/json', ...CORS, ...(extra || {}) }, body: body === undefined ? '' : JSON.stringify(body) });

  function filtered(table, params) {
    let rows = db[table] || [];
    for (const [k, v] of params) if (!RESERVED.has(k)) rows = rows.filter((r) => matches(r, k, v));
    return rows;
  }

  function handle({ method, url, headers, body }) {
    const u = new URL(url);
    const h = Object.fromEntries(Object.entries(headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
    if (method === 'OPTIONS') return { status: 204, headers: CORS, body: '' };
    const path = u.pathname;
    // ── Auth ──
    if (path === '/auth/v1/user') return json(200, session().user);
    if (path === '/auth/v1/token') return json(200, session());
    if (path === '/auth/v1/logout') return { status: 204, headers: CORS, body: '' };
    if (path.startsWith('/auth/v1/.well-known')) return json(200, { keys: [] });
    if (path.startsWith('/auth/v1/')) return json(200, {});
    // ── RPC (non simulées : réponse vide) ──
    if (path.startsWith('/rest/v1/rpc/')) return json(200, []);
    if (!path.startsWith('/rest/v1/')) return json(404, { message: 'not found' });
    // ── Tables ──
    const table = path.slice('/rest/v1/'.length);
    const params = [...u.searchParams.entries()];
    const wantsRows = (h.prefer || '').includes('return=representation') || u.searchParams.has('select');
    if (method === 'GET' || method === 'HEAD') {
      let rows = filtered(table, params).slice();
      const order = u.searchParams.get('order');
      if (order) {
        const keys = order.split(',').map((o) => { const [c, d] = o.split('.'); return [c, d === 'desc' ? -1 : 1]; });
        rows.sort((a, b) => { for (const [c, d] of keys) { if (a[c] < b[c]) return -d; if (a[c] > b[c]) return d; } return 0; });
      }
      const total = rows.length;
      const offset = Number(u.searchParams.get('offset') || 0);
      const limit = u.searchParams.get('limit');
      rows = rows.slice(offset, limit ? offset + Number(limit) : undefined);
      const range = { 'content-range': `${total ? offset : '*'}${total ? '-' + (offset + rows.length - 1) : ''}/${total}` };
      if ((h.accept || '').includes('vnd.pgrst.object+json')) {
        if (rows.length !== 1) return json(406, { code: 'PGRST116', message: 'The result contains ' + rows.length + ' rows', details: null, hint: null });
        return json(200, rows[0], range);
      }
      return json(200, rows, range);
    }
    const payload = body ? JSON.parse(body) : null;
    if (method === 'POST') {
      const list = Array.isArray(payload) ? payload : [payload];
      const out = [];
      db[table] = db[table] || [];
      for (const raw of list) {
        const row = { ...raw };
        if (table !== 'project_images' && !row.id) row.id = uuid();
        row.created_at = row.created_at || new Date().toISOString();
        row.updated_at = row.updated_at || row.created_at;
        if (table === 'project_images' && db[table].some((r) => r.project_id === row.project_id)) {
          return json(409, { code: '23505', message: 'duplicate key value violates unique constraint "project_images_pkey"', details: null, hint: null });
        }
        db[table].push(row);
        out.push(row);
      }
      return wantsRows ? json(201, Array.isArray(payload) ? out : out) : { status: 201, headers: CORS, body: '' };
    }
    if (method === 'PATCH') {
      const rows = filtered(table, params);
      for (const r of rows) Object.assign(r, payload, { updated_at: new Date().toISOString() });
      return wantsRows ? json(200, rows) : { status: 204, headers: CORS, body: '' };
    }
    if (method === 'DELETE') {
      const rows = filtered(table, params);
      db[table] = (db[table] || []).filter((r) => !rows.includes(r));
      return wantsRows ? json(200, rows) : { status: 204, headers: CORS, body: '' };
    }
    return json(405, { message: 'method not allowed' });
  }

  return { handle, db };
}

module.exports = { createMock, session, HOST, PORT, IDS, CORS };
