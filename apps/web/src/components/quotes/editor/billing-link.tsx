import Link from 'next/link';
import { FileCheck2, FileDiff, Receipt, Send } from 'lucide-react';
import { ribbonItemClass } from '@devispro/ui';

/** Sur un devis accepté : accès à l'échéancier (acomptes, solde) et aux encaissements. */
export function BillingLink({ quoteId }: { quoteId: string }) {
  return (
    <Link href={`/devis/${quoteId}/facturation`} className={ribbonItemClass()}>
      <Receipt aria-hidden /> Facturation
    </Link>
  );
}

/** Factures pro forma du devis (documents figés, numérotés, convertibles en facture une fois le devis accepté). */
export function ProformaLink({ quoteId }: { quoteId: string }) {
  return (
    <Link href={`/devis/${quoteId}/proforma`} className={ribbonItemClass()}>
      <FileCheck2 aria-hidden /> Pro forma
    </Link>
  );
}

/** Demandes de prix aux fournisseurs : le devis part sans prix, les prix reviennent dans le devis. */
export function PriceRequestsLink({ quoteId }: { quoteId: string }) {
  return (
    <Link href={`/devis/${quoteId}/prix`} className={ribbonItemClass()}>
      <Send aria-hidden /> Demande de prix
    </Link>
  );
}

/** Sur un devis accepté : avenants (travaux en plus ou en moins) qui font évoluer le marché sans toucher au devis. */
export function AmendmentsLink({ quoteId }: { quoteId: string }) {
  return (
    <Link href={`/devis/${quoteId}/avenants`} className={ribbonItemClass()}>
      <FileDiff aria-hidden /> Avenants
    </Link>
  );
}
