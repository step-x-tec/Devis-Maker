'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LogOut, Plus } from 'lucide-react';
import { Badge, LogoMark, cn } from '@devispro/ui';
import { setActiveTenant } from '@/lib/actions';
import { MobileNav } from './mobile-nav';
import { NAV, NAV_GROUP_LABEL, PLAN_LABEL, isActive } from './nav-items';
import { useTenant } from './tenant-context';
import { SignOutForm } from './sign-out-form';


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
  const { canWrite } = useTenant();
  const active = (href: string) => isActive(pathname, href);
  const groups = (['work', 'library', 'account'] as const).map((g) => ({ g, items: NAV.filter((n) => n.group === g) }));

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]">
      {/* Barre latérale (ordinateur) */}
      <aside className="no-print sticky top-0 hidden h-dvh flex-col border-r border-line bg-surface p-4 lg:flex">
        <div className="mb-4 flex items-center gap-2.5 px-2">
          <LogoMark className="size-8" />
          <span className="text-[17px] font-bold tracking-tight">DevisPro</span>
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
            className="mb-4 h-10 w-full rounded-lg border border-line bg-surface px-2 text-sm"
          >
            {tenants.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        ) : (
          <p className="mb-3 truncate px-2 text-sm font-medium">{tenantName}</p>
        )}

        {canWrite ? (
          <Link
            href="/devis?nouveau=1"
            className="mb-3 flex h-10 items-center justify-center gap-2 rounded-lg bg-brand-600 px-3 text-sm font-semibold text-white hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
          >
            <Plus className="size-4" aria-hidden /> Nouveau devis
          </Link>
        ) : null}

        <nav className="flex flex-1 flex-col gap-3 overflow-y-auto" aria-label="Navigation principale">
          {groups.map(({ g, items }) => (
            <div key={g} className="space-y-1">
              {g !== 'work' ? <p className="px-3 pb-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted">{NAV_GROUP_LABEL[g]}</p> : null}
              {items.map(({ href, label, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  aria-current={active(href) ? 'page' : undefined}
                  className={cn(
                    'flex h-10 items-center gap-3 rounded-lg border-l-[3px] px-3 text-sm font-medium transition-colors',
                    active(href) ? 'border-brand-600 bg-ink/[0.05] font-semibold text-ink' : 'border-transparent text-muted hover:bg-ink/[0.04] hover:text-ink',
                  )}
                >
                  <Icon className="size-[18px]" aria-hidden />
                  {label}
                </Link>
              ))}
            </div>
          ))}
        </nav>

        <div className="space-y-2 border-t border-line pt-3">
          <div className="flex items-center justify-between px-2">
            <Badge tone="brand">{PLAN_LABEL[plan] ?? plan}</Badge>
          </div>
          <p className="truncate px-2 text-xs text-muted" title={email}>
            {email}
          </p>
          <SignOutForm>
            <button className="flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm text-muted hover:bg-black/5 hover:text-ink dark:hover:bg-white/5">
              <LogOut className="size-[18px]" aria-hidden /> Se déconnecter
            </button>
          </SignOutForm>
        </div>
      </aside>

      {/* Contenu */}
      <div className="min-w-0 pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-8">
        <header className="no-print sticky top-0 z-30 flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center justify-between gap-3 border-b border-line bg-surface/90 px-4 pt-[env(safe-area-inset-top)] backdrop-blur lg:hidden">
          <span className="flex min-w-0 items-center gap-2.5"><LogoMark className="size-7" /><span className="truncate font-bold tracking-tight">{tenantName}</span></span>
          <span className="flex items-center gap-2">
            <Badge tone="brand">{PLAN_LABEL[plan] ?? plan}</Badge>
            {canWrite ? (
              <Link href="/devis?nouveau=1" aria-label="Nouveau devis" className="grid size-11 place-items-center rounded-lg bg-brand-600 text-white active:bg-brand-700">
                <Plus className="size-5" aria-hidden />
              </Link>
            ) : null}
          </span>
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
