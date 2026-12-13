/**
 * Kompresja zdjęć w przeglądarce: dłuższy bok do 1200 px (JPEG ~0.8) oraz miniatura 300 px.
 * Używa createImageBitmap (z uwzględnieniem orientacji EXIF) i canvas.
 */

export const MAX_SIZE = 1200;
export const THUMB_SIZE = 300;

/** Oblicza wymiary po przeskalowaniu, zachowując proporcje. Nie powiększa małych zdjęć. */
export function fitSize(w: number, h: number, max: number): { width: number; height: number } {
  if (w <= max && h <= max) return { width: w, height: h };
  const scale = max / Math.max(w, h);
  return { width: Math.round(w * scale), height: Math.round(h * scale) };
}

async function loadBitmap(file: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return await createImageBitmap(file);
  }
}

function drawToBlob(bitmap: ImageBitmap, max: number, quality: number): Promise<Blob> {
  const { width, height } = fitSize(bitmap.width, bitmap.height, max);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Brak obsługi canvas');
  ctx.drawImage(bitmap, 0, 0, width, height);
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Nie udało się zapisać obrazu'))), 'image/jpeg', quality);
  });
}

export async function compressImage(file: Blob): Promise<{ blob: Blob; thumb: Blob }> {
  const bitmap = await loadBitmap(file);
  try {
    const blob = await drawToBlob(bitmap, MAX_SIZE, 0.8);
    const thumb = await drawToBlob(bitmap, THUMB_SIZE, 0.7);
    return { blob, thumb };
  } finally {
    bitmap.close();
  }
}

/** Logo do dokumentów: PNG (zachowuje przezroczystość), dłuższy bok do 400 px. */
export async function prepareLogo(file: Blob): Promise<Blob> {
  const bitmap = await loadBitmap(file);
  try {
    const { width, height } = fitSize(bitmap.width, bitmap.height, 400);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Brak obsługi canvas');
    ctx.drawImage(bitmap, 0, 0, width, height);
    return await new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Nie udało się zapisać logo'))), 'image/png'));
  } finally {
    bitmap.close();
  }
}
