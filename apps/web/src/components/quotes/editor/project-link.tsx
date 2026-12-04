'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { HardHat } from 'lucide-react';
import { Button, useToast } from '@devispro/ui';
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
      <Link href={`/chantiers/${projectId}`} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-500/10 px-2.5 py-1 text-xs font-medium text-brand-700 hover:bg-brand-500/20 dark:text-brand-300">
        <HardHat className="size-3.5" aria-hidden /> Ouvrir le chantier
      </Link>
    );
  }
  if (!canWrite) return null;
  return (
    <Button
      size="sm"
      loading={start.isPending}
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
      <HardHat className="size-4" aria-hidden /> Démarrer le chantier
    </Button>
  );
}
