import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

/**
 * Flèche de retour posée avant le titre d'une page de détail (`PageHeader lead`). Même bouton partout :
 * fiche chantier, éditeur de devis, pages d'un devis (facturation, avenants…), réglages.
 */
export function BackButton({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} aria-label={label} title={label} className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-black/5 hover:text-ink dark:hover:bg-white/10">
      <ArrowLeft className="size-5" aria-hidden />
    </Link>
  );
}
