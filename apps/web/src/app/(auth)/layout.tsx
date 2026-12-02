import { Building2 } from 'lucide-react';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-md content-center gap-6 px-4 py-10">
      <div className="flex items-center justify-center gap-2.5">
        <span className="grid size-10 place-items-center rounded-xl bg-brand-600 text-white shadow-sm">
          <Building2 className="size-5" aria-hidden />
        </span>
        <span className="text-xl font-semibold tracking-tight">DevisPro</span>
      </div>
      <div className="rounded-2xl border border-line bg-surface p-5 shadow-sm sm:p-7">{children}</div>
      <p className="text-center text-xs text-muted">© STEP-X Technologies</p>
    </main>
  );
}
