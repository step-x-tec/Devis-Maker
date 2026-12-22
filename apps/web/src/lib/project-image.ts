import { PROJECT_IMAGE_ATTEMPTS, PROJECT_IMAGE_MAX_FILE_BYTES, PROJECT_IMAGE_TYPES, fitWithin, isSafeProjectImage } from '@devispro/core';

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

/**
 * Réduit une photo (PNG/JPEG/WebP) et la convertit en data-URL JPEG qui tient dans la limite de la base.
 * La conversion par canvas produit une image « propre » : métadonnées (position GPS comprise) et contenu actif supprimés.
 * Le SVG est refusé : il peut contenir du script. Les essais vont de la meilleure qualité à la plus légère.
 */
export async function prepareProjectImage(file: File): Promise<string> {
  if (!(PROJECT_IMAGE_TYPES as readonly string[]).includes(file.type)) throw new Error('Format non accepté : utilisez une photo PNG, JPEG ou WebP.');
  if (file.size > PROJECT_IMAGE_MAX_FILE_BYTES) throw new Error('Photo trop lourde (12 Mo maximum).');
  const img = await load(file);
  for (const [edge, mime, quality] of PROJECT_IMAGE_ATTEMPTS) {
    const { width, height } = fitWithin(img.naturalWidth, img.naturalHeight, edge);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error("Impossible de traiter l'image sur cet appareil.");
    ctx.fillStyle = '#ffffff'; // JPEG n'a pas de transparence : fond blanc
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    const url = canvas.toDataURL(mime, quality);
    if (isSafeProjectImage(url)) return url;
  }
  throw new Error('Photo trop complexe : choisissez une photo moins détaillée.');
}
