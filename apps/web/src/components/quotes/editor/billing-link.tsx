import Link from 'next/link';
import { Receipt } from 'lucide-react';
import { Glyph, ribbonItemClass, RibbonLabel } from '@devispro/ui';

/** Sur un devis accepté : accès à l'échéancier (acomptes, solde) et aux encaissements. */
export function BillingLink({ quoteId }: { quoteId: string }) {
  return (
    <Link href={`/devis/${quoteId}/facturation`} className={ribbonItemClass()}>
      <Glyph icon={Receipt} /> <RibbonLabel short="Facturer">Facturation</RibbonLabel>
    </Link>
  );
}
