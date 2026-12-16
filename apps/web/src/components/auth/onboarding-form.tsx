'use client';

import { Building2, Rocket } from 'lucide-react';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Button, Field, Input, InputIcon, Select } from '@devispro/ui';
import { COUNTRIES, countryByCode, friendlyError, onboardingSchema } from '@devispro/core';
import { supabaseBrowser } from '@/lib/supabase/client';

export function OnboardingForm() {
  const router = useRouter();
  const [country, setCountry] = React.useState('TG');
  const [error, setError] = React.useState<string | null>(null);
  const [nameError, setNameError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const c = countryByCode(country);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = new FormData(e.currentTarget);
    const parsed = onboardingSchema.safeParse({ name: form.get('name'), country, currency: c.currency });
    if (!parsed.success) {
      setNameError(parsed.error.issues[0]?.message ?? 'Invalide');
      return;
    }
    setNameError(null);
    setLoading(true);
    const { error: err } = await supabaseBrowser().rpc('create_tenant', {
      p_name: parsed.data.name,
      p_country: parsed.data.country,
      p_currency: parsed.data.currency,
    });
    if (err) {
      setError(friendlyError(err));
      setLoading(false);
      return;
    }
    router.replace('/dashboard');
    router.refresh();
  }

  return (
    <>
      <h1 className="mb-1 text-xl font-semibold">Votre entreprise</h1>
      <p className="mb-5 text-sm text-muted">Ces informations apparaîtront sur vos devis. Vous pourrez les modifier.</p>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {error ? (
          <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">
            {error}
          </p>
        ) : null}
        <Field label="Nom de l'entreprise" htmlFor="name" error={nameError}>
          <InputIcon icon={Building2}><Input id="name" name="name" autoComplete="organization" placeholder="Ex. Kodjo Construction" required /></InputIcon>
        </Field>
        <Field label="Pays" htmlFor="country" hint={`Devise : ${c.currency} · TVA indicative : ${c.defaultTva} %`}>
          <Select id="country" value={country} onChange={(e) => setCountry(e.target.value)}>
            {COUNTRIES.map((x) => (
              <option key={x.code} value={x.code}>
                {x.name}
              </option>
            ))}
          </Select>
        </Field>
        <Button icon={Rocket} type="submit" loading={loading} className="w-full">
          Commencer
        </Button>
      </form>
    </>
  );
}
