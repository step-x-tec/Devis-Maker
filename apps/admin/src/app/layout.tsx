import type { Metadata } from 'next';
import { Providers } from '@/components/providers';
import './globals.css';
import { APP_ADMIN_NAME } from '@devispro/core';

/** Rendu à chaque requête : nécessaire pour que Next applique le nonce de la CSP (middleware) à ses scripts. */
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { default: APP_ADMIN_NAME, template: `%s · ${APP_ADMIN_NAME}` },
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body className="min-h-dvh antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
