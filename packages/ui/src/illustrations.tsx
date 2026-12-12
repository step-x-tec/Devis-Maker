import * as React from 'react';

export type IllustrationName = 'quotes' | 'site' | 'invoices' | 'people' | 'catalogue' | 'templates' | 'search';

/**
 * Dessins au trait pour les écrans vides : un croquis de plan d'architecte (traits fins, cotes, un seul repère orange).
 * `currentColor` pour le trait (suit le thème), orange de marque pour l'accent. Aucun fichier à télécharger.
 */
export function Illustration({ name, className }: { name: IllustrationName; className?: string }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  const accent = { fill: 'none', stroke: '#cf4a0a', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  return (
    <svg viewBox="0 0 160 110" aria-hidden className={className}>
      {/* sol / ligne de cote commune */}
      <path d="M8 98h144" {...common} opacity={0.35} strokeDasharray="2 5" />
      {name === 'quotes' ? (
        <g>
          <rect x="44" y="12" width="64" height="82" rx="3" {...common} className="fill-surface" />
          <path d="M56 30h40M56 42h40M56 54h26" {...common} opacity={0.55} />
          <path d="M56 70h18" {...accent} />
          <path d="M84 70h12" {...common} opacity={0.55} />
          <path d="M96 12l12 12" {...common} opacity={0.55} />
          <path d="M116 30v52M112 30h8M112 82h8" {...common} opacity={0.4} />
          <circle cx="112" cy="84" r="13" className="fill-surface" {...accent} />
          <path d="M106 84l4 4 7-8" {...accent} />
        </g>
      ) : name === 'site' ? (
        <g>
          <path d="M30 94V46M62 94V46M94 94V46" {...common} />
          <path d="M24 46h76M24 70h76" {...common} />
          <path d="M30 46l32 24M62 46l32 24" {...common} opacity={0.4} />
          <path d="M112 94V18h32M112 30l-20 0" {...common} />
          <path d="M144 18v24" {...common} opacity={0.5} />
          <path d="M144 42v10" {...accent} />
          <rect x="138" y="52" width="12" height="9" rx="1" {...accent} />
          <path d="M30 100v0" {...common} />
        </g>
      ) : name === 'invoices' ? (
        <g>
          <rect x="34" y="14" width="70" height="80" rx="3" {...common} className="fill-surface" />
          <path d="M46 32h28M46 46h46M46 58h46M46 70h46" {...common} opacity={0.5} />
          <path d="M82 32h10" {...accent} />
          <path d="M46 84h20" {...common} opacity={0.5} />
          <circle cx="112" cy="74" r="20" className="fill-surface" {...accent} />
          <path d="M104 74h16M112 66v16" {...accent} />
          <path d="M132 40h14M132 48h14" {...common} opacity={0.35} />
        </g>
      ) : name === 'people' ? (
        <g>
          <rect x="22" y="26" width="52" height="64" rx="3" {...common} className="fill-surface" />
          <circle cx="48" cy="46" r="8" {...common} />
          <path d="M34 78c2-10 8-14 14-14s12 4 14 14" {...common} />
          <rect x="86" y="26" width="52" height="64" rx="3" {...common} className="fill-surface" opacity={0.7} />
          <circle cx="112" cy="46" r="8" {...accent} />
          <path d="M98 78c2-10 8-14 14-14s12 4 14 14" {...accent} />
        </g>
      ) : name === 'catalogue' ? (
        <g>
          <path d="M28 94V40l28-8v62M56 94V32l28 8v54" {...common} className="fill-surface" />
          <rect x="84" y="46" width="48" height="48" rx="3" {...common} className="fill-surface" />
          <path d="M94 62h28M94 72h28" {...common} opacity={0.5} />
          <path d="M94 82h14" {...accent} />
          <path d="M138 46v48M134 46h8M134 94h8" {...common} opacity={0.4} />
        </g>
      ) : name === 'templates' ? (
        <g>
          <rect x="30" y="16" width="100" height="78" rx="3" {...common} className="fill-surface" />
          <path d="M30 34h100M70 34v60" {...common} opacity={0.55} />
          <path d="M40 46h20M40 56h20M40 66h12" {...common} opacity={0.5} />
          <path d="M80 46h40M80 56h40" {...common} opacity={0.5} />
          <path d="M80 70h24" {...accent} />
          <circle cx="40" cy="25" r="2" {...accent} />
        </g>
      ) : (
        <g>
          <rect x="30" y="20" width="76" height="70" rx="3" {...common} className="fill-surface" />
          <path d="M42 36h40M42 48h30M42 60h36" {...common} opacity={0.5} />
          <circle cx="108" cy="62" r="18" className="fill-surface" {...accent} />
          <path d="M121 75l16 16" {...accent} />
        </g>
      )}
    </svg>
  );
}
