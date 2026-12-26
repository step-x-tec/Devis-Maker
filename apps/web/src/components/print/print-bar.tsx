'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, Palette, Printer } from 'lucide-react';
import { Button, IconTile, buttonClass, cn } from '@devispro/ui';

/**
 * Cadre commun des barres d'outils des pages d'impression (masquées à l'impression) : à gauche ce qu'on regarde
 * (retour ou titre), à droite les actions dans le même ordre partout — envoyer, télécharger, imprimer.
 * `children` reçoit les réglages de la page (modèles, options) sous un filet.
 */
export function PrintBar({
  back,
  title,
  hint,
  actions,
  settings = true,
  primaryPrint = false,
  children,
}: {
  /** Page de détail : lien de retour au lieu du titre. */
  back?: { href: string; label: string };
  title?: string;
  hint?: string;
  /** Boutons PDF (« Envoyer », « Télécharger ») posés avant « Imprimer ». */
  actions?: React.ReactNode;
  /** Bouton « Logo et couleurs » dans l'en-tête (désactivé quand la page l'affiche déjà dans ses réglages). */
  settings?: boolean;
  /** « Imprimer » devient le bouton principal quand la page n'a pas de PDF. */
  primaryPrint?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <section aria-label="Options d'impression" className="no-print mb-5 overflow-hidden rounded-xl border border-line bg-surface shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 p-3 sm:p-4">
        {back ? (
          <Link href={back.href} className="inline-flex h-10 items-center gap-1.5 rounded-lg pr-3 text-sm font-medium text-muted hover:text-ink">
            <ArrowLeft className="size-4" aria-hidden /> {back.label}
          </Link>
        ) : (
          <div className="flex min-w-0 flex-1 basis-72 items-center gap-3">
            <IconTile icon={Printer} size="md" className="max-sm:hidden" />
            <div className="min-w-0">
              <h2 className="text-base font-semibold leading-tight">{title}</h2>
              {hint ? <p className="mt-0.5 text-sm text-muted">{hint}</p> : null}
            </div>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {back && settings ? (
            <Link href="/reglages/impression" aria-label="Logo et couleurs" title="Logo et couleurs" className={buttonClass('secondary', 'md', '!w-10 !px-0')}>
              <Palette className="size-4" aria-hidden />
            </Link>
          ) : null}
          {actions}
          <Button variant={primaryPrint ? 'primary' : 'secondary'} icon={Printer} onClick={() => window.print()}>
            Imprimer
          </Button>
        </div>
      </div>
      {children ? <div className="space-y-4 border-t border-line/70 bg-sunken/40 p-3 sm:p-4">{children}</div> : null}
    </section>
  );
}

/** Case à cocher présentée en pastille : le choix coché se voit d'un coup d'œil, la case reste réelle (clavier, lecteur d'écran). */
export function OptionChip({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label
      className={cn(
        'inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-400 sm:min-h-9',
        checked ? 'border-brand-600 bg-brand-500/10 text-ink' : 'border-line bg-surface text-muted hover:text-ink',
      )}
    >
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-4 accent-brand-600" />
      {label}
    </label>
  );
}
