import Link from 'next/link';
import { Receipt } from 'lucide-react';

/** Sur un devis accepté : accès à l'échéancier (acomptes, solde) et aux encaissements. */
export function BillingLink({ quoteId }: { quoteId: string }) {
  return (
    <Link href={`/devis/${quoteId}/facturation`} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-500/10 px-2.5 py-1 text-xs font-medium text-brand-700 hover:bg-brand-500/20 dark:text-brand-300">
      <Receipt className="size-3.5" aria-hidden /> Facturation
    </Link>
  );
}
