import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-3 px-4 text-center">
      <h1 className="text-2xl font-semibold">Page introuvable</h1>
      <p className="text-sm text-muted">Cette page n'existe pas ou vous n'y avez pas accès.</p>
      <Link href="/dashboard" className="text-sm text-brand-700 hover:underline dark:text-brand-300">
        Retour à l'accueil
      </Link>
    </main>
  );
}
