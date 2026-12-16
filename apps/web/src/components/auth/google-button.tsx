'use client';

import * as React from 'react';
import { Button, useToast } from '@devispro/ui';
import { friendlyError } from '@devispro/core';
import { supabaseBrowser } from '@/lib/supabase/client';
import { GOOGLE_ENABLED } from '@/lib/env';

/** Logo « G » de Google (marque officielle, 4 couleurs) : lucide n'a pas d'icônes de marques. */
function GoogleG() {
  return (
    <svg viewBox="0 0 24 24" className="size-4 shrink-0" aria-hidden>
      <path fill="#4285F4" d="M23.5 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.56-5.17 3.56-8.81Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.1A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.29 14.29A7.2 7.2 0 0 1 4.9 12c0-.8.14-1.57.39-2.29v-3.1H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4.01-3.1Z" />
      <path fill="#EA4335" d="M12 4.76c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4.01 3.1C6.23 6.87 8.88 4.76 12 4.76Z" />
    </svg>
  );
}

/** Masqué tant que NEXT_PUBLIC_GOOGLE_ENABLED != "true" (le fournisseur doit d'abord être configuré dans Supabase). */
export function GoogleButton({ next = '/dashboard' }: { next?: string }) {
  const toast = useToast();
  const [loading, setLoading] = React.useState(false);
  if (!GOOGLE_ENABLED) return null;

  async function go() {
    setLoading(true);
    const { error } = await supabaseBrowser().auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    if (error) {
      toast.error(friendlyError(error));
      setLoading(false);
    }
  }

  return (
    <>
      <div className="my-4 flex items-center gap-3 text-xs text-muted">
        <span className="h-px flex-1 bg-line" /> ou <span className="h-px flex-1 bg-line" />
      </div>
      <Button variant="secondary" className="w-full" loading={loading} onClick={go}>
        <GoogleG />
        Continuer avec Google
      </Button>
    </>
  );
}
