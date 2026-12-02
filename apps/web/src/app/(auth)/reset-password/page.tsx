import type { Metadata } from 'next';
import { ResetPasswordForm } from '@/components/auth/password-reset-forms';

export const metadata: Metadata = { title: 'Nouveau mot de passe' };

export default function Page() {
  return <ResetPasswordForm />;
}
