import { Skeleton } from '@devispro/ui';

/** Affiché instantanément pendant le chargement d'une page de l'application : même silhouette qu'une liste (titre, recherche, lignes à deux niveaux). */
export default function Loading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Chargement">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-8 w-44" />
          <Skeleton className="h-4 w-60 max-w-full" />
        </div>
        <Skeleton className="h-11 w-32" />
      </div>
      <Skeleton className="h-11" />
      <div className="space-y-2.5 pt-1">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex items-center justify-between gap-4 rounded-xl border border-line bg-surface p-4">
            <div className="min-w-0 flex-1 space-y-2.5">
              <Skeleton className="h-4 w-3/5" />
              <Skeleton className="h-3 w-2/5" />
            </div>
            <div className="space-y-2.5">
              <Skeleton className="ml-auto h-4 w-24" />
              <Skeleton className="ml-auto h-5 w-16" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
