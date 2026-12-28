import * as React from 'react';
import { Loader2, type LucideIcon } from 'lucide-react';
import { cn } from './cn';
import { Illustration, type IllustrationName } from './illustrations';
import { Glyph, Picto, pictoOf } from './pictogram';

/* ───────────── Button ───────────── */
type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

const BUTTON_VARIANT: Record<ButtonVariant, string> = {
  // « Plaque » : reflet en haut, ombre franche en bas ; au toucher elle s'enfonce d'un pixel
  primary:
    'bg-brand-600 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.22),0_1px_2px_rgb(0_26_51/0.4)] hover:bg-brand-700 hover:shadow-[inset_0_1px_0_rgb(255_255_255/0.22),0_3px_8px_-2px_rgb(0_80_138/0.5)] active:translate-y-px active:bg-brand-800 active:shadow-none',
  secondary:
    'bg-surface text-ink border border-slate-300 shadow-[0_1px_0_rgb(0_26_51/0.06)] hover:border-ink/40 hover:bg-black/[0.025] active:translate-y-px active:shadow-none dark:border-line dark:hover:bg-white/5',
  ghost: 'text-ink hover:bg-black/5 active:bg-black/10 dark:hover:bg-white/10 dark:active:bg-white/15',
  danger:
    'bg-red-600 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.2),0_1px_2px_rgb(0_26_51/0.4)] hover:bg-red-700 active:translate-y-px active:bg-red-800 active:shadow-none',
};
const BUTTON_SIZE: Record<ButtonSize, string> = {
  sm: 'h-10 px-3 text-sm sm:h-9',
  md: 'h-11 px-4 text-sm',
  lg: 'h-12 px-6 text-base',
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  /** Icône devant le texte (remplacée par le sablier pendant l'envoi). Décorative : le texte du bouton reste le nom accessible. */
  icon?: LucideIcon;
}

const BUTTON_BASE =
  'inline-flex select-none items-center justify-center gap-2 rounded-lg font-semibold transition-[background-color,box-shadow,transform,opacity,border-color] duration-150 disabled:cursor-not-allowed disabled:opacity-60 disabled:shadow-none disabled:active:translate-y-0';

/** Classes d'un bouton, pour un lien (`<Link>`) qui doit ressembler exactement à un `Button`. */
export function buttonClass(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', className?: string) {
  return cn(BUTTON_BASE, BUTTON_VARIANT[variant], BUTTON_SIZE[size], className);
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading, disabled, className, children, type = 'button', icon: Icon, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClass(variant, size, className)}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden /> : Icon ? <Icon className="size-4 shrink-0" aria-hidden /> : null}
      {children}
    </button>
  );
});

/* ───────────── Champs ───────────── */
export const FIELD_BASE =
  'w-full rounded-lg border border-slate-300 bg-surface px-3 text-base text-ink shadow-[inset_0_1px_2px_rgb(0_26_51/0.07)] placeholder:text-muted/70 transition-[box-shadow,border-color] hover:border-slate-400 focus:border-brand-600 focus:outline-none focus:ring-[3px] focus:ring-brand-600/20 disabled:opacity-60 dark:border-line dark:hover:border-slate-600 sm:text-sm';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...rest }, ref) {
    return <input ref={ref} className={cn(FIELD_BASE, 'h-11', className)} {...rest} />;
  },
);

/** Champ avec une icône à gauche (e-mail, mot de passe, téléphone…). L'`Input` à l'intérieur reçoit déjà la marge. */
export function InputIcon({ icon: Icon, children, className }: { icon: LucideIcon; children: React.ReactElement<{ className?: string }>; className?: string }) {
  return (
    <div className={cn('relative', className)}>
      <Icon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
      {React.cloneElement(children, { className: cn('pl-9', children.props.className) })}
    </div>
  );
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...rest }, ref) {
    return <textarea ref={ref} className={cn(FIELD_BASE, 'py-2.5', className)} {...rest} />;
  },
);

export function Field({
  label,
  htmlFor,
  error,
  hint,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  error?: string | null;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={htmlFor} className="block text-[13px] font-semibold text-ink">
        {label}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

/* ───────────── Surfaces ───────────── */
export function Card({ className, interactive, ...rest }: React.HTMLAttributes<HTMLDivElement> & { interactive?: boolean }) {
  return (
    <div
      className={cn(
        'rounded-xl border border-line bg-surface p-4 shadow-sm sm:p-5',
        interactive && 'transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-raise)]',
        className,
      )}
      {...rest}
    />
  );
}

/** À appliquer sur un lien-carte ou une ligne cliquable : même relief qu'une `Card interactive`. */
export const LIFT = 'transition-[transform,box-shadow,background-color] duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-raise)] active:translate-y-0 active:shadow-none';

type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'brand';
const TONE: Record<Tone, string> = {
  neutral: 'bg-ink/[0.07] text-slate-700 ring-ink/20 dark:text-muted',
  success: 'bg-emerald-600/15 text-emerald-800 ring-emerald-700/25 dark:text-emerald-300 dark:ring-emerald-400/30',
  warning: 'bg-amber-500/20 text-amber-900 ring-amber-600/30 dark:text-amber-300 dark:ring-amber-400/30',
  danger: 'bg-red-600/15 text-red-800 ring-red-700/25 dark:text-red-300 dark:ring-red-400/30',
  info: 'bg-sky-600/15 text-sky-800 ring-sky-700/25 dark:text-sky-300 dark:ring-sky-400/30',
  brand: 'bg-brand-600/15 text-brand-800 ring-brand-700/25 dark:text-brand-300 dark:ring-brand-400/30',
};
export function Badge({ tone = 'neutral', icon: Icon, className, children, ...rest }: React.HTMLAttributes<HTMLSpanElement> & { tone?: Tone; icon?: LucideIcon }) {
  return (
    <span
      className={cn(
        // Étiquette en minuscules (plus lisible), précédée de l'icône de l'état (ou, à défaut, d'un repère carré de sa couleur)
        'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-bold ring-1 ring-inset',
        !Icon && 'before:size-1.5 before:rounded-[1px] before:bg-current before:content-[""]',
        TONE[tone],
        className,
      )}
      {...rest}
    >
      {Icon ? <Icon className="size-3.5 shrink-0" aria-hidden /> : null}
      {children}
    </span>
  );
}

/** Fond de la plaque quand l'icône est un pictogramme en couleur : très pâle (le dessin porte la couleur), teinté selon l'état. */
const PICTO_PLAQUE: Record<Tone | 'slab', string> = {
  neutral: 'bg-slate-100 ring-slate-300/70 dark:bg-white/[0.07] dark:ring-white/10',
  brand: 'bg-brand-50 ring-brand-200/80 dark:bg-white/[0.07] dark:ring-white/10',
  info: 'bg-brand-50 ring-brand-200/80 dark:bg-white/[0.07] dark:ring-white/10',
  success: 'bg-emerald-50 ring-emerald-200/80 dark:bg-white/[0.07] dark:ring-white/10',
  warning: 'bg-amber-50 ring-amber-200/80 dark:bg-white/[0.07] dark:ring-white/10',
  danger: 'bg-red-50 ring-red-200/80 dark:bg-white/[0.07] dark:ring-white/10',
  slab: 'bg-slab ring-white/10',
};

/** Plaque d'icône : repère visuel d'une page, d'une ligne de liste ou d'un état. Décorative (aria-hidden). Pictogramme en couleur si l'icône en a un. */
export function IconTile({ icon: Icon, tone = 'brand', size = 'md', className }: { icon: LucideIcon; tone?: Tone | 'slab'; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const picto = pictoOf(Icon);
  return (
    <span
      aria-hidden
      className={cn(
        'grid shrink-0 place-items-center rounded-lg ring-1 ring-inset',
        size === 'sm' ? 'size-8' : size === 'lg' ? 'size-12' : 'size-10',
        picto ? PICTO_PLAQUE[tone] : tone === 'slab' ? 'bg-slab text-brand-300 ring-white/10' : TONE[tone],
        className,
      )}
    >
      {picto ? (
        <Picto name={picto} className={size === 'sm' ? 'size-6' : size === 'lg' ? 'size-9' : 'size-7'} />
      ) : (
        <Icon className={size === 'sm' ? 'size-4' : size === 'lg' ? 'size-6' : 'size-5'} />
      )}
    </span>
  );
}

/** Onglet / filtre en forme de bouton, avec icône facultative. Le parent pose `role="tablist"`. */
export const TabButton = React.forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement> & { selected: boolean; icon?: LucideIcon; tile?: boolean }>(function TabButton(
  { selected, icon: Icon, tile = false, className, children, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      role="tab"
      aria-selected={selected}
      className={cn(
        'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-sm font-medium transition-colors sm:gap-2 sm:px-3.5',
        selected ? 'border-ink bg-ink text-surface' : 'border-line bg-surface text-muted hover:text-ink',
        // `tile` : sur téléphone, « icône d'application » (plaque + libellé court dessous), 6 par ligne
        tile && 'max-sm:h-auto max-sm:min-w-0 max-sm:flex-col max-sm:gap-1 max-sm:border-0 max-sm:bg-transparent max-sm:px-0 max-sm:py-1 max-sm:text-[10.5px] max-sm:leading-[1.15] max-sm:hover:bg-transparent',
        tile && (selected ? 'max-sm:text-ink' : 'max-sm:text-muted'),
        className,
      )}
      {...rest}
    >
      {Icon ? (
        <Glyph
          icon={Icon}
          className={cn(
            'size-4 shrink-0',
            tile && 'max-sm:size-9 max-sm:rounded-lg max-sm:p-1.5',
            tile && (selected ? 'max-sm:bg-brand-600/15 max-sm:ring-2 max-sm:ring-brand-600 max-sm:text-ink' : 'max-sm:bg-sunken max-sm:text-muted'),
          )}
        />
      ) : null}
      {children}
    </button>
  );
});

/** Pastille de l'entreprise : initiale sur une plaque anthracite (repère visuel stable, sans image à charger). */
export function Monogram({ name, className }: { name: string; className?: string }) {
  const initial = (name.trim().match(/\p{L}/u)?.[0] ?? '?').toUpperCase();
  return (
    <span aria-hidden className={cn('grid size-9 shrink-0 place-items-center rounded-lg bg-slab text-sm font-bold text-slab-ink ring-1 ring-inset ring-white/10', className)}>
      {initial}
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('skel animate-shimmer rounded-lg bg-slate-500/15', className)} />;
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 aria-label="Chargement" className={cn('size-5 animate-spin text-muted', className)} />;
}

export function EmptyState({
  icon,
  art,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  /** Illustration au trait (voir `Illustration`) : remplace l'icône. */
  art?: IllustrationName;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-line px-6 py-12 text-center">
      {art ? <Illustration name={art} className="mb-1 h-24 w-full" /> : icon ? <div className="text-muted">{icon}</div> : null}
      <p className="text-base font-semibold">{title}</p>
      {description ? <p className="max-w-sm text-sm text-muted">{description}</p> : null}
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}

export function Progress({ value, tone = 'brand', label, size = 'md' }: { value: number; tone?: 'brand' | 'danger' | 'success'; label?: string; size?: 'sm' | 'md' }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={v}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn('w-full overflow-hidden rounded-sm bg-sunken ring-1 ring-inset ring-ink/5', size === 'sm' ? 'h-1.5' : 'h-2.5')}
    >
      <div
        className={cn(
          'h-full origin-left animate-grow rounded-sm',
          tone === 'success' && 'bg-emerald-600',
          tone === 'brand' && 'bg-brand-600',
          // En retard : des hachures, pas seulement du rouge (lisible aussi sans distinguer les couleurs)
          tone === 'danger' && 'bg-[repeating-linear-gradient(-45deg,#dc2626_0_6px,#b91c1c_6px_12px)]',
        )}
        style={{ width: `${v}%` }}
      />
    </div>
  );
}

/**
 * En-tête de page : titre, actions et (en dessous) barre d'outils de la liste (recherche, filtres).
 * Il reste COLLÉ en haut pendant qu'on fait défiler la liste : les actions sont toujours à portée, sans remonter.
 * Sous la barre du haut du téléphone (3,5 rem) ; en haut de la fenêtre sur ordinateur. Les marges négatives rejoignent
 * les bords du contenu (`main` : px-4 sm:px-6, py-5 lg:py-8). `sticky={false}` pour une page qui défile en entier (accueil).
 */
export function PageHeader({
  title,
  description,
  actions,
  children,
  sticky = true,
  lead,
  icon,
  wrapTitle = false,
  className,
  pinChildren = false,
}: {
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  /** Barre d'outils sous le titre (recherche, filtres) : reste visible avec l'en-tête. */
  children?: React.ReactNode;
  sticky?: boolean;
  /** Élément avant le titre (flèche de retour d'une page de détail). */
  lead?: React.ReactNode;
  /** Icône de la page, sur une plaque à gauche du titre : on reconnaît l'écran d'un coup d'œil. */
  icon?: LucideIcon;
  /** Titre libre sur deux lignes au lieu d'être coupé (nom de chantier, objet de devis) : on lit le nom en entier. */
  wrapTitle?: boolean;
  /** Page non collée : remplace l'espacement sous l'en-tête (par défaut `mb-5 sm:mb-6`). */
  className?: string;
  /** Téléphone : la barre d'outils (`children`) reste collée avec le titre au lieu de défiler (actions et onglets essentiels). */
  pinChildren?: boolean;
}) {
  const pinned = !!children && pinChildren;
  return (
    <div
      data-detail-header={lead ? '' : undefined}
      className={cn(
        sticky
          ? children && !pinned
            ? // Avec une barre d'outils dessous (filtres, onglets, ruban) : sur téléphone seule la ligne du titre est collée
              // (le conteneur disparaît, voir la ligne du titre) ; dès `md` tout l'en-tête reste collé
              'max-md:contents md:sticky md:top-[env(safe-area-inset-top)] md:z-20 md:-mx-6 md:-mt-5 md:mb-4 md:border-b md:border-line/70 md:bg-bg/95 md:px-6 md:pb-3 md:pt-4 md:backdrop-blur lg:top-0 lg:-mt-8 lg:pt-5'
            : 'sticky top-[env(safe-area-inset-top)] z-20 -mx-4 -mt-5 mb-3 border-b border-line/70 bg-bg/95 px-4 pb-2 pt-3 backdrop-blur sm:-mx-6 sm:mb-4 sm:px-6 sm:pb-3 sm:pt-4 lg:top-0 lg:-mt-8 lg:pt-5'
          : (className ?? 'mb-3 sm:mb-6'),
        sticky && className,
      )}
    >
      {/* Titre libre (`wrapTitle`) : 13 rem au moins, les actions passent dessous sur écran étroit. Sinon 7 rem au plus étroit : une page de liste garde son bouton à droite ; description sur une ligne */}
      <div
        className={cn(
          'flex flex-wrap items-center justify-between gap-x-3 gap-y-2',
          sticky &&
            !!children &&
            !pinned &&
            'max-md:sticky max-md:top-[env(safe-area-inset-top)] max-md:z-20 max-md:-mx-4 max-md:-mt-5 max-md:border-b max-md:border-line/70 max-md:bg-bg/95 max-md:px-4 max-md:pb-2 max-md:pt-3 max-md:backdrop-blur max-md:sm:-mx-6 max-md:sm:px-6',
        )}
      >
        <div className={cn('flex min-w-0 flex-1 items-center gap-3', wrapTitle ? 'basis-32' : 'basis-0 min-w-28')}>
          {lead}
          {icon ? <IconTile icon={icon} size="md" className="max-sm:hidden" /> : null}
          <div className="min-w-0 flex-1">
            <h1
              className={cn(
                'text-xl font-extrabold leading-tight tracking-[-0.025em] max-sm:text-[17px]',
                wrapTitle ? 'line-clamp-2 [overflow-wrap:anywhere] max-sm:line-clamp-1' : 'truncate',
                wrapTitle ? 'sm:text-xl' : sticky ? 'sm:text-2xl' : 'sm:text-[28px]',
              )}
              title={wrapTitle ? title : undefined}
            >
              {title}
            </h1>
            {description ? <div className={cn('mt-0.5 text-sm text-muted', sticky && !wrapTitle && 'truncate sm:mt-1')}>{description}</div> : null}
          </div>
        </div>
        {actions ? <div className={cn('flex shrink-0 items-center gap-2', wrapTitle && 'ml-auto')}>{actions}</div> : null}
      </div>
      {children ? <div className={cn('mt-2 space-y-2 sm:mt-3', !pinned && 'max-md:mb-3')}>{children}</div> : null}
    </div>
  );
}
