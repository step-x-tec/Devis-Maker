/** Normalisation commune : minuscules, sans accents, ligatures dépliées, ponctuation d'apostrophe unifiée. */
export function normalize(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/œ/gi, 'oe')
    .replace(/æ/gi, 'ae')
    .toLowerCase()
    .replace(/[’‘`']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Suites de chiffres d'un texte, triées : « 2,5 mm² » et « 2.5 mm² » donnent la même chose. */
export function digitRuns(input: string): string[] {
  return (input.match(/\d+/g) ?? []).slice().sort();
}

export function sameDigits(a: string, b: string): boolean {
  const x = digitRuns(a);
  const y = digitRuns(b);
  return x.length === y.length && x.every((v, i) => v === y[i]);
}

/** Clé de la « mémoire de traduction » : une même désignation + unité se traduit toujours pareil. */
export function memoryKey(label: string, unit: string): string {
  return `${normalize(label)}|${normalize(unit)}`;
}

export async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export interface TranslationSource {
  title: string;
  notes: string | null;
  items: Array<{ id: string; label: string; unit: string }>;
}

/**
 * Empreinte du texte source. Les quantités et les prix n'en font PAS partie :
 * changer un prix ne rend pas une traduction périmée, changer une désignation si.
 */
export async function sourceHash(src: TranslationSource): Promise<string> {
  const canonical = JSON.stringify([
    src.title.trim(),
    (src.notes ?? '').trim(),
    src.items.map((i) => [i.label.trim(), i.unit.trim()]),
  ]);
  return sha256Hex(canonical);
}
