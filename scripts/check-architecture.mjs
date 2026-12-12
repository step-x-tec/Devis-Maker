#!/usr/bin/env node
/**
 * Règles d'architecture vérifiées automatiquement (aucune dépendance). Échoue si :
 *  - `packages/core` importe autre chose que `zod` ou ses propres fichiers (la logique métier reste pure : ni React, ni Supabase, ni Next) ;
 *  - `packages/db` importe quoi que ce soit ; `packages/ui` importe autre chose que react / lucide-react ;
 *  - une application importe l'autre (`apps/web` ↔ `apps/admin`) ou des fichiers hors de son dossier par chemin relatif ;
 *  - un fichier de code dépasse 450 lignes (hors données et tests) : à découper ;
 *  - un fichier SERVEUR de `src/app` (page, layout, route… sans 'use client') importe une valeur (constante, fonction) depuis un module « use client » : Next la remplace par une référence opaque
 *    (erreur de production « .split is not a function »). Seuls les composants (PascalCase) et les types passent ;
 *  - `console.log` oublié dans le code (console.error/warn autorisés pour les journaux serveur).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const problems = [];
const MAX_LINES = 450;
const DATA_FILES = new Set(['packages/core/src/translation/glossary-data.ts', 'packages/db/src/database.ts', 'packages/db/src/database.generated.ts']);

const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    if (['node_modules', '.next', 'dist', 'test-results', 'playwright-report'].includes(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(ts|tsx)$/.test(name) && !name.endsWith('.d.ts')) files.push(relative(ROOT, p).split(sep).join('/'));
  }
};
for (const base of ['apps', 'packages']) for (const pkg of readdirSync(join(ROOT, base))) {
  const src = join(ROOT, base, pkg, 'src');
  try { walk(src); } catch { /* pas de src */ }
}

const isClientFile = (f) => /^\s*(?:\/\/[^\n]*\n|\/\*[\s\S]*?\*\/\s*)*['"]use client['"]/.test(readFileSync(join(ROOT, f), 'utf8').slice(0, 1500));
const clientFiles = new Set(files.filter(isClientFile));
const fileExists = new Set(files);
const resolveImport = (from, spec) => {
  const [area, name] = from.split('/');
  const base = spec.startsWith('@/') ? `${area}/${name}/src/${spec.slice(2)}` : relative(ROOT, resolve(ROOT, dirname(from), spec)).split(sep).join('/');
  return [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`].find((c) => fileExists.has(c)) ?? null;
};

const IMPORT = /(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]|import\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;
const pkgName = (spec) => (spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]);

for (const f of files) {
  const text = readFileSync(join(ROOT, f), 'utf8');
  const [area, name] = f.split('/');
  const isTest = /\.test\.tsx?$/.test(f) || f.includes('/e2e/');
  const lines = text.split('\n').length;

  if (!isTest && !DATA_FILES.has(f) && lines > MAX_LINES) problems.push(`${f} : ${lines} lignes (> ${MAX_LINES}) — à découper en modules`);
  if (!isTest && /\bconsole\.log\(/.test(text)) problems.push(`${f} : console.log oublié`);

  for (const m of text.matchAll(IMPORT)) {
    const spec = m[1] ?? m[2] ?? m[3];
    if (!spec) continue;
    const isRelative = spec.startsWith('.');
    const target = isRelative ? relative(ROOT, resolve(ROOT, dirname(f), spec)).split(sep).join('/') : null;

    if (isRelative && target && !target.startsWith(`${area}/${name}/`)) problems.push(`${f} : import relatif hors de son paquet/application (${spec})`);
    if (area === 'apps' && !isTest && !isRelative) {
      const other = name === 'web' ? 'admin' : 'web';
      if (spec.startsWith(`@devispro/${other}`)) problems.push(`${f} : une application ne doit pas importer l'autre (${spec})`);
    }
    if (area === 'apps' && !isTest && f.includes('/src/app/') && !clientFiles.has(f) && (isRelative || spec.startsWith('@/'))) {
      const target = resolveImport(f, spec);
      if (target && clientFiles.has(target)) {
        const clause = text.slice(m.index, m.index + m[0].length).match(/\{([^}]*)\}/)?.[1] ?? '';
        const values = clause.split(',').map((n) => n.trim()).filter((n) => n && !n.startsWith('type '));
        const bad = values.map((n) => n.split(/\s+as\s+/)[0]).filter((n) => !/^[A-Z][a-z]/.test(n));
        if (bad.length && !/^import\s+type\b/.test(m[0]))
          problems.push(`${f} : importe ${bad.join(', ')} depuis ${target} (module « use client ») — une valeur lue côté serveur doit vivre dans un module sans « use client »`);
      }
    }
    if (isTest) continue;
    if (area === 'packages' && name === 'core' && !isRelative && !['zod', 'vitest'].includes(pkgName(spec)) && !spec.startsWith('node:'))
      problems.push(`${f} : packages/core doit rester pur (import « ${spec} » interdit — seul zod est permis)`);
    if (area === 'packages' && name === 'db' && !isRelative) problems.push(`${f} : packages/db ne doit rien importer (« ${spec} »)`);
    if (area === 'packages' && name === 'ui' && !isRelative && !['react', 'react-dom', 'lucide-react'].includes(pkgName(spec)))
      problems.push(`${f} : packages/ui ne peut importer que react et lucide-react (« ${spec} »)`);
  }
}

if (problems.length) {
  console.error(`\n✘ ${problems.length} écart(s) d'architecture :\n` + problems.map((p) => `  - ${p}`).join('\n') + '\n');
  process.exit(1);
}
console.log(`✔ Architecture respectée (${files.length} fichiers de code analysés).`);
