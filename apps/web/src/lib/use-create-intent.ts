'use client';

import * as React from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

/**
 * Ouvre la fenêtre de création de la page quand on y arrive par le « + » de la barre du haut (`?nouveau=1`), puis efface le
 * paramètre : un rechargement ou le retour arrière ne rouvre rien. Fonctionne aussi quand on est déjà sur la page (la page n'est
 * pas recréée, mais le paramètre change). Sans droit d'écriture (`enabled` faux), le paramètre est simplement ignoré.
 */
export function useCreateIntent(open: () => void, enabled: boolean) {
  const asked = useSearchParams().get('nouveau') === '1';
  const pathname = usePathname();
  const router = useRouter();
  const openRef = React.useRef(open);
  React.useEffect(() => {
    openRef.current = open;
  });
  React.useEffect(() => {
    if (!asked) return;
    if (enabled) openRef.current();
    router.replace(pathname, { scroll: false });
  }, [asked, enabled, pathname, router]);
}
