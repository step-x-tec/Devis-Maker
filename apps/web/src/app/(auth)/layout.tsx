import { LogoMark } from '@devispro/ui';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-md content-center gap-6 px-4 py-10">
      <div className="flex items-center gap-3">
        <LogoMark className="size-11" />
        <div className="leading-tight">
          <p className="text-xl font-bold tracking-tight">DevisPro</p>
          <p className="text-[13px] text-muted">Devis, chantiers et factures du BTP</p>
        </div>
      </div>
      <div className="rounded-xl border border-line bg-surface p-5 shadow-sm sm:p-7">{children}</div>
      <p className="text-center text-xs text-muted">© STEP-X Technologies</p>
    </main>
  );
}
