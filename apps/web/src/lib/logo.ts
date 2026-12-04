import { LOGO_MAX_CHARS, LOGO_MAX_EDGE, isSafeLogo } from '@devispro/core';

const ACCEPTED = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_FILE_BYTES = 8 * 1024 * 1024;

function load(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Cette image n'a pas pu être lue."));
    };
    img.src = url;
  });
}

function draw(img: HTMLImageElement, edge: number, mime: 'image/png' | 'image/jpeg', quality?: number): string {
  const scale = Math.min(1, edge / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error("Impossible de traiter l'image sur cet appareil.");
  if (mime === 'image/jpeg') {
    ctx.fillStyle = '#ffffff'; // JPEG n'a pas de transparence : fond blanc
    ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL(mime, quality);
}

/**
 * Réduit un logo (PNG/JPEG/WebP) à 480 px maximum et le convertit en data-URL ≤ 190 Ko.
 * PNG d'abord (garde la transparence) ; si trop lourd, JPEG, puis plus petit. Le SVG est refusé : il peut contenir du script.
 * La conversion par canvas produit toujours une image « propre » (métadonnées et contenu actif supprimés).
 */
export async function prepareLogo(file: File): Promise<string> {
  if (!ACCEPTED.includes(file.type)) throw new Error('Format non accepté : utilisez une image PNG, JPEG ou WebP.');
  if (file.size > MAX_FILE_BYTES) throw new Error('Image trop lourde (8 Mo maximum).');
  const img = await load(file);
  const attempts: Array<[number, 'image/png' | 'image/jpeg', number?]> = [
    [LOGO_MAX_EDGE, 'image/png'],
    [LOGO_MAX_EDGE, 'image/jpeg', 0.88],
    [320, 'image/jpeg', 0.8],
    [220, 'image/jpeg', 0.7],
  ];
  for (const [edge, mime, q] of attempts) {
    const url = draw(img, edge, mime, q);
    if (url.length <= LOGO_MAX_CHARS && isSafeLogo(url)) return url;
  }
  throw new Error('Image trop complexe : choisissez un logo plus simple.');
}
