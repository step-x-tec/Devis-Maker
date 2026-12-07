'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Ellipsis, LogOut } from 'lucide-react';
import { Badge, Dialog, cn } from '@devispro/ui';
import { setActiveTenant } from '@/lib/actions';
import { NAV, PLAN_LABEL, isActive } from './nav-items';
import { confirmSignOut } from '@/lib/outbox';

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

  const tab = 'relative flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold';
  const bar = (on: boolean) => (on ? <span aria-hidden className="absolute inset-x-5 top-0 h-[3px] rounded-b-sm bg-brand-600" /> : null);
  return (
    <>
      <nav
        aria-label="Navigation principale"
        className="no-print fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {primary.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link key={href} href={href} aria-current={active ? 'page' : undefined} className={cn(tab, active ? 'text-ink' : 'text-muted')}>
              {bar(active)}
              <Icon className="size-[22px]" aria-hidden />
              {label}
            </Link>
          );
        })}
        <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open} className={cn(tab, moreActive ? 'text-ink' : 'text-muted')}>
          {bar(moreActive)}
          <Ellipsis className="size-[22px]" aria-hidden />
          Plus
        </button>
      </nav>

      <Dialog open={open} onClose={() => setOpen(false)} title="Plus">
        <div className="space-y-5">
          <ul className="grid grid-cols-3 gap-2" aria-label="Autres écrans">
            {more.map(({ href, label, icon: Icon }) => {
              const active = isActive(pathname, href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex h-20 flex-col items-center justify-center gap-1.5 rounded-2xl border text-xs font-medium',
                      active ? 'border-brand-500/40 bg-brand-500/10 text-brand-700 dark:text-brand-300' : 'border-line text-ink active:bg-black/5',
                    )}
                  >
                    <Icon className="size-6" aria-hidden />
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>

          {tenants.length > 1 ? (
            <label className="block space-y-1.5 text-sm font-medium">
              Entreprise active
              <select
                value={tenantId}
                disabled={pending}
                onChange={(e) =>
                  startTransition(async () => {
                    await setActiveTenant(e.target.value);
                    router.refresh();
                    setOpen(false);
                  })
                }
                className="h-11 w-full rounded-xl border border-line bg-surface px-3 text-base font-normal sm:text-sm"
              >
                {tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
            <div className="min-w-0">
              <p className="truncate text-sm" title={email}>
                {email}
              </p>
              <Badge tone="brand" className="mt-1">
                Plan {PLAN_LABEL[plan] ?? plan}
              </Badge>
            </div>
            <form action="/auth/signout" method="post" onSubmit={confirmSignOut}>
              <button className="inline-flex h-11 items-center gap-2 rounded-xl border border-line px-4 text-sm font-medium text-red-600 active:bg-red-500/10 dark:text-red-400">
                <LogOut className="size-4" aria-hidden /> Se déconnecter
              </button>
            </form>
          </div>
        </div>
      </Dialog>
    </>
  );
}
