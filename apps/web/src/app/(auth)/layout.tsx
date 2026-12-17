import { Banknote, Building2, Calculator, ClipboardList, CloudOff, FileText, Hammer, HardHat, Layers, PencilRuler, Receipt, Ruler, Wrench } from 'lucide-react';
import { IconBackdrop, LogoMark } from '@devispro/ui';
import { APP_NAME } from '@devispro/core';

const BACKDROP = [HardHat, Ruler, Hammer, Calculator, FileText, Receipt, Building2, PencilRuler, Wrench, Banknote, Layers, ClipboardList];

const POINTS = [
  { icon: FileText, text: 'Devis, pro forma et factures prêts à imprimer' },
  { icon: HardHat, text: 'Avancement du chantier, ligne par ligne' },
  { icon: CloudOff, text: 'Continue de fonctionner sans connexion' },
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)]">
      {/* Panneau de marque (ordinateur) : la signature du produit avant même la connexion */}
      <aside className="slab no-print relative isolate hidden flex-col justify-between overflow-hidden lg:flex">
        <IconBackdrop icons={BACKDROP} />
        <div aria-hidden className="hazard h-2" />
        <div className="px-14 py-12">
          <div className="flex items-center gap-3">
            <LogoMark className="size-11" />
            <p className="text-xl font-bold tracking-tight">{APP_NAME}</p>
          </div>
          <h2 className="mt-16 max-w-md text-[2.5rem] font-bold leading-[1.1] tracking-[-0.03em]">Du devis à l’encaissement, sans quitter le chantier.</h2>
          <ul className="mt-10 space-y-4">
            {POINTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-slab-muted">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-slab-line bg-white/[0.04] text-brand-300">
                  <Icon className="size-[18px]" aria-hidden />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <div className="px-14 pb-10">
          <p className="mb-3 text-xs text-slab-muted">Un produit de</p>
          {/* Le logo garde son fond blanc : ses lettres marine ne se liraient pas sur la dalle */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/step-x.webp" alt="S.T.E.P-X, Smart Technologies & Engineering Projects" width={560} height={468} className="h-auto w-44 rounded-lg bg-white p-2" />
          <p className="mt-3 text-xs text-slab-muted">© STEP-X Technologies</p>
        </div>
      </aside>

      <main className="relative isolate mx-auto grid min-h-dvh w-full max-w-md content-center gap-6 overflow-hidden px-4 py-10 lg:max-w-none lg:px-12">
        <IconBackdrop icons={BACKDROP} cols={5} className="text-ink lg:hidden" />
        <div className="mx-auto w-full max-w-md space-y-6">
          <div className="flex items-center gap-3 lg:hidden">
            <LogoMark className="size-11" />
            <div className="leading-tight">
              <p className="text-xl font-bold tracking-tight">{APP_NAME}</p>
              <p className="text-[13px] text-muted">Devis, chantiers et factures du BTP</p>
            </div>
          </div>
          <div className="rounded-xl border border-line bg-surface p-5 shadow-md sm:p-7">{children}</div>
          <p className="text-center text-xs text-muted lg:hidden">© STEP-X Technologies</p>
        </div>
      </main>
    </div>
  );
}
