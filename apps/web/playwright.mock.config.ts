import { defineConfig, devices } from '@playwright/test';

/**
 * e2e « simulés » : l'application construite parle à un faux Supabase en mémoire (`e2e/mock/server.cjs`, http://localhost:54399).
 * À lancer avec `node e2e/mock/run.mjs` : il construit l'application avec les bonnes variables puis lance ces tests.
 * PW_CHROMIUM_PATH permet d'utiliser un Chromium déjà installé.
 */
const port = 3000;
export default defineConfig({
  testDir: './e2e/mock',
  testMatch: /.*\.spec\.ts/,
  timeout: 45_000,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${port}`,
    ...devices['Desktop Chrome'],
    bypassCSP: true, // voir fixtures.ts
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  webServer: [
    { command: 'node e2e/mock/server.cjs', url: 'http://localhost:54399/__health', reuseExistingServer: false, timeout: 15_000 },
    {
      command: 'npm run start',
      url: `http://localhost:${port}/login`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        NEXT_PUBLIC_SUPABASE_URL: 'http://localhost:54399',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'sb_publishable_mockmockmockmockmockmockmock',
        NEXT_PUBLIC_SITE_URL: `http://localhost:${port}`,
      },
    },
  ],
});
