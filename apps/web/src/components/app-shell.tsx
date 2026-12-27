'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LogOut, Plus } from 'lucide-react';
import { APP_NAME } from '@devispro/core';
import { CompanyTile } from '@/components/company-tile';
import { LogoMark, Select, buttonClass, cn } from '@devispro/ui';
import { setActiveTenant } from '@/lib/actions';
import { createActionFor } from './create-action';
import { MobileNav } from './mobile-nav';
import { NAV, NAV_GROUP_LABEL, PLAN_LABEL, isActive } from './nav-items';
import { NavGlyph } from './nav-glyph';
import { useTenant } from './tenant-context';
import { SignOutForm } from './sign-out-form';


export function AppShell({
  tenantName,
  tenantId,
  logoVersion,
  tenants,
  plan,
  email,
  children,
}: {
  tenantName: string;
  tenantId: string;
  logoVersion: string | null;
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
  // Le « + » du téléphone crée ce que la page affichée sait créer (facture sur /factures, client sur /clients…)
  const create = createActionFor(pathname);
  const groups = (['work', 'library', 'account'] as const).map((g) => ({ g, items: NAV.filter((n) => n.group === g) }));

  return (
    <div className="group/shell min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]">
      {/* Barre latérale (ordinateur) */}
      <aside className="no-print sticky top-0 hidden h-dvh flex-col border-r border-line bg-surface p-4 lg:flex">
        <div className="mb-4 flex items-center gap-2.5 px-2">
          <LogoMark className="size-8" />
          <span className="text-[17px] font-bold tracking-tight">{APP_NAME}</span>
        </div>

        {tenants.length > 1 ? (
          <div className="mb-3 flex items-center gap-2">
          <CompanyTile name={tenantName} tenantId={tenantId} version={logoVersion} className="size-10" />
          <Select
            aria-label="Entreprise active"
            value={tenantId}
            disabled={pending}
            onChange={(e) =>
              startTransition(async () => {
                await setActiveTenant(e.target.value);
                router.refresh();
              })
            }
            className="h-10 min-w-0 flex-1 text-sm"
          >
            {tenants.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
          </div>
        ) : (
          <div className="mb-3 flex items-center gap-2.5 rounded-lg bg-sunken/70 p-2">
            <CompanyTile name={tenantName} tenantId={tenantId} version={logoVersion} />
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold leading-tight">{tenantName}</span>
              <span className="block text-xs text-muted">Plan {PLAN_LABEL[plan] ?? plan}</span>
            </span>
          </div>
        )}

        {canWrite ? (
          <Link
            href="/devis?nouveau=1"
            className={buttonClass('primary', 'md', 'mb-4 h-10 w-full')}
          >
            <Plus className="size-4" aria-hidden /> Nouveau devis
          </Link>
        ) : null}

        <nav className="flex flex-1 flex-col gap-3 overflow-y-auto" aria-label="Navigation principale">
          {groups.map(({ g, items }) => (
            <div key={g} className="space-y-1">
              {g !== 'work' ? <p className="px-3 pb-0.5 pt-1 text-xs font-semibold text-muted/90">{NAV_GROUP_LABEL[g]}</p> : null}
              {items.map(({ href, label, icon, tone }) => (
                <Link
                  key={href}
                  href={href}
                  aria-current={active(href) ? 'page' : undefined}
                  className={cn(
                    'group relative flex h-10 items-center gap-3 rounded-lg px-2.5 text-sm font-medium transition-colors',
                    active(href) ? 'bg-sunken font-semibold text-ink shadow-[inset_0_0_0_1px_rgb(0_26_51/0.06)]' : 'text-muted hover:bg-ink/[0.04] hover:text-ink',
                  )}
                >
                  {active(href) ? <span aria-hidden className="absolute inset-y-2 left-0 w-[3px] rounded-r-sm bg-brand-600" /> : null}
                  <NavGlyph icon={icon} tone={tone} active={active(href)} size="side" />
                  {label}
                </Link>
              ))}
            </div>
          ))}
        </nav>

        <div className="space-y-2 border-t border-line pt-3">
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
      <div className="min-w-0 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-8">
        {/* Téléphone : bande fine qui défile avec la page (le nom de l'entreprise et le plan sont dans « Plus ») ; masquée sur une page de détail : le titre de la page prend sa place */}
        <header className="no-print flex h-[calc(2.75rem+env(safe-area-inset-top))] items-center justify-between gap-3 px-4 pt-[env(safe-area-inset-top)] group-has-[[data-detail-header]]/shell:max-lg:hidden lg:hidden">
          <span className="flex min-w-0 items-center gap-2"><LogoMark className="size-7" /><span className="font-bold tracking-tight">{APP_NAME}</span></span>
          {canWrite && create ? (
            <Link href={create.href} aria-label={create.label} title={create.label} className={buttonClass('primary', 'md', '!h-9 !w-9 !px-0')}>
              <Plus className="size-5" aria-hidden />
            </Link>
          ) : null}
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
