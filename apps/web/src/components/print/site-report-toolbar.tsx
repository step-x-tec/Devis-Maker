'use client';

import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';
import { cn } from '@devispro/ui';
import { PrintBar } from './print-bar';

/** Barre d'outils du rapport de chantier (masquée à l'impression) : deux versions, interne (avec les coûts) ou pour le client. */
export function SiteReportToolbar({ projectId, mode }: { projectId: string; mode: 'internal' | 'client' }) {
  const tab = (active: boolean) =>
    cn('inline-flex h-10 flex-1 items-center justify-center rounded-md px-3 text-sm font-medium transition-colors sm:h-9 sm:flex-none', active ? 'bg-surface text-ink shadow-sm ring-1 ring-line' : 'text-muted hover:text-ink');
  return (
    <PrintBar back={{ href: `/chantiers/${projectId}`, label: 'Chantier' }} primaryPrint>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="text-sm font-semibold">Version du rapport</p>
        <div className="inline-flex w-full gap-1 rounded-lg bg-sunken p-1 sm:w-auto" role="group" aria-label="Version du rapport">
          <Link href={`/chantiers/${projectId}/rapport`} aria-current={mode === 'internal' ? 'page' : undefined} className={tab(mode === 'internal')}>
            Pour vous <span className="max-sm:hidden">(avec les coûts)</span>
          </Link>
          <Link href={`/chantiers/${projectId}/rapport?version=client`} aria-current={mode === 'client' ? 'page' : undefined} className={tab(mode === 'client')}>
            Pour le client
          </Link>
        </div>
      </div>
      {mode === 'internal' ? (
        <p role="note" className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-800 dark:text-amber-200">
          <ShieldAlert className="mt-px size-4 shrink-0" aria-hidden /> Cette version montre vos dépenses et votre marge : ne la donnez pas à votre client. Choisissez « Pour le client » pour un rapport d&apos;avancement sans vos coûts.
        </p>
      ) : null}
    </PrintBar>
  );
}
