/**
 * Faux Supabase en HTTP (localhost:54399). Lancé par `playwright.mock.config.ts`.
 * Outils de test : GET /__health, POST /__reset (remet les données de départ), GET /__db/<table> (contenu d'une table), POST /__seed/<table> (ajoute des lignes).
 */
const http = require('node:http');
const { createMock, PORT, CORS } = require('./supabase-mock.cjs');

let mock = createMock({ role: process.env.MOCK_ROLE });
const server = http.createServer((req, res) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    const send = (status, headers, body) => {
      res.writeHead(status, headers);
      res.end(body);
    };
    if (url.pathname === '/__health') return send(200, { ...CORS }, 'ok');
    if (url.pathname === '/__reset') {
      mock = createMock({ role: process.env.MOCK_ROLE });
      return send(200, { ...CORS }, 'reset');
    }
    if (url.pathname.startsWith('/__seed/') && req.method === 'POST') {
      // Ajoute des lignes dans une table (données propres à un test : le jeu de départ reste minimal)
      const table = url.pathname.slice(8);
      mock.db[table] = (mock.db[table] || []).concat(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      return send(200, { ...CORS }, 'seeded');
    }
    if (url.pathname.startsWith('/__db/')) {
      return send(200, { 'content-type': 'application/json', ...CORS }, JSON.stringify(mock.db[url.pathname.slice(6)] || []));
    }
    const r = mock.handle({ method: req.method, url: url.href, headers: req.headers, body: chunks.length ? Buffer.concat(chunks).toString('utf8') : undefined });
    send(r.status, r.headers, r.body);
  });
});
server.listen(PORT, () => console.log(`faux Supabase sur http://localhost:${PORT}`));
