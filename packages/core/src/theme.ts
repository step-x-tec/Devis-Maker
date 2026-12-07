/** Préférence d'apparence : « auto » suit le réglage de l'appareil. Stockée dans un cookie (lisible côté serveur : aucun flash au chargement). */
export const THEME_COOKIE = 'dp_theme';
export const THEMES = ['auto', 'light', 'dark'] as const;
export type ThemePref = (typeof THEMES)[number];

/** Toute valeur inconnue ou absente retombe sur « auto » (le cookie peut être modifié à la main). */
export function parseTheme(value: string | null | undefined): ThemePref {
  return value === 'light' || value === 'dark' ? value : 'auto';
}

/** Couleur de la barre d'état du navigateur pour un thème forcé ; `null` = laisser le système décider (media queries). */
export function themeColorFor(pref: ThemePref): string | null {
  return pref === 'dark' ? '#0b1020' : pref === 'light' ? '#ea580c' : null;
}
