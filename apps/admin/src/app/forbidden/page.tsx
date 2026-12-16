import { LogOut } from 'lucide-react';
export default function Forbidden() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-3 px-4 text-center">
      <h1 className="text-2xl font-semibold">Accès refusé</h1>
      <p className="text-sm text-muted">Ce compte n'est pas autorisé à utiliser le back-office.</p>
      <form action="/signout" method="post">
        <button className="inline-flex items-center gap-1.5 text-sm text-brand-700 underline dark:text-brand-300">
          <LogOut className="size-4" aria-hidden />
          Se déconnecter
        </button>
      </form>
    </main>
  );
}
