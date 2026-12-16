'use client';

import { Lock, LogIn, Mail } from 'lucide-react';
import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button, Field, Input, InputIcon } from '@devispro/ui';
import { friendlyError, loginSchema } from '@devispro/core';
import { supabaseBrowser } from '@/lib/supabase/client';
import { GoogleButton } from './google-button';

export function LoginForm({ next, initialError }: { next: string; initialError?: string }) {
  const router = useRouter();
  const [error, setError] = React.useState<string | null>(initialError ?? null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const [loading, setLoading] = React.useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = new FormData(e.currentTarget);
    const parsed = loginSchema.safeParse({ email: form.get('email'), password: form.get('password') });
    if (!parsed.success) {
      const fe: Record<string, string> = {};
      for (const i of parsed.error.issues) fe[String(i.path[0])] ??= i.message;
      setFieldErrors(fe);
      return;
    }
    setFieldErrors({});
    setLoading(true);
    const { error: err } = await supabaseBrowser().auth.signInWithPassword(parsed.data);
    if (err) {
      setError(friendlyError(err));
      setLoading(false);
      return;
    }
    router.replace(next);
    router.refresh();
  }

  return (
    <>
      <h1 className="mb-1 text-xl font-semibold">Connexion</h1>
      <p className="mb-5 text-sm text-muted">Heureux de vous revoir.</p>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {error ? (
          <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">
            {error}
          </p>
        ) : null}
        <Field label="E-mail" htmlFor="email" error={fieldErrors.email}>
          <InputIcon icon={Mail}><Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required /></InputIcon>
        </Field>
        <Field label="Mot de passe" htmlFor="password" error={fieldErrors.password}>
          <InputIcon icon={Lock}><Input id="password" name="password" type="password" autoComplete="current-password" required /></InputIcon>
        </Field>
        <Button icon={LogIn} type="submit" loading={loading} className="w-full">
          Se connecter
        </Button>
      </form>
      <GoogleButton next={next} />
      <div className="mt-5 flex flex-wrap justify-between gap-2 text-sm">
        <Link href="/forgot-password" className="text-brand-700 hover:underline dark:text-brand-300">
          Mot de passe oublié ?
        </Link>
        <Link href="/signup" className="text-brand-700 hover:underline dark:text-brand-300">
          Créer un compte
        </Link>
      </div>
    </>
  );
}
