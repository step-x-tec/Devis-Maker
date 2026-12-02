#!/usr/bin/env node
/**
 * Garde-fous de sécurité automatiques (aucune dépendance). Échoue (code 1) si :
 *  - un secret apparaît dans un fichier (clé Groq, clé Supabase `secret`/`service_role`, clé privée…) ;
 *  - `service_role` apparaît dans le code des applications/paquets (hors garde-fous eux-mêmes) ;
 *  - une variable NEXT_PUBLIC_* hors liste blanche est utilisée (tout NEXT_PUBLIC_ part dans le navigateur) ;
 *  - `GROQ_API_KEY` est lu ailleurs que dans `apps/web/src/lib/server-env.ts` ;
 *  - un composant client importe un module serveur ; du HTML brut/`eval` est utilisé ;
 *  - un fichier .env (hors .env.example) est suivi par Git.
 *
 * Usage :  node scripts/check-security.mjs            → contrôle du code source
 *          node scripts/check-security.mjs --bundle   → contrôle en plus du code envoyé au navigateur (après `npm run build`)
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const BUNDLE = process.argv.includes('--bundle');
const problems = [];
const fail = (file, msg) => problems.push(`${file} : ${msg}`);

const SKIP_DIRS = new Set(['node_modules', '.next', '.git', 'dist', 'coverage', 'test-results', 'playwright-report', '.turbo', '.vercel', '.netlify']);
const TEXT_EXT = /\.(ts|tsx|js|mjs|cjs|json|md|sql|toml|yml|yaml|css|html|sh|env|example|txt)$/i;

function listFiles() {
  try {
    const out = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const files = out.split('\0').filter(Boolean).filter((f) => existsSync(join(ROOT, f)));
    if (files.length > 0) return { files, git: true };
  } catch {
    /* pas de dépôt Git : parcours du dossier */
  }
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      if (SKIP_DIRS.has(name)) continue;
      const p = join(dir, name);
      const st = statSync(p);
      if (st.isDirectory()) walk(p);
      else files.push(relative(ROOT, p).split(sep).join('/'));
    }
  };
  walk(ROOT);
  return { files, git: false };
}

// ── Détection de secrets ────────────────────────────────────────────
const SECRET_PATTERNS = [
  [/gsk_[A-Za-z0-9]{20,}/, 'clé API Groq'],
  [/sb_secret_[A-Za-z0-9_-]{10,}/, 'clé Supabase « secret »'],
  [/-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/, 'clé privée'],
  [/\bghp_[A-Za-z0-9]{30,}/, 'jeton GitHub'],
  [/\bsk-[A-Za-z0-9_-]{32,}/, "clé d'API (sk-…)"],
  [/AKIA[0-9A-Z]{16}/, 'clé AWS'],
];
const JWT = /eyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}/g;

function jwtRole(payload) {
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')).role;
  } catch {
    return null;
  }
}

const { files, git } = listFiles();

for (const f of files) {
  const base = f.split('/').pop();
  if (/^\.env(\..+)?$/.test(base) && base !== '.env.example') {
    if (git) fail(f, 'fichier .env suivi par Git : à retirer (git rm --cached) et à régénérer côté fournisseur');
    continue;
  }
  if (!TEXT_EXT.test(f) && !/^\.env\.example$/.test(base)) continue;
  if (f.endsWith('package-lock.json')) continue;
  const text = readFileSync(join(ROOT, f), 'utf8');

  for (const [re, label] of SECRET_PATTERNS) {
    const m = text.match(re);
    if (m && !f.startsWith('packages/core/src/security.test') && !f.startsWith('scripts/check-security')) fail(f, `${label} détecté(e) (${m[0].slice(0, 8)}…) — à révoquer immédiatement puis retirer du dépôt`);
  }
  for (const m of text.matchAll(JWT)) {
    const role = jwtRole(m[1]);
    if (role === 'service_role') fail(f, 'JWT Supabase de rôle service_role détecté — à révoquer immédiatement');
  }
}

// ── Règles sur le code source ───────────────────────────────────────
const isSource = (f) => /^(apps|packages)\/[^/]+\/src\/.*\.(ts|tsx)$/.test(f);
const isTest = (f) => /\.test\.tsx?$/.test(f) || f.includes('/e2e/');
const isGuardCode = (f) => f.startsWith('packages/core/src/security/');
const ALLOWED_PUBLIC = new Set(['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'NEXT_PUBLIC_GOOGLE_ENABLED', 'NEXT_PUBLIC_SUPPORT_WHATSAPP']);
const SERVER_ONLY_MODULES = /from\s+['"](?:@\/lib\/server-env|@\/lib\/supabase\/server|@\/lib\/session|server-only|next\/headers)['"]/;

for (const f of files.filter(isSource)) {
  const text = readFileSync(join(ROOT, f), 'utf8');
  const test = isTest(f);

  if (!isGuardCode(f) && !test && /service_role|SERVICE_ROLE/.test(text)) fail(f, "mention de service_role dans le code d'une application : cette clé n'a rien à y faire");

  if (!test && !isGuardCode(f)) {
    for (const m of text.matchAll(/NEXT_PUBLIC_[A-Z0-9_]+/g)) {
      if (!ALLOWED_PUBLIC.has(m[0]) && m[0] !== 'NEXT_PUBLIC_') fail(f, `${m[0]} n'est pas dans la liste blanche des variables publiques (scripts/check-security.mjs)`);
    }
    if (/process\.env\.GROQ/.test(text) && f !== 'apps/web/src/lib/server-env.ts') fail(f, 'GROQ_* ne se lit que dans apps/web/src/lib/server-env.ts');
    if (/dangerouslySetInnerHTML|\.innerHTML\s*=|\beval\(|new Function\(|document\.write\(/.test(text)) fail(f, 'HTML brut / évaluation dynamique interdits (risque XSS)');
    if (/process\.env\.GROQ/.test(text) && !/import\s+['"]server-only['"]/.test(text)) fail(f, "lecture de GROQ_* sans `import 'server-only'`");
    if (/^\s*['"]use client['"]/.test(text) && SERVER_ONLY_MODULES.test(text)) fail(f, 'un composant client importe un module réservé au serveur');
    if (/^\s*['"]use client['"]/.test(text) && /process\.env\.(?!NEXT_PUBLIC_|NODE_ENV)/.test(text)) fail(f, 'un composant client lit une variable non publique');
  }
}

// `service_role` dans la configuration des applications (hors SQL/doc/scripts)
for (const f of files.filter((x) => /^apps\/[^/]+\/(next\.config\.ts|.*\.env.*|package\.json)$/.test(x))) {
  if (/service_role|SERVICE_ROLE/i.test(readFileSync(join(ROOT, f), 'utf8'))) fail(f, 'service_role dans la configuration d\'une application');
}

// ── Code réellement envoyé au navigateur ────────────────────────────
if (BUNDLE) {
  // Le garde-fou embarqué (packages/core/src/security) contient légitimement le mot `service_role` pour le DÉTECTER :
  // on cherche donc des valeurs de secrets et des noms de variables serveur, pas ce mot seul.
  const FORBIDDEN = [/GROQ_API_KEY/, /api\.groq\.com/, /gsk_[A-Za-z0-9]{10,}/, /sb_secret_[A-Za-z0-9_-]{10,}/, /SUPABASE_SERVICE_ROLE/, /SUPABASE_DB_PASSWORD/];
  let scanned = 0;
  for (const app of ['web', 'admin']) {
    const dir = join(ROOT, 'apps', app, '.next', 'static');
    if (!existsSync(dir)) {
      fail(`apps/${app}/.next/static`, "introuvable : lancez d'abord `npm run build`");
      continue;
    }
    const walk = (d) => {
      for (const name of readdirSync(d)) {
        const p = join(d, name);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(js|css|html|json|map)$/.test(name)) {
          scanned++;
          const text = readFileSync(p, 'utf8');
          for (const re of FORBIDDEN) if (re.test(text)) fail(relative(ROOT, p), `contient « ${re.source} » : ne doit jamais atteindre le navigateur`);
          for (const m of text.matchAll(JWT)) if (jwtRole(m[1]) === 'service_role') fail(relative(ROOT, p), 'JWT service_role dans le code envoyé au navigateur');
        }
      }
    };
    walk(dir);
  }
  console.log(`Code navigateur : ${scanned} fichiers analysés.`);
}

if (problems.length > 0) {
  console.error(`\n✘ ${problems.length} problème(s) de sécurité :\n` + problems.map((p) => `  - ${p}`).join('\n') + '\n');
  process.exit(1);
}
console.log(`✔ Contrôles de sécurité passés (${files.length} fichiers${git ? ', liste Git' : ''}${BUNDLE ? ', code navigateur inclus' : ''}).`);
