'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { HardHat } from 'lucide-react';
import { Glyph, RibbonButton, ribbonItemClass, RibbonLabel, useToast } from '@devispro/ui';
import { friendlyError, toIsoDate } from '@devispro/core';
import { useTenant } from '../../tenant-context';
import { useStartProject } from '@/lib/project-queries';

/** Sur un devis accepté : ouvrir le chantier existant, ou le démarrer en un geste (le nom reprend le titre du devis). */
export function ProjectLink({
  quoteId,
  title,
  canWrite,
  projectId,
  onStarted,
}: {
  quoteId: string;
  title: string;
  canWrite: boolean;
  projectId: string | null;
  onStarted: (projectId: string) => void;
}) {
  const { tenantId, userId } = useTenant();
  const router = useRouter();
  const toast = useToast();
  const start = useStartProject(tenantId, userId);

  if (projectId) {
    return (
      <Link href={`/chantiers/${projectId}`} className={ribbonItemClass({ primary: true })}>
        <Glyph icon={HardHat} /> <RibbonLabel short="Chantier">Ouvrir le chantier</RibbonLabel>
      </Link>
    );
  }
  if (!canWrite) return null;
  return (
    <RibbonButton
      primary
      disabled={start.isPending}
      onClick={() =>
        start.mutate(
          { quoteId, name: title.trim().slice(0, 200) || 'Chantier', startedOn: toIsoDate() },
          {
            onSuccess: (id) => {
              onStarted(id); // le bouton devient « Ouvrir le chantier » même si l'on revient sur cette page
              router.push(`/chantiers/${id}`);
            },
            onError: (err) => toast.error(friendlyError(err)),
          },
        )
      }
    >
      <Glyph icon={HardHat} /> <RibbonLabel short="Démarrer">Démarrer le chantier</RibbonLabel>
    </RibbonButton>
  );
}
