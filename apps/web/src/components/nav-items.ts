import { BookOpen, FileText, HardHat, KeyRound, LayoutDashboard, LayoutTemplate, LifeBuoy, Receipt, Settings, Users, type LucideIcon } from 'lucide-react';

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Téléphone : onglet de la barre du bas (les autres sont dans « Plus »). */
  primary: boolean;
}

/** Ordre de la barre latérale (ordinateur). Sur téléphone : 4 onglets fréquents + « Plus » (pouce, 5 cibles de 44 px et plus). */
export const NAV: readonly NavItem[] = [
  { href: '/dashboard', label: 'Accueil', icon: LayoutDashboard, primary: true },
  { href: '/devis', label: 'Devis', icon: FileText, primary: true },
  { href: '/chantiers', label: 'Chantiers', icon: HardHat, primary: true },
  { href: '/factures', label: 'Factures', icon: Receipt, primary: true },
  { href: '/modeles', label: 'Modèles', icon: LayoutTemplate, primary: false },
  { href: '/clients', label: 'Clients', icon: Users, primary: false },
  { href: '/catalogue', label: 'Articles', icon: BookOpen, primary: false },
  { href: '/support', label: 'Support', icon: LifeBuoy, primary: false },
  { href: '/licence', label: 'Plan', icon: KeyRound, primary: false },
  { href: '/reglages', label: 'Réglages', icon: Settings, primary: false },
];

export const PLAN_LABEL: Record<string, string> = { free: 'Gratuit', starter: 'Starter', pro: 'Pro', enterprise: 'Entreprise' };

export const isActive = (pathname: string, href: string) => pathname === href || pathname.startsWith(href + '/');
