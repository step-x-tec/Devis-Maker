import { Skeleton } from '@devispro/ui';

export default function Loading() {
  return (
    <div className="space-y-4" aria-busy>
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-11 w-full max-w-md" />
      <Skeleton className="h-6 w-3/4 max-w-prose" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-20" />
        ))}
      </div>
      <Skeleton className="h-56" />
    </div>
  );
}
