'use client';

import * as React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '@devispro/ui';

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000, // pas de re-téléchargement inutile quand on navigue
            gcTime: 10 * 60_000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
          // Les écritures partent toujours vers la boîte d'envoi (lib/outbox.ts) : hors ligne, elles sont rangées sur l'appareil
          // au lieu d'être suspendues en mémoire (et perdues si l'onglet se ferme).
          mutations: { networkMode: 'always' },
        },
      }),
  );
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>{children}</ToastProvider>
    </QueryClientProvider>
  );
}
