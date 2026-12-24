import {
  Ban,
  BadgeCheck,
  CalendarClock,
  CheckCheck,
  CircleCheck,
  CircleDollarSign,
  CircleX,
  Clock,
  Cloud,
  CloudLightning,
  CloudRain,
  Ellipsis,
  FileCheck2,
  FilePen,
  Flag,
  Hammer,
  Hourglass,
  Inbox,
  Link2Off,
  CirclePause,
  Play,
  Send,
  Sun,
  TriangleAlert,
  HardHat,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import type { AmendmentStatus, ComponentKind, InvoiceState, ProformaStatus, ProjectStatus, QuoteStatus, SnagStatus, ThreadStatus, Weather } from '@devispro/core';

/**
 * Icônes des états et des natures, au même endroit que leurs couleurs : un état = toujours la même icône, partout.
 * (L'icône double la couleur : l'état se lit aussi sans distinguer les teintes.)
 * Règle générale des icônes : voir « Icônes » dans CLAUDE.md.
 */
export const QUOTE_STATUS_ICON: Record<QuoteStatus, LucideIcon> = {
  draft: FilePen,
  sent: Send,
  accepted: CircleCheck,
  rejected: CircleX,
  expired: Clock,
};

export const PROJECT_STATUS_ICON: Record<ProjectStatus, LucideIcon> = { active: Play, paused: CirclePause, done: Flag };

export const INVOICE_STATE_ICON: Record<InvoiceState, LucideIcon> = {
  planned: CalendarClock,
  void: Ban,
  unpaid: CircleDollarSign,
  partial: Hourglass,
  paid: BadgeCheck,
  overdue: TriangleAlert,
};

export const PROFORMA_STATUS_ICON: Record<ProformaStatus, LucideIcon> = { draft: FilePen, issued: FileCheck2, converted: CheckCheck, void: Ban };

/** Avenant au devis : brouillon → accepté (accord du client marqué à la main) ; refusé ; annulé. */
export const AMENDMENT_STATUS_ICON: Record<AmendmentStatus, LucideIcon> = { draft: FilePen, accepted: CircleCheck, rejected: CircleX, void: Ban };

export const PRICE_REQUEST_STATE_ICON: Record<'open' | 'expired' | 'submitted' | 'applied' | 'revoked', LucideIcon> = {
  open: Hourglass,
  expired: Clock,
  submitted: Inbox,
  applied: CheckCheck,
  revoked: Link2Off,
};

export const THREAD_STATUS_ICON: Record<ThreadStatus, LucideIcon> = { open: Inbox, pending: Hourglass, closed: CheckCheck };

/** Nature d'une dépense ou d'une composante de prix. */
export const KIND_ICON: Record<ComponentKind, LucideIcon> = { material: Hammer, labor: HardHat, equipment: Wrench, other: Ellipsis };

/** Journal de chantier : météo, et état d'une réserve (à reprendre / levée). */
export const WEATHER_ICON: Record<Weather, LucideIcon> = { sun: Sun, cloud: Cloud, rain: CloudRain, storm: CloudLightning };
export const SNAG_STATUS_ICON: Record<SnagStatus, LucideIcon> = { open: TriangleAlert, resolved: CircleCheck };
