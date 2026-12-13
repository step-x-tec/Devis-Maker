'use client';

import Link from 'next/link';
import { ArrowLeft, Palette, Printer } from 'lucide-react';
import { Button, cn } from '@devispro/ui';

/** Barre d'outils du rapport de chantier (masquée à l'impression) : deux versions, interne (avec les coûts) ou pour le client. */
export function SiteReportToolbar({ projectId, mode }: { projectId: string; mode: 'internal' | 'client' }) {
  const tab = (active: boolean) => cn('inline-flex h-9 items-center rounded-lg px-3 text-sm font-medium', active ? 'bg-brand-500/10 text-brand-700 dark:text-brand-300' : 'text-muted hover:text-ink');
  return (
    <div className="no-print mb-5 space-y-3 rounded-2xl border border-line bg-surface p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href={`/chantiers/${projectId}`} className="inline-flex h-9 items-center gap-1.5 text-sm text-muted hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden /> Chantier
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/reglages/impression" className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-sm text-muted hover:text-ink">
            <Palette className="size-4" aria-hidden /> Logo et couleurs
          </Link>
          <Button onClick={() => window.print()}>
            <Printer className="size-4" aria-hidden /> Imprimer / PDF
          </Button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Version du rapport">
        <Link href={`/chantiers/${projectId}/rapport`} aria-current={mode === 'internal' ? 'page' : undefined} className={tab(mode === 'internal')}>
          Pour vous (avec les coûts)
        </Link>
        <Link href={`/chantiers/${projectId}/rapport?version=client`} aria-current={mode === 'client' ? 'page' : undefined} className={tab(mode === 'client')}>
          Pour le client
        </Link>
      </div>
      {mode === 'internal' ? <p className="text-xs text-muted">Cette version montre vos dépenses et votre marge : ne la donnez pas à votre client. Choisissez « Pour le client » pour un rapport d&apos;avancement sans vos coûts.</p> : null}
    </div>
  );
}
