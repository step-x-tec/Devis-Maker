'use client';

import { RotateCw } from 'lucide-react';
import { Button } from '@devispro/ui';

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-md space-y-3 py-16 text-center">
      <h1 className="text-xl font-semibold">Quelque chose s'est mal passé</h1>
      <p className="text-sm text-muted">La page n'a pas pu se charger. Vérifiez votre connexion puis réessayez.</p>
      <Button icon={RotateCw} onClick={reset}>Réessayer</Button>
    </div>
  );
}
