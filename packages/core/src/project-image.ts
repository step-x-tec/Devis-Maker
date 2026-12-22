/**
 * Photo unique du chantier (migration 0020).
 * Même principe que le logo de l'entreprise : image réduite dans le navigateur, stockée en data-URL
 * PNG/JPEG/WebP (jamais SVG). Les bornes ci-dessous DOIVENT rester identiques à la contrainte SQL
 * de `project_images.image` (`supabase/migrations/0020_project_image.sql`).
 */
export const PROJECT_IMAGE_DATA_URL = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
export const PROJECT_IMAGE_MAX_CHARS = 300_000; // ≈ 225 Ko d'image
export const PROJECT_IMAGE_MAX_EDGE = 1280; // côté maximal en pixels après réduction dans le navigateur
export const PROJECT_IMAGE_MAX_FILE_BYTES = 12 * 1024 * 1024; // une photo de téléphone pèse rarement plus
export const PROJECT_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;

export const isSafeProjectImage = (v: unknown): v is string =>
  typeof v === 'string' && v.length <= PROJECT_IMAGE_MAX_CHARS && PROJECT_IMAGE_DATA_URL.test(v);

/** Réductions successives essayées (côté max, type, qualité) jusqu'à tenir dans la limite. */
export const PROJECT_IMAGE_ATTEMPTS: ReadonlyArray<readonly [edge: number, type: 'image/jpeg', quality: number]> = [
  [PROJECT_IMAGE_MAX_EDGE, 'image/jpeg', 0.8],
  [1024, 'image/jpeg', 0.72],
  [800, 'image/jpeg', 0.65],
  [640, 'image/jpeg', 0.55],
];

/** Dimensions après réduction : le plus grand côté ne dépasse pas `maxEdge`, jamais d'agrandissement. */
export function fitWithin(width: number, height: number, maxEdge: number): { width: number; height: number } {
  if (!(width > 0) || !(height > 0)) return { width: 1, height: 1 };
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}
