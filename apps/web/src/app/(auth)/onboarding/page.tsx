import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { supabaseServer } from '@/lib/supabase/server';
import { OnboardingForm } from '@/components/auth/onboarding-form';

export const metadata: Metadata = { title: 'Votre entreprise' };

export default async function OnboardingPage() {
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const { count } = await supabase.from('memberships').select('*', { count: 'exact', head: true }).eq('user_id', user.id);
  if ((count ?? 0) > 0) redirect('/dashboard');
  return <OnboardingForm />;
}
