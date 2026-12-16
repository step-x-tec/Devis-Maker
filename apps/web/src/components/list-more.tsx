'use client';

import { ChevronDown } from 'lucide-react';
import { Button } from '@devispro/ui';

/** Pied de liste progressive : repère de chargement automatique + bouton de secours. */
export function ListMore({ hasMore, remaining, sentinelRef, onMore }: { hasMore: boolean; remaining: number; sentinelRef: (el: HTMLElement | null) => void; onMore: () => void }) {
  if (!hasMore) return null;
  return (
    <div ref={sentinelRef} className="flex justify-center py-4">
      <Button icon={ChevronDown} variant="secondary" onClick={onMore}>
        Afficher plus ({remaining.toLocaleString('fr-FR')} restant{remaining > 1 ? 's' : ''})
      </Button>
    </div>
  );
}
