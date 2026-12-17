'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Lock, Mail, ShieldCheck } from 'lucide-react';
import { Button, Field, Input, InputIcon } from '@devispro/ui';
import { friendlyError, loginSchema, APP_ADMIN_NAME } from '@devispro/core';
import { supabaseBrowser } from '@/lib/supabase/client';

export default function AdminLogin() {
  const router = useRouter();
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const parsed = loginSchema.safeParse({ email: f.get('email'), password: f.get('password') });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Champs invalides');
      return;
    }
    setError(null);
    setLoading(true);
    const { error: err } = await supabaseBrowser().auth.signInWithPassword(parsed.data);
    if (err) {
      setError(friendlyError(err));
      setLoading(false);
      return;
    }
    router.replace('/mfa'); // le middleware renvoie vers /dashboard si aal2 est déjà atteint
    router.refresh();
  }

  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-sm content-center gap-5 px-4">
      <div className="flex items-center justify-center gap-2.5">
        <span className="grid size-10 place-items-center rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900">
          <ShieldCheck className="size-5" aria-hidden />
        </span>
        <span className="text-xl font-semibold tracking-tight">{APP_ADMIN_NAME}</span>
      </div>
      <form onSubmit={onSubmit} noValidate className="space-y-4 rounded-2xl border border-line bg-surface p-6 shadow-sm">
        {error ? (
          <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">
            {error}
          </p>
        ) : null}
        <Field label="E-mail" htmlFor="email">
          <InputIcon icon={Mail}><Input id="email" name="email" type="email" autoComplete="username" required /></InputIcon>
        </Field>
        <Field label="Mot de passe" htmlFor="password">
          <InputIcon icon={Lock}><Input id="password" name="password" type="password" autoComplete="current-password" required /></InputIcon>
        </Field>
        <Button icon={ArrowRight} type="submit" loading={loading} className="w-full">
          Continuer
        </Button>
        <p className="text-xs text-muted">Accès réservé à l'équipe. Une vérification en deux étapes est obligatoire.</p>
      </form>
    </main>
  );
}
