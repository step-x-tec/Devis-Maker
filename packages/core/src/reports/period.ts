/** Périodes proposées pour un bilan (dates locales AAAA-MM-JJ, bornes incluses). */
export const PERIOD_IDS = ['month', 'prev_month', 'quarter', 'year', 'all'] as const;
export type PeriodId = (typeof PERIOD_IDS)[number];
export const PERIOD_SHORT_LABEL: Record<PeriodId, string> = {
  month: 'Ce mois',
  prev_month: 'Mois dernier',
  quarter: 'Ce trimestre',
  year: 'Cette année',
  all: 'Tout',
};

export interface Range {
  id: PeriodId;
  from: string | null;
  to: string | null;
  label: string;
}

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const pad = (n: number) => String(n).padStart(2, '0');
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m : 1–12

export function resolvePeriod(id: PeriodId, today: string): Range {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  if (id === 'month') return { id, from: `${y}-${pad(m)}-01`, to: `${y}-${pad(m)}-${pad(lastDay(y, m))}`, label: `${cap(MONTHS[m - 1]!)} ${y}` };
  if (id === 'prev_month') {
    const py = m === 1 ? y - 1 : y;
    const pm = m === 1 ? 12 : m - 1;
    return { id, from: `${py}-${pad(pm)}-01`, to: `${py}-${pad(pm)}-${pad(lastDay(py, pm))}`, label: `${cap(MONTHS[pm - 1]!)} ${py}` };
  }
  if (id === 'quarter') {
    const q = Math.floor((m - 1) / 3);
    const sm = q * 3 + 1;
    const em = sm + 2;
    return { id, from: `${y}-${pad(sm)}-01`, to: `${y}-${pad(em)}-${pad(lastDay(y, em))}`, label: `${q + 1}${q === 0 ? 'er' : 'e'} trimestre ${y}` };
  }
  if (id === 'year') return { id, from: `${y}-01-01`, to: `${y}-12-31`, label: `Année ${y}` };
  return { id, from: null, to: null, label: 'Depuis le début' };
}

/** `date` : AAAA-MM-JJ ou horodatage ISO (seuls les 10 premiers caractères comptent). */
export function inRange(date: string | null | undefined, r: Pick<Range, 'from' | 'to'>): boolean {
  if (!date) return false;
  const d = date.slice(0, 10);
  return (r.from === null || d >= r.from) && (r.to === null || d <= r.to);
}

/** Mois (AAAA-MM) de la période, du plus ancien au plus récent ; « tout » = les 12 derniers mois jusqu'à `today`. */
export function monthsOf(r: Pick<Range, 'from' | 'to'>, today: string): string[] {
  const end = (r.to && r.to < today ? r.to : today).slice(0, 7);
  let start = (r.from ?? '').slice(0, 7);
  if (!start) {
    const y = Number(end.slice(0, 4));
    const m = Number(end.slice(5, 7));
    const t = y * 12 + (m - 1) - 11;
    start = `${Math.floor(t / 12)}-${pad((t % 12) + 1)}`;
  }
  const out: string[] = [];
  let y = Number(start.slice(0, 4));
  let m = Number(start.slice(5, 7));
  while (`${y}-${pad(m)}` <= end && out.length < 36) {
    out.push(`${y}-${pad(m)}`);
    m += 1;
    if (m > 12) (m = 1), (y += 1);
  }
  return out;
}

const SHORT_MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
/** « 2026-12 » → « déc. 26 ». */
export function monthLabel(ym: string): string {
  return `${SHORT_MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(2, 4)}`;
}
