'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { BookOpen, Building2, FileText, HardHat, KeyRound, LayoutDashboard, LayoutTemplate, LifeBuoy, LogOut, Receipt, Settings, Users } from 'lucide-react';
import { Badge, cn } from '@devispro/ui';
import { setActiveTenant } from '@/lib/actions';

const NAV = [
  { href: '/dashboard', label: 'Accueil', icon: LayoutDashboard },
  { href: '/devis', label: 'Devis', icon: FileText },
  { href: '/chantiers', label: 'Chantiers', icon: HardHat },
  { href: '/factures', label: 'Factures', icon: Receipt },
  { href: '/modeles', label: 'Modèles', icon: LayoutTemplate },
  { href: '/clients', label: 'Clients', icon: Users },
  { href: '/catalogue', label: 'Articles', icon: BookOpen },
  { href: '/support', label: 'Support', icon: LifeBuoy },
  { href: '/licence', label: 'Plan', icon: KeyRound },
  { href: '/reglages', label: 'Réglages', icon: Settings },
] as const;

const PLAN_LABEL: Record<string, string> = { free: 'Gratuit', starter: 'Starter', pro: 'Pro', enterprise: 'Entreprise' };

export function AppShell({
  tenantName,
  tenantId,
  tenants,
  plan,
  email,
  children,
}: {
  tenantName: string;
  tenantId: string;
  tenants: { id: string; name: string }[];
  plan: string;
  email: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();
  const active = (href: string) => pathname === href || pathname.startsWith(href + '/');

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]">
      {/* Barre latérale (ordinateur) */}
      <aside className="no-print sticky top-0 hidden h-dvh flex-col border-r border-line bg-surface p-4 lg:flex">
        <div className="mb-6 flex items-center gap-2.5 px-2">
          <span className="grid size-9 place-items-center rounded-xl bg-brand-600 text-white">
            <Building2 className="size-5" aria-hidden />
          </span>
          <span className="font-semibold tracking-tight">DevisPro</span>
        </div>

        {tenants.length > 1 ? (
          <select
            aria-label="Entreprise active"
            value={tenantId}
            disabled={pending}
            onChange={(e) =>
              startTransition(async () => {
                await setActiveTenant(e.target.value);
                router.refresh();
              })
            }
            className="mb-4 h-10 w-full rounded-xl border border-line bg-surface px-2 text-sm"
          >
            {tenants.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        ) : (
          <p className="mb-4 truncate px-2 text-sm font-medium">{tenantName}</p>
        )}

        <nav className="flex flex-1 flex-col gap-1" aria-label="Navigation principale">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={active(href) ? 'page' : undefined}
              className={cn(
                'flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors',
                active(href) ? 'bg-brand-500/10 text-brand-700 dark:text-brand-300' : 'text-muted hover:bg-black/5 hover:text-ink dark:hover:bg-white/5',
              )}
            >
              <Icon className="size-[18px]" aria-hidden />
              {label}
            </Link>
          ))}
        </nav>

        <div className="space-y-2 border-t border-line pt-3">
          <div className="flex items-center justify-between px-2">
            <Badge tone="brand">{PLAN_LABEL[plan] ?? plan}</Badge>
          </div>
          <p className="truncate px-2 text-xs text-muted" title={email}>
            {email}
          </p>
          <form action="/auth/signout" method="post">
            <button className="flex h-10 w-full items-center gap-3 rounded-xl px-3 text-sm text-muted hover:bg-black/5 hover:text-ink dark:hover:bg-white/5">
              <LogOut className="size-[18px]" aria-hidden /> Se déconnecter
            </button>
          </form>
        </div>
      </aside>

      {/* Contenu */}
      <div className="min-w-0 pb-24 lg:pb-8">
        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-surface/90 px-4 backdrop-blur lg:hidden">
          <span className="truncate font-semibold">{tenantName}</span>
          <Badge tone="brand">{PLAN_LABEL[plan] ?? plan}</Badge>
        </header>
        <main id="contenu" className="mx-auto w-full max-w-5xl px-4 py-5 sm:px-6 lg:py-8">
          {children}
        </main>
      </div>

      {/* Barre d'onglets (téléphone) */}
      <nav
        aria-label="Navigation principale"
        className="no-print fixed inset-x-0 bottom-0 z-40 flex overflow-x-auto border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        {NAV.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={active(href) ? 'page' : undefined}
            className={cn(
              'flex h-14 min-w-[4.5rem] flex-1 shrink-0 flex-col items-center justify-center gap-0.5 text-[10px] font-medium',
              active(href) ? 'text-brand-600 dark:text-brand-300' : 'text-muted',
            )}
          >
            <Icon className="size-5" aria-hidden />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
