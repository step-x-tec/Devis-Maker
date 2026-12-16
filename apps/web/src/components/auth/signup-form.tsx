'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Lock, Mail, MailCheck, UserPlus } from 'lucide-react';
import { Button, Field, Input, InputIcon } from '@devispro/ui';
import { friendlyError, signupSchema } from '@devispro/core';
import { supabaseBrowser } from '@/lib/supabase/client';
import { GoogleButton } from './google-button';

export function SignupForm() {
  const router = useRouter();
  const [error, setError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const [loading, setLoading] = React.useState(false);
  const [sentTo, setSentTo] = React.useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = new FormData(e.currentTarget);
    const parsed = signupSchema.safeParse({ email: form.get('email'), password: form.get('password') });
    if (!parsed.success) {
      const fe: Record<string, string> = {};
      for (const i of parsed.error.issues) fe[String(i.path[0])] ??= i.message;
      setFieldErrors(fe);
      return;
    }
    setFieldErrors({});
    setLoading(true);
    const { data, error: err } = await supabaseBrowser().auth.signUp({
      ...parsed.data,
      options: { emailRedirectTo: `${location.origin}/auth/callback?next=/onboarding` },
    });
    setLoading(false);
    if (err) {
      setError(friendlyError(err));
      return;
    }
    if (data.session) {
      router.replace('/onboarding'); // confirmation d'e-mail désactivée (dev)
      router.refresh();
    } else {
      setSentTo(parsed.data.email);
    }
  }

  if (sentTo) {
    return (
      <div className="space-y-3 text-center">
        <MailCheck className="mx-auto size-10 text-brand-600" aria-hidden />
        <h1 className="text-xl font-semibold">Vérifiez votre e-mail</h1>
        <p className="text-sm text-muted">
          Nous avons envoyé un lien de confirmation à <strong className="text-ink">{sentTo}</strong>. Pensez à
          regarder dans vos courriers indésirables.
        </p>
        <Link href="/login" className="inline-block text-sm text-brand-700 hover:underline dark:text-brand-300">
          Retour à la connexion
        </Link>
      </div>
    );
  }

  return (
    <>
      <h1 className="mb-1 text-xl font-semibold">Créer un compte</h1>
      <p className="mb-5 text-sm text-muted">Gratuit pour commencer. Aucune carte requise.</p>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {error ? (
          <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">
            {error}
          </p>
        ) : null}
        <Field label="E-mail" htmlFor="email" error={fieldErrors.email}>
          <InputIcon icon={Mail}><Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required /></InputIcon>
        </Field>
        <Field
          label="Mot de passe"
          htmlFor="password"
          error={fieldErrors.password}
          hint="10 caractères minimum, avec majuscule, minuscule et chiffre."
        >
          <InputIcon icon={Lock}><Input id="password" name="password" type="password" autoComplete="new-password" required /></InputIcon>
        </Field>
        <Button icon={UserPlus} type="submit" loading={loading} className="w-full">
          Créer mon compte
        </Button>
      </form>
      <GoogleButton next="/onboarding" />
      <p className="mt-5 text-sm">
        Déjà inscrit ?{' '}
        <Link href="/login" className="text-brand-700 hover:underline dark:text-brand-300">
          Se connecter
        </Link>
      </p>
    </>
  );
}
