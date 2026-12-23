// Construit l'application contre le faux Supabase, puis lance les e2e simulés. Usage : node e2e/mock/run.mjs
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('../..', import.meta.url));
const env = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: 'http://localhost:54399',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'sb_publishable_mockmockmockmockmockmockmock',
  NEXT_PUBLIC_SITE_URL: 'http://localhost:3000',
};
const run = (cmd, args) => spawnSync(cmd, args, { cwd, env, stdio: 'inherit', shell: process.platform === 'win32' });
let r = run('npx', ['next', 'build']);
if (r.status !== 0) process.exit(r.status ?? 1);
r = run('npx', ['playwright', 'test', '-c', 'playwright.mock.config.ts', ...process.argv.slice(2)]);
process.exit(r.status ?? 1);
