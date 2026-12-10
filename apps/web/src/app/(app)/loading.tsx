import { Skeleton } from '@devispro/ui';

/** Affiché instantanément pendant le chargement d'une page de l'application : titre puis lignes de liste (navigation fluide). */
export default function Loading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Chargement">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-7 w-44" />
          <Skeleton className="h-4 w-64 max-w-full" />
        </div>
        <Skeleton className="h-10 w-28" />
      </div>
      <div className="space-y-2.5 pt-2">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-[4.25rem]" />
        ))}
      </div>
    </div>
  );
}
