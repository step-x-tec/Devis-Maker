import * as React from 'react';
import { cn } from '@devispro/ui';

/** Bouton icône accessible (nom + infobulle), zone tactile 40 px sur mobile. */
export function IconButton({
  label,
  onClick,
  children,
  disabled,
  danger,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={cn(
        'grid size-10 place-items-center rounded-lg transition-colors disabled:opacity-30 sm:size-8',
        danger ? 'text-red-500 hover:bg-red-500/10' : 'text-muted hover:bg-black/5 hover:text-ink dark:hover:bg-white/10',
      )}
    >
      {children}
    </button>
  );
}
