import { defineConfig, devices } from '@playwright/test';

/**
 * Tests de fumée e2e : s'exécutent SANS base de données (parcours non connecté, en-têtes de sécurité, redirections).
 * Les parcours connectés (inscription → devis) demandent un projet Supabase de dev : voir docs/07_TESTS.md.
 * PW_CHROMIUM_PATH permet d'utiliser un Chromium déjà installé (CI sans téléchargement).
 */
const port = 3000;
export default defineConfig({
  testDir: './e2e',
  testIgnore: '**/mock/**', // les e2e simulés ont leur propre configuration (playwright.mock.config.ts)
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${port}`,
    ...devices['Pixel 7'],
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  webServer: {
    command: 'npm run start',
    url: `http://localhost:${port}/login`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'https://example.supabase.co',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? 'dummy-anon-key',
    },
  },
});
