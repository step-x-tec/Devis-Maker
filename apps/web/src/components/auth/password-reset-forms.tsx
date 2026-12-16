'use client';

import { Lock, Mail, Save } from 'lucide-react';
import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button, Field, Input, InputIcon, useToast } from '@devispro/ui';
import { emailSchema, friendlyError, passwordSchema } from '@devispro/core';
import { supabaseBrowser } from '@/lib/supabase/client';

export function ForgotPasswordForm() {
  const [sent, setSent] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = emailSchema.safeParse(new FormData(e.currentTarget).get('email'));
    if (!parsed.success) {
      setError('E-mail invalide');
      return;
    }
    setError(null);
    setLoading(true);
    const { error: err } = await supabaseBrowser().auth.resetPasswordForEmail(parsed.data, {
      redirectTo: `${location.origin}/auth/callback?next=/reset-password`,
    });
    setLoading(false);
    // Même réponse que l'e-mail existe ou non (pas d'énumération de comptes), sauf limitation de débit.
    if (err && /rate limit|too many/i.test(err.message)) {
      setError(friendlyError(err));
      return;
    }
    setSent(true);
  }

  if (sent) {
    return (
      <div className="space-y-3 text-center">
        <h1 className="text-xl font-semibold">Demande envoyée</h1>
        <p className="text-sm text-muted">Si un compte existe avec cet e-mail, vous recevrez un lien dans quelques instants.</p>
        <Link href="/login" className="inline-block text-sm text-brand-700 hover:underline dark:text-brand-300">
          Retour à la connexion
        </Link>
      </div>
    );
  }
  return (
    <>
      <h1 className="mb-1 text-xl font-semibold">Mot de passe oublié</h1>
      <p className="mb-5 text-sm text-muted">Entrez votre e-mail pour recevoir un lien de réinitialisation.</p>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field label="E-mail" htmlFor="email" error={error}>
          <InputIcon icon={Mail}><Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required /></InputIcon>
        </Field>
        <Button icon={Mail} type="submit" loading={loading} className="w-full">
          Envoyer le lien
        </Button>
      </form>
    </>
  );
}

export function ResetPasswordForm() {
  const router = useRouter();
  const toast = useToast();
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = passwordSchema.safeParse(new FormData(e.currentTarget).get('password'));
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Mot de passe invalide');
      return;
    }
    setError(null);
    setLoading(true);
    const { error: err } = await supabaseBrowser().auth.updateUser({ password: parsed.data });
    setLoading(false);
    if (err) {
      setError(friendlyError(err));
      return;
    }
    toast.success('Mot de passe mis à jour.');
    router.replace('/dashboard');
    router.refresh();
  }

  return (
    <>
      <h1 className="mb-1 text-xl font-semibold">Nouveau mot de passe</h1>
      <p className="mb-5 text-sm text-muted">Choisissez un mot de passe solide.</p>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field label="Nouveau mot de passe" htmlFor="password" error={error} hint="10 caractères minimum, majuscule, minuscule et chiffre.">
          <InputIcon icon={Lock}><Input id="password" name="password" type="password" autoComplete="new-password" required /></InputIcon>
        </Field>
        <Button icon={Save} type="submit" loading={loading} className="w-full">
          Enregistrer
        </Button>
      </form>
    </>
  );
}
