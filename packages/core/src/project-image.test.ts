import { describe, expect, it } from 'vitest';
import { PROJECT_IMAGE_ATTEMPTS, PROJECT_IMAGE_MAX_CHARS, PROJECT_IMAGE_MAX_EDGE, fitWithin, isSafeProjectImage } from './project-image';

const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==';

describe('isSafeProjectImage', () => {
  it('accepte PNG, JPEG et WebP en data-URL', () => {
    expect(isSafeProjectImage(png)).toBe(true);
    expect(isSafeProjectImage('data:image/jpeg;base64,/9j/4AAQ')).toBe(true);
    expect(isSafeProjectImage('data:image/webp;base64,UklGRg==')).toBe(true);
  });
  it('refuse le SVG, les adresses externes et les caractères hors base64', () => {
    expect(isSafeProjectImage('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=')).toBe(false);
    expect(isSafeProjectImage('https://exemple.test/a.png')).toBe(false);
    expect(isSafeProjectImage('data:image/png;base64,AAAA" onerror="x')).toBe(false);
    expect(isSafeProjectImage('data:image/gif;base64,R0lGOD')).toBe(false);
    expect(isSafeProjectImage('')).toBe(false);
    expect(isSafeProjectImage(null)).toBe(false);
  });
  it('refuse une image trop lourde (même limite que la base)', () => {
    const prefix = 'data:image/png;base64,';
    expect(isSafeProjectImage(prefix + 'A'.repeat(PROJECT_IMAGE_MAX_CHARS - prefix.length))).toBe(true);
    expect(isSafeProjectImage(prefix + 'A'.repeat(PROJECT_IMAGE_MAX_CHARS - prefix.length + 1))).toBe(false);
  });
});

describe('fitWithin', () => {
  it('réduit en gardant les proportions', () => {
    expect(fitWithin(4000, 3000, 1280)).toEqual({ width: 1280, height: 960 });
    expect(fitWithin(3000, 4000, 1280)).toEqual({ width: 960, height: 1280 });
  });
  it('n\'agrandit jamais une petite image', () => {
    expect(fitWithin(300, 200, 1280)).toEqual({ width: 300, height: 200 });
  });
  it('reste valide pour des dimensions absurdes', () => {
    expect(fitWithin(0, 0, 1280)).toEqual({ width: 1, height: 1 });
    expect(fitWithin(10000, 1, 1280)).toEqual({ width: 1280, height: 1 });
  });
});

describe('PROJECT_IMAGE_ATTEMPTS', () => {
  it('commence au côté maximal puis ne fait que réduire', () => {
    expect(PROJECT_IMAGE_ATTEMPTS[0]![0]).toBe(PROJECT_IMAGE_MAX_EDGE);
    for (let i = 1; i < PROJECT_IMAGE_ATTEMPTS.length; i++) {
      expect(PROJECT_IMAGE_ATTEMPTS[i]![0]).toBeLessThan(PROJECT_IMAGE_ATTEMPTS[i - 1]![0]);
      expect(PROJECT_IMAGE_ATTEMPTS[i]![2]).toBeLessThan(PROJECT_IMAGE_ATTEMPTS[i - 1]![2]);
    }
  });
});
