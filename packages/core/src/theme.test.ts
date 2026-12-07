import { describe, expect, it } from 'vitest';
import { parseTheme, themeColorFor } from './index';

describe('thème', () => {
  it('accepte clair et sombre, tout le reste devient auto', () => {
    expect(parseTheme('light')).toBe('light');
    expect(parseTheme('dark')).toBe('dark');
    for (const v of ['auto', '', 'Dark', 'javascript:1', undefined, null]) expect(parseTheme(v as string | null | undefined)).toBe('auto');
  });
  it('couleur de barre d’état : forcée seulement si le thème est forcé', () => {
    expect(themeColorFor('auto')).toBeNull();
    expect(themeColorFor('dark')).toBe('#151410');
    expect(themeColorFor('light')).toBe('#cf4a0a');
  });
});
