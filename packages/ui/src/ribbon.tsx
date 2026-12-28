import * as React from 'react';
import { cn } from './cn';

/* ───────────── Ruban d'actions (comme un ruban de logiciel de bureau) ─────────────
 * Les commandes d'un écran sont rangées par groupes, toujours visibles dans l'en-tête fixe.
 * Aucun défilement horizontal : les groupes passent à la ligne, toutes les commandes se voient d'un coup d'œil.
 */
// Téléphone : grille de 6 colonnes, chaque commande est une « icône d'application » (plaque teintée du ton de son groupe
// + libellé court dessous) ; l'action à faire en premier a sa plaque pleine. Écrit en toutes lettres : Tailwind ne lit pas les chaînes composées.
const PHONE_CELL =
  'max-sm:[&_a]:h-auto max-sm:[&_a]:flex-col max-sm:[&_a]:justify-start max-sm:[&_a]:gap-1 max-sm:[&_a]:px-0 max-sm:[&_a]:py-1 max-sm:[&_a]:whitespace-normal max-sm:[&_a]:text-center max-sm:[&_a]:text-[10.5px] max-sm:[&_a]:leading-[1.15] max-sm:[&_a]:text-inherit max-sm:[&_a>svg]:size-9 max-sm:[&_a>svg]:rounded-lg max-sm:[&_a>svg]:p-1.5 max-sm:[&_a>svg]:bg-current/12' +
  ' ' +
  'max-sm:[&_button]:h-auto max-sm:[&_button]:flex-col max-sm:[&_button]:justify-start max-sm:[&_button]:gap-1 max-sm:[&_button]:px-0 max-sm:[&_button]:py-1 max-sm:[&_button]:whitespace-normal max-sm:[&_button]:text-center max-sm:[&_button]:text-[10.5px] max-sm:[&_button]:leading-[1.15] max-sm:[&_button]:text-inherit max-sm:[&_button>svg]:size-9 max-sm:[&_button>svg]:rounded-lg max-sm:[&_button>svg]:p-1.5 max-sm:[&_button>svg]:bg-current/12' +
  ' max-sm:[&_.ribbon-primary]:bg-transparent max-sm:[&_.ribbon-primary:hover]:bg-transparent max-sm:[&_.ribbon-primary>svg]:bg-brand-600/15 max-sm:[&_.ribbon-primary>svg]:ring-2 max-sm:[&_.ribbon-primary>svg]:ring-brand-600';

const TONE = {
  brand: 'text-brand-700 dark:text-brand-300',
  green: 'text-emerald-700 dark:text-emerald-300',
  slate: 'text-slate-700 dark:text-slate-300',
} as const;

export function Ribbon({ children, label = 'Actions', className }: { children: React.ReactNode; label?: string; className?: string }) {
  return (
    <div
      role="toolbar"
      aria-label={label}
      className={cn(
        // Jamais de défilement horizontal : toutes les commandes sont visibles. Téléphone : 6 icônes par ligne
        // (collées avec le titre) ; écran large : ruban en ligne, les groupes passent à la ligne
        'grid grid-cols-6 gap-x-1 gap-y-0.5 sm:flex sm:flex-wrap sm:items-center sm:gap-x-0 sm:gap-y-1',
        PHONE_CELL,
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Groupe de commandes ; un espace le sépare du suivant (sur téléphone les groupes se fondent : au moins 3 commandes par ligne). */
export function RibbonGroup({ children, className, tone = 'brand' }: { children: React.ReactNode; className?: string; tone?: keyof typeof TONE }) {
  // `contents` sur téléphone : la couleur du ton (héritée) teinte les plaques d'icônes de ce groupe
  return <div className={cn('contents sm:flex sm:max-w-full sm:flex-wrap sm:items-center sm:gap-1 sm:pr-3', TONE[tone], className)}>{children}</div>;
}

/** Classes d'une commande du ruban (bouton ou lien). `primary` = l'action à faire en premier. */
export function ribbonItemClass({ primary, danger, className }: { primary?: boolean; danger?: boolean; className?: string } = {}) {
  return cn(
    'relative inline-flex h-9 shrink-0 select-none items-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 [&>svg]:size-5 [&>svg]:shrink-0',
    primary
      ? // Le pictogramme en couleur se pose sur une pastille blanche : il disparaîtrait sur le bleu du bouton
        'ribbon-primary bg-brand-600 text-white hover:bg-brand-700 [&>svg]:size-5 [&>svg]:rounded-md [&>svg]:bg-white [&>svg]:p-0.5 [&>svg]:text-brand-700'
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

/** Libellé d'une commande du ruban. Sur téléphone la plaque d'icône est trop étroite pour le texte complet : `short` le remplace. */
export function RibbonLabel({ children, short }: { children: React.ReactNode; short?: string }) {
  if (!short) return <span className="max-sm:max-w-full max-sm:truncate max-sm:text-ink">{children}</span>;
  return (
    <>
      <span className="max-sm:hidden">{children}</span>
      <span aria-hidden className="max-w-full truncate text-ink sm:hidden">{short}</span>
      <span className="sr-only sm:hidden">{children}</span>
    </>
  );
}
