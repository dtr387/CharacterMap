/**
 * Client-side picture processing (spec, Persistence): downscale to fit within
 * 512×512, re-encode as JPEG quality 0.85 — or PNG when the source image has
 * an alpha channel — and return a self-contained data URI.
 */

const MAX_DIMENSION = 512;
const JPEG_QUALITY = 0.85;

export async function processPictureFile(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    const scale = Math.min(1, MAX_DIMENSION / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not available in this browser.');
    ctx.drawImage(image, 0, 0, width, height);

    // JPEG sources can never carry alpha; skip the pixel scan for those.
    const hasAlpha = file.type === 'image/jpeg' ? false : canvasHasAlpha(ctx, width, height);
    return hasAlpha ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', JPEG_QUALITY);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not read that file as an image.'));
    image.src = url;
  });
}

function canvasHasAlpha(ctx: CanvasRenderingContext2D, width: number, height: number): boolean {
  const data = ctx.getImageData(0, 0, width, height).data;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] !== 255) return true;
  }
  return false;
}
