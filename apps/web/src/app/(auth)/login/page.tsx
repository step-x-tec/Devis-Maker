import type { Metadata } from 'next';
import { LoginForm } from '@/components/auth/login-form';
import { safeNextPath } from '@devispro/core/security';

export const metadata: Metadata = { title: 'Connexion' };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { next, error } = await searchParams;
  const safeNext = safeNextPath(next);
  return (
    <LoginForm
      next={safeNext}
      initialError={error === 'lien_invalide' ? 'Ce lien est invalide ou expiré. Recommencez.' : undefined}
    />
  );
}
