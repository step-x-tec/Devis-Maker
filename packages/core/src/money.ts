const cache = new Map<string, Intl.NumberFormat>();

/** Les devises XOF/XAF n'ont pas de décimales ; les autres en gardent 2. */
export function formatMoney(amount: number, currency: string = 'XOF', locale: string = 'fr-FR'): string {
  const noDecimals = currency === 'XOF' || currency === 'XAF';
  const key = `${locale}:${currency}:${noDecimals}`;
  let fmt = cache.get(key);
  if (!fmt) {
    fmt = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: noDecimals ? 0 : 2,
      maximumFractionDigits: noDecimals ? 0 : 2,
    });
    cache.set(key, fmt);
  }
  return fmt.format(amount);
}

/** Montant découpé pour l'affichage : le nombre en grand, la devise en petit. `unitFirst` : devise avant le nombre (€, $…). */
export function splitMoney(amount: number, currency: string = 'XOF', locale: string = 'fr-FR'): { value: string; unit: string; unitFirst: boolean } {
  const full = formatMoney(amount, currency, locale);
  const m = /^(\D*?)\s*(-?[\d\s\u00A0\u202F.,]*\d)\s*(\D*)$/.exec(full);
  if (!m) return { value: full, unit: '', unitFirst: false };
  const before = m[1]!.trim();
  const after = m[3]!.trim();
  return { value: (m[2] ?? '').trim(), unit: before || after, unitFirst: before !== '' && after === '' };
}

export function formatDate(value: string | Date | null | undefined, locale: string = 'fr-FR'): string {
  if (!value) return '—';
  const d = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short', year: 'numeric' }).format(d);
}

export function formatRelative(value: string | Date): string {
  const d = typeof value === 'string' ? new Date(value) : value;
  const diff = Math.round((d.getTime() - Date.now()) / 1000);
  const rtf = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' });
  const abs = Math.abs(diff);
  if (abs < 60) return rtf.format(diff, 'second');
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
  return rtf.format(Math.round(diff / 86400), 'day');
}
