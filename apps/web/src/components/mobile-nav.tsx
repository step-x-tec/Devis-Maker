'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Ellipsis, LogOut } from 'lucide-react';
import { Badge, Dialog, Select, cn } from '@devispro/ui';
import { setActiveTenant } from '@/lib/actions';
import { NAV, PLAN_LABEL, isActive } from './nav-items';
import { NavGlyph } from './nav-glyph';
import { SignOutForm } from './sign-out-form';

/**
 * Navigation téléphone : barre du bas à 5 cibles (4 écrans fréquents + « Plus »). « Plus » ouvre une feuille avec les autres
 * écrans, le changement d'entreprise, le compte et la déconnexion — des actions qui n'existaient pas sur téléphone.
 */
export function MobileNav({ tenantId, tenants, plan, email }: { tenantId: string; tenants: { id: string; name: string }[]; plan: string; email: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [pending, startTransition] = React.useTransition();
  const primary = NAV.filter((n) => n.primary);
  const more = NAV.filter((n) => !n.primary);
  const moreActive = more.some((n) => isActive(pathname, n.href));

  // Un changement d'écran referme la feuille
  React.useEffect(() => setOpen(false), [pathname]);

  const tab = 'group relative flex h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors active:bg-ink/5';
  const bar = (on: boolean) => (on ? <span aria-hidden className="absolute inset-x-6 top-0 h-[3px] animate-check rounded-b-sm bg-brand-600" /> : null);
  return (
    <>
      <nav
        aria-label="Navigation principale"
        className="no-print fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_18px_-12px_rgb(0_26_51/0.4)] backdrop-blur lg:hidden"
      >
        {primary.map(({ href, label, icon, tone }) => {
          const active = isActive(pathname, href);
          return (
            <Link key={href} href={href} aria-current={active ? 'page' : undefined} className={cn(tab, active ? 'text-ink' : 'text-muted')}>
              {bar(active)}
              <NavGlyph icon={icon} tone={tone} active={active} size="bar" />
              {label}
            </Link>
          );
        })}
        <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open} className={cn(tab, moreActive ? 'text-ink' : 'text-muted')}>
          {bar(moreActive)}
          <NavGlyph icon={Ellipsis} tone="slate" active={moreActive} size="bar" />
          Plus
        </button>
      </nav>

      <Dialog open={open} onClose={() => setOpen(false)} title="Plus">
        <div className="space-y-5">
          <ul className="grid grid-cols-3 gap-2" aria-label="Autres écrans">
            {more.map(({ href, label, icon, tone }) => {
              const active = isActive(pathname, href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex h-24 flex-col items-center justify-center gap-2 rounded-2xl border text-xs font-medium',
                      active ? 'border-brand-500/40 bg-brand-500/10 text-brand-700 dark:text-brand-300' : 'border-line text-ink active:bg-black/5',
                    )}
                  >
                    <NavGlyph icon={icon} tone={tone} active={active} size="sheet" />
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>

          {tenants.length > 1 ? (
            <div className="space-y-1.5">
              <label htmlFor="m-tenant" className="block text-sm font-medium">
                Entreprise active
              </label>
              <Select
                id="m-tenant"
                value={tenantId}
                disabled={pending}
                onChange={(e) =>
                  startTransition(async () => {
                    await setActiveTenant(e.target.value);
                    router.refresh();
                    setOpen(false);
                  })
                }
              >
                {tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
            </div>
          ) : null}

          <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{tenants.find((t) => t.id === tenantId)?.name}</p>
              <p className="truncate text-sm text-muted" title={email}>
                {email}
              </p>
              <Badge tone="brand" className="mt-1">
                Plan {PLAN_LABEL[plan] ?? plan}
              </Badge>
            </div>
            <SignOutForm>
              <button className="inline-flex h-11 items-center gap-2 rounded-xl border border-line px-4 text-sm font-medium text-red-600 active:bg-red-500/10 dark:text-red-400">
                <LogOut className="size-4" aria-hidden /> Se déconnecter
              </button>
            </SignOutForm>
          </div>
        </div>
      </Dialog>
    </>
  );
}
