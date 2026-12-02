'use client';

import { Printer } from 'lucide-react';
import { Button } from '@devispro/ui';

export function PrintButton() {
  return (
    <Button onClick={() => window.print()}>
      <Printer className="size-4" aria-hidden /> Imprimer / Enregistrer en PDF
    </Button>
  );
}
