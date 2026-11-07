/** Phone cameras produce 4-12 MB photos. Shrink them in the browser so uploads are fast and stay under the 8 MB limit. */
export const MAX_SIDE = 1600;
const SKIP_UNDER = 1_000_000;   // small files are sent untouched

export function targetSize(w: number, h: number, max = MAX_SIDE): { w: number; h: number } {
  const longest = Math.max(w, h);
  if (longest <= max) return { w, h };
  const s = max / longest;
  return { w: Math.round(w * s), h: Math.round(h * s) };
}

export async function prepareImage(file: File): Promise<File> {
  if (file.size < SKIP_UNDER || typeof createImageBitmap === "undefined") return file;
  try {
    // imageOrientation applies the EXIF rotation, so sideways phone photos come out upright
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const { w, h } = targetSize(bmp.width, bmp.height);
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const blob: Blob | null = await new Promise((res) => canvas.toBlob(res, "image/jpeg", 0.85));
    if (!blob || blob.size >= file.size) return file;
    const name = file.name.replace(/\.[^.]+$/, "") || "photo";
    return new File([blob], `${name}.jpg`, { type: "image/jpeg" });
  } catch {
    return file;   // anything odd: fall back to the original
  }
}
