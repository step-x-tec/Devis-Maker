import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import { THEME_COOKIE, parseTheme, themeColorFor } from '@devispro/core';
import { Providers } from '@/components/providers';
import './globals.css';

/** Rendu à chaque requête : nécessaire pour que Next applique le nonce de la CSP (middleware) à ses scripts. */
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { default: 'DevisPro', template: '%s · DevisPro' },
  description: 'Créez des devis BTP professionnels, suivez vos clients et vos chantiers.',
  applicationName: 'DevisPro',
  robots: { index: false, follow: false }, // application privée
};

export async function generateViewport(): Promise<Viewport> {
  const forced = themeColorFor(parseTheme((await cookies()).get(THEME_COOKIE)?.value));
  return {
    themeColor: forced
      ? forced
      : [
          { media: '(prefers-color-scheme: light)', color: '#ea580c' },
          { media: '(prefers-color-scheme: dark)', color: '#0b1020' },
        ],
    width: 'device-width',
    initialScale: 1,
    viewportFit: 'cover', // encoches : les zones sûres sont gérées par l'interface (env(safe-area-inset-*))
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <html lang="fr" data-theme={theme === 'auto' ? undefined : theme} suppressHydrationWarning>
      <body className="min-h-dvh antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
