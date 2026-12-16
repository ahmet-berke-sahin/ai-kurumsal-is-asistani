/**
 * Tarayıcıda görsel küçültme (yalnızca istemci). Sunucuya küçük bir data URL gider;
 * sunucu biçim ve boyutu ayrıca doğrular.
 */

export const ACCEPTED_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];
export const MAX_IMAGE_INPUT_BYTES = 8 * 1024 * 1024;

/**
 * Görseli `size`×`size` kareye dönüştürür.
 * - "cover": ortadan kare kırpar (profil fotoğrafı).
 * - "contain": görselin tamamını şeffaf zemine sığdırır (logo; kırpılmaz).
 */
export async function toSquareDataUrl(file: File, size: number, fit: "cover" | "contain" = "cover"): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Görsel işlenemedi.");
  if (fit === "cover") {
    const side = Math.min(bitmap.width, bitmap.height);
    ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
  } else {
    const scale = Math.min(size / bitmap.width, size / bitmap.height);
    const w = bitmap.width * scale;
    const h = bitmap.height * scale;
    ctx.drawImage(bitmap, (size - w) / 2, (size - h) / 2, w, h);
  }
  bitmap.close();
  const webp = canvas.toDataURL("image/webp", 0.85);
  // WebP desteklemeyen tarayıcılarda PNG (şeffaflık korunur) veya JPEG.
  if (webp.startsWith("data:image/webp")) return webp;
  return fit === "contain" ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.85);
}
