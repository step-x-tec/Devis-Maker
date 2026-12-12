import Link from 'next/link';
import { FileCheck2, Receipt, Send } from 'lucide-react';

/** Sur un devis accepté : accès à l'échéancier (acomptes, solde) et aux encaissements. */
export function BillingLink({ quoteId }: { quoteId: string }) {
  return (
    <Link href={`/devis/${quoteId}/facturation`} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-500/10 px-2.5 py-1 text-xs font-medium text-brand-700 hover:bg-brand-500/20 dark:text-brand-300">
      <Receipt className="size-3.5" aria-hidden /> Facturation
    </Link>
  );
}

/** Factures pro forma du devis (documents figés, numérotés, convertibles en facture une fois le devis accepté). */
export function ProformaLink({ quoteId }: { quoteId: string }) {
  return (
    <Link href={`/devis/${quoteId}/proforma`} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-500/10 px-2.5 py-1 text-xs font-medium text-brand-700 hover:bg-brand-500/20 dark:text-brand-300">
      <FileCheck2 className="size-3.5" aria-hidden /> Pro forma
    </Link>
  );
}

/** Demandes de prix aux fournisseurs : le devis part sans prix, les prix reviennent dans le devis. */
export function PriceRequestsLink({ quoteId }: { quoteId: string }) {
  return (
    <Link href={`/devis/${quoteId}/prix`} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-500/10 px-2.5 py-1 text-xs font-medium text-brand-700 hover:bg-brand-500/20 dark:text-brand-300">
      <Send className="size-3.5" aria-hidden /> Demande de prix
    </Link>
  );
}
