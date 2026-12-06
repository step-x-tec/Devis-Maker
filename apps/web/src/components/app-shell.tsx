'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Building2, LogOut } from 'lucide-react';
import { Badge, cn } from '@devispro/ui';
import { setActiveTenant } from '@/lib/actions';
import { MobileNav } from './mobile-nav';
import { NAV, PLAN_LABEL, isActive } from './nav-items';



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
  const active = (href: string) => isActive(pathname, href);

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
      <div className="min-w-0 pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-8">
        <header className="no-print sticky top-0 z-30 flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center justify-between gap-3 border-b border-line bg-surface/90 px-4 pt-[env(safe-area-inset-top)] backdrop-blur lg:hidden">
          <span className="truncate font-semibold">{tenantName}</span>
          <Badge tone="brand">{PLAN_LABEL[plan] ?? plan}</Badge>
        </header>
        <main id="contenu" className="mx-auto w-full max-w-5xl px-4 py-5 sm:px-6 lg:py-8">
          {children}
        </main>
      </div>

      {/* Barre d'onglets (téléphone) */}
      <MobileNav tenantId={tenantId} tenants={tenants} plan={plan} email={email} />
    </div>
  );
}
