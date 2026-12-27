import * as React from 'react';
import { cn } from './cn';

/* ───────────── Ruban d'actions (comme un ruban de logiciel de bureau) ─────────────
 * Les commandes d'un écran sont rangées par groupes, toujours visibles dans l'en-tête fixe.
 * Aucun défilement horizontal : les groupes passent à la ligne, toutes les commandes se voient d'un coup d'œil.
 */
// Téléphone : une seule rangée d'icônes (le libellé reste lu par les lecteurs d'écran via `RibbonLabel`)
const PHONE_CELL =
  'max-sm:[&_a]:h-10 max-sm:[&_a]:justify-center max-sm:[&_a]:gap-0 max-sm:[&_a]:px-0 max-sm:[&_a>svg]:size-5' +
  ' ' +
  'max-sm:[&_button]:h-10 max-sm:[&_button]:justify-center max-sm:[&_button]:gap-0 max-sm:[&_button]:px-0 max-sm:[&_button>svg]:size-5';

export function Ribbon({ children, label = 'Actions', className }: { children: React.ReactNode; label?: string; className?: string }) {
  return (
    <div
      role="toolbar"
      aria-label={label}
      className={cn(
        // Jamais de défilement horizontal : toutes les commandes sont visibles. Téléphone : une rangée d'icônes
        // qui se partage la largeur (collée avec le titre) ; écran large : ruban en ligne, les groupes passent à la ligne
        'grid grid-flow-col auto-cols-fr gap-0.5 sm:flex sm:flex-wrap sm:items-center sm:gap-x-0 sm:gap-y-1',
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
    'relative inline-flex h-9 shrink-0 select-none items-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 [&>svg]:size-4 [&>svg]:shrink-0',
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

/** Libellé d'une commande du ruban : visible dès `sm`, lu seulement par les lecteurs d'écran sur téléphone (icône seule). */
export function RibbonLabel({ children }: { children: React.ReactNode }) {
  return <span className="max-sm:sr-only">{children}</span>;
}
