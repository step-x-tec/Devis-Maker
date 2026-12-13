import { BarChart3, BookOpen, FileText, HardHat, KeyRound, LayoutDashboard, LayoutTemplate, LifeBuoy, Receipt, Settings, Users, type LucideIcon } from 'lucide-react';

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Téléphone : onglet de la barre du bas (les autres sont dans « Plus »). */
  primary: boolean;
  /** Regroupement dans la barre latérale (ordinateur). */
  group: 'work' | 'library' | 'account';
}

export const NAV_GROUP_LABEL = { work: 'Travail', library: 'Bibliothèque', account: 'Compte' } as const;

/** Ordre de la barre latérale (ordinateur). Sur téléphone : 4 onglets fréquents + « Plus » (pouce, 5 cibles de 44 px et plus). */
export const NAV: readonly NavItem[] = [
  { href: '/dashboard', label: 'Accueil', icon: LayoutDashboard, primary: true, group: 'work' },
  { href: '/devis', label: 'Devis', icon: FileText, primary: true, group: 'work' },
  { href: '/chantiers', label: 'Chantiers', icon: HardHat, primary: true, group: 'work' },
  { href: '/factures', label: 'Factures', icon: Receipt, primary: true, group: 'work' },
  { href: '/rapports', label: 'Rapports', icon: BarChart3, primary: false, group: 'work' },
  { href: '/modeles', label: 'Modèles', icon: LayoutTemplate, primary: false, group: 'library' },
  { href: '/clients', label: 'Clients', icon: Users, primary: false, group: 'library' },
  { href: '/catalogue', label: 'Articles', icon: BookOpen, primary: false, group: 'library' },
  { href: '/support', label: 'Support', icon: LifeBuoy, primary: false, group: 'account' },
  { href: '/licence', label: 'Plan', icon: KeyRound, primary: false, group: 'account' },
  { href: '/reglages', label: 'Réglages', icon: Settings, primary: false, group: 'account' },
];

export const PLAN_LABEL: Record<string, string> = { free: 'Gratuit', starter: 'Starter', pro: 'Pro', enterprise: 'Entreprise' };

export const isActive = (pathname: string, href: string) => pathname === href || pathname.startsWith(href + '/');
