'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Building2, KeyRound, LayoutDashboard, LifeBuoy, LogOut, ScrollText, ShieldCheck } from 'lucide-react';
import { cn } from '@devispro/ui';

const NAV = [
  { href: '/dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
  { href: '/tenants', label: 'Entreprises', icon: Building2 },
  { href: '/licences', label: 'Licences', icon: KeyRound },
  { href: '/support', label: 'Support', icon: LifeBuoy },
  { href: '/audit', label: 'Audit', icon: ScrollText },
] as const;

export function AdminShell({ email, children }: { email: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const active = (h: string) => pathname === h || pathname.startsWith(h + '/');
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-surface p-4 lg:flex">
        <div className="mb-6 flex items-center gap-2.5 px-2">
          <span className="grid size-9 place-items-center rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900">
            <ShieldCheck className="size-5" aria-hidden />
          </span>
          <span className="font-semibold tracking-tight">Admin</span>
        </div>
        <nav className="flex flex-1 flex-col gap-1" aria-label="Navigation">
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
              <Icon className="size-[18px]" aria-hidden /> {label}
            </Link>
          ))}
        </nav>
        <div className="space-y-2 border-t border-line pt-3">
          <p className="truncate px-2 text-xs text-muted" title={email}>{email}</p>
          <form action="/signout" method="post">
            <button className="flex h-10 w-full items-center gap-3 rounded-xl px-3 text-sm text-muted hover:bg-black/5 hover:text-ink dark:hover:bg-white/5">
              <LogOut className="size-[18px]" aria-hidden /> Se déconnecter
            </button>
          </form>
        </div>
      </aside>

      <div className="min-w-0 pb-24 lg:pb-8">
        <main className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 lg:py-8">{children}</main>
      </div>

      <nav aria-label="Navigation" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        {NAV.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} aria-current={active(href) ? 'page' : undefined} className={cn('flex h-14 flex-col items-center justify-center gap-0.5 text-[10px] font-medium', active(href) ? 'text-brand-600 dark:text-brand-300' : 'text-muted')}>
            <Icon className="size-5" aria-hidden />
            {label.split(' ')[0]}
          </Link>
        ))}
      </nav>
    </div>
  );
}
