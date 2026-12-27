import * as React from 'react';
import { cn } from './cn';

/* ───────────── Ruban d'actions (comme un ruban de logiciel de bureau) ─────────────
 * Les commandes d'un écran sont rangées par groupes, toujours visibles dans l'en-tête fixe.
 * Aucun défilement horizontal : les groupes passent à la ligne, toutes les commandes se voient d'un coup d'œil.
 */
// Cellule du ruban sur téléphone : icône empilée sur le libellé (peut passer sur 2 lignes), cible tactile ≥ 48 px
const PHONE_CELL =
  'max-sm:[&_a]:h-auto max-sm:[&_a]:min-h-12 max-sm:[&_a]:flex-col max-sm:[&_a]:justify-center max-sm:[&_a]:gap-0.5 max-sm:[&_a]:whitespace-normal max-sm:[&_a]:px-1 max-sm:[&_a]:py-1.5 max-sm:[&_a]:text-center max-sm:[&_a]:text-[11px] max-sm:[&_a]:leading-tight max-sm:[&_a>svg]:size-5' +
  ' ' +
  'max-sm:[&_button]:h-auto max-sm:[&_button]:min-h-12 max-sm:[&_button]:flex-col max-sm:[&_button]:justify-center max-sm:[&_button]:gap-0.5 max-sm:[&_button]:whitespace-normal max-sm:[&_button]:px-1 max-sm:[&_button]:py-1.5 max-sm:[&_button]:text-center max-sm:[&_button]:text-[11px] max-sm:[&_button]:leading-tight max-sm:[&_button>svg]:size-5';

export function Ribbon({ children, label = 'Actions', className }: { children: React.ReactNode; label?: string; className?: string }) {
  return (
    <div
      role="toolbar"
      aria-label={label}
      className={cn(
        // Jamais de défilement horizontal : toutes les commandes sont visibles. Téléphone : grille de 4 colonnes,
        // icône au-dessus d'un libellé court (4 commandes par ligne) ; écran large : ruban en ligne, les groupes passent à la ligne
        'grid grid-cols-4 gap-1 sm:flex sm:flex-wrap sm:items-center sm:gap-x-0',
        PHONE_CELL,
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Groupe de commandes ; un espace le sépare du suivant (sur téléphone les groupes se fondent : au moins 3 commandes par ligne). */
export function RibbonGroup({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('contents sm:flex sm:max-w-full sm:flex-wrap sm:items-center sm:gap-1 sm:pr-3', className)}>{children}</div>;
}

/** Classes d'une commande du ruban (bouton ou lien). `primary` = l'action à faire en premier. */
export function ribbonItemClass({ primary, danger, className }: { primary?: boolean; danger?: boolean; className?: string } = {}) {
  return cn(
    'inline-flex h-9 shrink-0 select-none items-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 [&>svg]:size-4 [&>svg]:shrink-0',
    primary
      ? 'bg-brand-600 text-white hover:bg-brand-700'
      : danger
        ? 'text-red-600 hover:bg-red-500/10'
        : 'text-ink hover:bg-black/5 dark:hover:bg-white/10',
    className,
  );
}

export const RibbonButton = React.forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean; danger?: boolean }>(function RibbonButton(
  { primary, danger, className, type = 'button', ...rest },
  ref,
) {
  return <button ref={ref} type={type} className={ribbonItemClass({ primary, danger, className })} {...rest} />;
});
