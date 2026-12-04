import type { PrintDoc } from '@devispro/core';
import { Classique } from './classique';
import { Compact } from './compact';
import { Elegant } from './elegant';
import { Minimal } from './minimal';
import { Moderne } from './moderne';

/** Choisit le modèle d'impression. Un nom inconnu est déjà ramené à « classique » par `resolvePrintTemplate`. */
export function PrintDocument({ doc }: { doc: PrintDoc }) {
  switch (doc.options.template) {
    case 'moderne':
      return <Moderne doc={doc} />;
    case 'minimal':
      return <Minimal doc={doc} />;
    case 'elegant':
      return <Elegant doc={doc} />;
    case 'compact':
      return <Compact doc={doc} />;
    default:
      return <Classique doc={doc} />;
  }
}
