'use client';

import * as React from 'react';
import { Button, useToast } from '@devispro/ui';
import { friendlyError } from '@devispro/core';
import { supabaseBrowser } from '@/lib/supabase/client';
import { GOOGLE_ENABLED } from '@/lib/env';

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
        Continuer avec Google
      </Button>
    </>
  );
}
