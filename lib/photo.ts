import { nearestColor } from "./colors";
import { ampliar, detectar, LADO, limpiar } from "./detector";
import { backgroundMask } from "./fondo";
import { adivinarTipo } from "./tipo";
import type { Category } from "./types";

const SIZE = 900;

async function isHeic(f: File) {
  const h = new TextDecoder("latin1").decode(await f.slice(4, 12).arrayBuffer());
  return /^ftyp(hei|hev|mif1|msf1)/.test(h);
}

async function decode(file: File): Promise<ImageBitmap> {
  // Reducir al decodificar evita trabar el equipo con fotos enormes.
  const options: ImageBitmapOptions | undefined = file.size > 12_000_000 ? { resizeWidth: SIZE, resizeQuality: "medium" } : undefined;
  try { return await createImageBitmap(file, options); } catch (e) {
    if (!(await isHeic(file))) throw e;
    // Formato de celular (HEIC/HEIF): el conversor va incluido, funciona sin internet.
    const { heicTo } = await import("heic-to");
    return createImageBitmap(await heicTo({ blob: file, type: "image/jpeg", quality: 0.9 }));
  }
}

/** Reduce la foto (para que entren miles) y detecta el color del centro. */
export async function processPhoto(file: File): Promise<{ photo: Blob; color: string }> {
  let bmp: ImageBitmap;
  try { bmp = await decode(file); } catch { throw new Error("No se pudo leer esa imagen. Prueba con una foto JPG, PNG o HEIC."); }
  const k = Math.min(1, SIZE / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const x = c.getContext("2d")!;
  x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  const w = Math.max(1, Math.floor(c.width * 0.36)), h = Math.max(1, Math.floor(c.height * 0.36));
  const px = x.getImageData(Math.floor((c.width - w) / 2), Math.floor((c.height - h) / 2), w, h).data;
  const votes: Record<string, number> = {};
  for (let i = 0; i < px.length; i += 28) { const n = nearestColor(px[i], px[i + 1], px[i + 2]); votes[n] = (votes[n] ?? 0) + 1; }
  const color = Object.entries(votes).sort((a, b) => b[1] - a[1])[0][0];
  const photo = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("No se pudo guardar la foto"))), "image/jpeg", 0.85));
  return { photo, color };
}

/**
 * Qué tan "prenda" es cada punto de la foto. El detector reconoce la prenda sobre cualquier fondo; si el
 * fondo es liso y ambos coinciden, se usa el recorte por color, que sigue mejor el borde.
 */
async function silueta(c: HTMLCanvasElement, px: Uint8ClampedArray, w: number, h: number): Promise<{ mask: Float32Array | null; category: Category | null }> {
  const liso = backgroundMask(px, w, h), cruda = await detectar(c), limpia = cruda && limpiar(cruda);
  const forma = limpia && ampliar(limpia, w, h);
  const category = limpia && adivinarTipo(limpia, w, h, LADO);
  if (!liso) return { mask: forma, category };
  if (forma) {
    let ambos = 0, alguno = 0;
    for (let i = 0; i < forma.length; i++) { const a = forma[i] > 0.5, b = !liso[i]; if (a && b) ambos++; if (a || b) alguno++; }
    if (ambos / alguno < 0.97) return { mask: forma, category };
    return { mask: forma.map((v, i) => (v > 0 && !liso[i] ? 1 : 0)), category }; // lo que está lejos de la prenda se descarta
  }
  return { mask: Float32Array.from(liso, (v) => 1 - v), category };
}

/** Deja la prenda sobre blanco y centrada. Devuelve null si no se distingue la prenda. */
export async function removeBackground(photo: Blob): Promise<{ photo: Blob; color: string; category: Category | null } | null> {
  const bmp = await createImageBitmap(photo), w = bmp.width, h = bmp.height;
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d", { willReadFrequently: true })!;
  x.drawImage(bmp, 0, 0); bmp.close();
  const img = x.getImageData(0, 0, w, h), px = img.data, { mask, category } = await silueta(c, px, w, h);
  if (!mask) return null;
  const votes: Record<string, number> = {};
  let x0 = w, x1 = 0, y0 = h, y1 = 0;
  for (let i = 0; i < mask.length; i++) {
    const cx = i % w, cy = (i / w) | 0;
    if (mask[i] > 0.5) {
      if (cx < x0) x0 = cx; if (cx > x1) x1 = cx; if (cy < y0) y0 = cy; if (cy > y1) y1 = cy;
      if (i % 7 === 0) { const n = nearestColor(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]); votes[n] = (votes[n] ?? 0) + 1; }
    }
    // Borde suave: promedio de los vecinos, sin crecer hacia el fondo.
    let bg = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const a = cx + dx, b = cy + dy; if (a >= 0 && b >= 0 && a < w && b < h) { bg += mask[b * w + a]; n++; } }
    px[i * 4 + 3] = Math.round(255 * Math.min(mask[i], bg / n));
  }
  x.putImageData(img, 0, 0);
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1, pad = Math.round(Math.max(cw, ch) * 0.07);
  const o = document.createElement("canvas");
  // Proporción 4:5, la misma de las tarjetas, para que no se corte.
  o.width = Math.round(Math.max(cw + pad * 2, (ch + pad * 2) * 0.8)); o.height = Math.round(o.width / 0.8);
  const y = o.getContext("2d")!;
  y.fillStyle = "#fff"; y.fillRect(0, 0, o.width, o.height);
  y.drawImage(c, x0, y0, cw, ch, Math.round((o.width - cw) / 2), Math.round((o.height - ch) / 2), cw, ch);
  const out = await new Promise<Blob | null>((ok) => o.toBlob(ok, "image/jpeg", 0.88));
  return out && { photo: out, color: Object.entries(votes).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "Gris", category };
}

/** ¿La foto ya está sobre blanco? Sirve para no recortarla otra vez. */
export async function onWhite(photo: Blob): Promise<boolean> {
  const bmp = await createImageBitmap(photo), n = 60, c = document.createElement("canvas"); c.width = c.height = n;
  const x = c.getContext("2d")!; x.drawImage(bmp, 0, 0, n, n); bmp.close();
  const px = x.getImageData(0, 0, n, n).data;
  for (let i = 0; i < n * n; i++) { const a = i % n, b = (i / n) | 0; if ((a === 0 || b === 0 || a === n - 1 || b === n - 1) && Math.min(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]) < 250) return false; }
  return true;
}

export async function rotate(photo: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(photo), c = document.createElement("canvas");
  c.width = bmp.height; c.height = bmp.width;
  const x = c.getContext("2d")!;
  x.translate(c.width, 0); x.rotate(Math.PI / 2); x.drawImage(bmp, 0, 0); bmp.close();
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("No se pudo girar la foto"))), "image/jpeg", 0.9));
}
