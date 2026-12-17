'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { LogOut, ShieldCheck } from 'lucide-react';
import { Button, Field, Input, Spinner } from '@devispro/ui';
import { friendlyError, APP_ADMIN_NAME } from '@devispro/core';
import { supabaseBrowser } from '@/lib/supabase/client';

type Mode =
  | { kind: 'loading' }
  | { kind: 'verify'; factorId: string }
  | { kind: 'enroll'; factorId: string; qr: string; secret: string };

export default function MfaPage() {
  const router = useRouter();
  const sb = React.useMemo(() => supabaseBrowser(), []);
  const [mode, setMode] = React.useState<Mode>({ kind: 'loading' });
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
      if (!aal) return router.replace('/login');
      if (aal.currentLevel === 'aal2') return router.replace('/dashboard');

      const { data: factors, error: fe } = await sb.auth.mfa.listFactors();
      if (fe) return setError(friendlyError(fe));
      const verified = factors.totp.find((f) => f.status === 'verified');
      if (verified) {
        if (!cancelled) setMode({ kind: 'verify', factorId: verified.id });
        return;
      }
      // Inscription : on nettoie d'abord les tentatives abandonnées (facteurs non vérifiés)
      for (const f of factors.all.filter((x) => x.status === 'unverified')) await sb.auth.mfa.unenroll({ factorId: f.id });
      const { data, error: ee } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: APP_ADMIN_NAME });
      if (ee || !data) return setError(friendlyError(ee));
      if (!cancelled) setMode({ kind: 'enroll', factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
    })();
    return () => {
      cancelled = true;
    };
  }, [sb, router]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (mode.kind === 'loading') return;
    const code = String(new FormData(e.currentTarget).get('code') ?? '').replace(/\s/g, '');
    if (!/^\d{6}$/.test(code)) return setError('Entrez le code à 6 chiffres.');
    setError(null);
    setBusy(true);
    const { data: ch, error: ce } = await sb.auth.mfa.challenge({ factorId: mode.factorId });
    if (ce || !ch) {
      setBusy(false);
      return setError(friendlyError(ce));
    }
    const { error: ve } = await sb.auth.mfa.verify({ factorId: mode.factorId, challengeId: ch.id, code });
    if (ve) {
      setBusy(false);
      return setError('Code incorrect ou expiré.');
    }
    router.replace('/dashboard');
    router.refresh();
  }

  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-sm content-center gap-5 px-4">
      <div className="flex items-center justify-center gap-2.5">
        <ShieldCheck className="size-6 text-brand-600" aria-hidden />
        <h1 className="text-xl font-semibold">Vérification en deux étapes</h1>
      </div>
      <div className="space-y-4 rounded-2xl border border-line bg-surface p-6 shadow-sm">
        {mode.kind === 'loading' ? (
          <div className="grid place-items-center py-6">
            <Spinner />
          </div>
        ) : (
          <form onSubmit={onSubmit} noValidate className="space-y-4">
            {mode.kind === 'enroll' ? (
              <>
                <p className="text-sm text-muted">
                  Première connexion : scannez ce QR code avec une application d'authentification (Google Authenticator, Authy, 1Password…), puis saisissez le code affiché.
                </p>
                {/* Le QR code est une image SVG fournie par Supabase (data URI) */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={mode.qr} alt="QR code d'activation" className="mx-auto size-44 rounded-lg bg-white p-2" />
                <p className="break-all text-center font-mono text-xs text-muted">Ou saisissez la clé : {mode.secret}</p>
              </>
            ) : (
              <p className="text-sm text-muted">Saisissez le code à 6 chiffres de votre application d'authentification.</p>
            )}
            {error ? (
              <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">
                {error}
              </p>
            ) : null}
            <Field label="Code" htmlFor="code">
              <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} className="text-center font-mono text-lg tracking-widest" autoFocus />
            </Field>
            <Button icon={ShieldCheck} type="submit" loading={busy} className="w-full">
              Vérifier
            </Button>
          </form>
        )}
        {mode.kind === 'loading' && error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}
        <form action="/signout" method="post">
          <button className="inline-flex w-full items-center justify-center gap-1.5 text-xs text-muted underline">
            <LogOut className="size-3.5" aria-hidden />
            Se déconnecter
          </button>
        </form>
      </div>
    </main>
  );
}
