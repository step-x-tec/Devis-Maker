import type { Metadata } from 'next';
import { ForgotPasswordForm } from '@/components/auth/password-reset-forms';

export const metadata: Metadata = { title: 'Mot de passe oublié' };

export default function Page() {
  return <ForgotPasswordForm />;
}
