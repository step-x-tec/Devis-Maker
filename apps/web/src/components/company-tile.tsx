'use client';

import * as React from 'react';
import { Monogram, cn } from '@devispro/ui';

/**
 * Pastille de l'entreprise : son logo s'il en a un (Réglages > Impression), sinon l'initiale de son nom.
 * L'image vient de /api/company-logo (jamais embarquée dans la page) ; si elle ne charge pas
 * (hors connexion, logo retiré), l'initiale reste visible dessous.
 */
export function CompanyTile({
  name,
  tenantId,
  version,
  className,
}: {
  name: string;
  tenantId: string;
  version: string | null;
  className?: string;
}) {
  const src = version ? `/api/company-logo?t=${tenantId}&v=${encodeURIComponent(version)}` : null;
  const [failed, setFailed] = React.useState<string | null>(null);
  const show = !!src && failed !== src;
  return (
    <span className={cn('relative size-8 shrink-0', className)}>
      <Monogram name={name} className="size-full" />
      {show ? (
        // eslint-disable-next-line @next/next/no-img-element -- image déjà petite, servie et mise en cache par notre route (pas d'optimiseur payant)
        <img
          src={src}
          alt=""
          aria-hidden
          decoding="async"
          onError={() => setFailed(src)}
          className="absolute inset-0 size-full rounded-lg bg-white object-contain p-0.5 ring-1 ring-inset ring-slate-900/10"
        />
      ) : null}
    </span>
  );
}
