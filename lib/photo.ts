import { nearestColor } from "./colors";
import type { Recorte } from "./avatar";
import { ampliar, detectar, LADO, limpiar } from "./detector";
import { backgroundMask, cleanEdge, despill, dropSpecks } from "./fondo";
import { adivinarTipo, enderezarPantalon, girar } from "./tipo";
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
async function silueta(c: HTMLCanvasElement, px: Uint8ClampedArray, w: number, h: number): Promise<{ mask: Float32Array | null; category: Category | null; turns: number }> {
  const liso = backgroundMask(px, w, h), cruda = await detectar(c), limpia = cruda && limpiar(cruda);
  const forma = limpia && ampliar(limpia, w, h);
  let category = limpia && adivinarTipo(limpia, w, h, LADO), turns = 0;
  // Un pantalón fotografiado de cabeza o echado también se reconoce, y la foto se guarda derecha.
  if (limpia) {
    const p = enderezarPantalon({ f: limpia, w: LADO, h: LADO });
    if (p.giro && p.piernas > 0.6) {
      let v = { f: limpia as ArrayLike<number>, w: LADO, h: LADO }; for (let i = 0; i < p.giro; i++) v = girar(v);
      const t = adivinarTipo(v.f as Float32Array, p.giro % 2 ? h : w, p.giro % 2 ? w : h, LADO);
      if (t === "Pantalones" || t === "Shorts") { category = t; turns = p.giro; }
    }
  }
  if (!liso) { if (forma) cleanEdge(px, forma, w, h); return { mask: forma, category, turns }; }
  if (forma) {
    let ambos = 0, alguno = 0;
    for (let i = 0; i < forma.length; i++) { const a = forma[i] > 0.5, b = !liso[i]; if (a && b) ambos++; if (a || b) alguno++; }
    if (ambos / alguno < 0.97) { cleanEdge(px, forma, w, h); return { mask: forma, category, turns }; }
    return { mask: forma.map((v, i) => (v > 0 && !liso[i] ? 1 : 0)), category, turns }; // lo que está lejos de la prenda se descarta
  }
  return { mask: Float32Array.from(liso, (v) => 1 - v), category, turns };
}

/** Deja la prenda sobre blanco y centrada. Devuelve null si no se distingue la prenda. */
export async function removeBackground(photo: Blob): Promise<{ photo: Blob; color: string; category: Category | null } | null> {
  const bmp = await createImageBitmap(photo), w = bmp.width, h = bmp.height;
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d", { willReadFrequently: true })!;
  x.drawImage(bmp, 0, 0); bmp.close();
  const img = x.getImageData(0, 0, w, h), px = img.data, { mask, category, turns } = await silueta(c, px, w, h);
  if (!mask) return null;
  dropSpecks(mask, w); despill(px, mask, w, h);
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
  let out = await new Promise<Blob | null>((ok) => o.toBlob(ok, "image/jpeg", 0.88));
  for (let i = 0; out && i < turns; i++) out = await rotate(out);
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

/** Marca el blanco de alrededor de una prenda ya recortada, y los huecos cerrados (entre manga y cuerpo). */
export function whiteAround(px: Uint8ClampedArray, w: number, h: number): Uint8Array {
  const min = (i: number) => Math.min(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]), zone = new Uint8Array(w * h), seen = new Uint8Array(w * h);
  const grow = (seeds: number[], limit: number) => { const all: number[] = [], stack = seeds.filter((i) => !seen[i] && min(i) >= limit); stack.forEach((i) => { seen[i] = 1; }); while (stack.length) { const i = stack.pop()!, x = i % w; all.push(i); for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < seen.length && !seen[j] && min(j) >= limit) { seen[j] = 1; stack.push(j); } } return all; };
  const edge: number[] = [];
  for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) edge.push(y * w, y * w + w - 1);
  for (const i of grow(edge, 249)) zone[i] = 1;
  for (let i = 0; i < seen.length; i++) if (!seen[i] && min(i) >= 254) { const hole = grow([i], 254); if (hole.length > w * h * 0.004) for (const j of hole) zone[j] = 1; }
  return zone;
}

const cuts = new Map<string, Promise<Recorte | null>>();
/** La prenda sola, con fondo transparente y sin márgenes, para ponérsela al avatar. */
export function cutout(photo: Blob, id: string): Promise<Recorte | null> {
  // Al recargar la lista la foto es otro objeto con el mismo contenido: se reconoce por la prenda y su tamaño.
  const key = `${id}:${photo.size}`; let p = cuts.get(key);
  if (!p) { cuts.set(key, (p = cut(photo).catch(() => null))); if (cuts.size > 30) cuts.delete(cuts.keys().next().value!); }
  return p;
}
async function cut(photo: Blob, trim = true): Promise<Recorte | null> {
  const white = await onWhite(photo), bmp = await createImageBitmap(photo), k = Math.min(1, 800 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const x = c.getContext("2d", { willReadFrequently: true })!; x.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  const w = c.width, h = c.height, img = x.getImageData(0, 0, w, h), px = img.data;
  let mask: Float32Array | null;
  if (white) {
    const z = whiteAround(px, w, h); mask = new Float32Array(w * h);
    // El borde de la foto mezcla prenda y blanco: se recorta un punto y se suaviza el siguiente.
    const at = (i: number, d: number) => z[i - d] || z[i + d] || z[i - d * w] || z[i + d * w];
    const raw = new Float32Array(w * h);
    for (let i = 0; i < z.length; i++) if (!z[i]) raw[i] = at(i, 1) ? 0 : 1;
    cleanEdge(px, raw, w, h);
    // Promedio de 3 × 3 para que el borde no salga dentado.
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; mask[i] = (raw[i - w - 1] + raw[i - w] + raw[i - w + 1] + raw[i - 1] + raw[i] + raw[i + 1] + raw[i + w - 1] + raw[i + w] + raw[i + w + 1]) / 9; }
  } else mask = (await silueta(c, px, w, h)).mask;
  if (!mask) return null;
  if (trim) { dropSpecks(mask, w); despill(px, mask, w, h); }
  let x0 = w, x1 = -1, y0 = h, y1 = -1;
  for (let i = 0; i < mask.length; i++) { px[i * 4 + 3] = Math.round(mask[i] * 255); if (mask[i] > 0.5) { const a = i % w, b = (i / w) | 0; x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); } }
  if (x1 < x0) return null;
  if (!trim) { x0 = 0; y0 = 0; x1 = w - 1; y1 = h - 1; }
  x.putImageData(img, 0, 0);
  const o = document.createElement("canvas"); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1;
  const y = o.getContext("2d", { willReadFrequently: true })!; y.drawImage(c, -x0, -y0);
  const d = y.getImageData(0, 0, o.width, o.height).data, alfa = new Uint8ClampedArray(o.width * o.height);
  for (let i = 0; i < alfa.length; i++) alfa[i] = d[i * 4 + 3];
  return { img: o, alfa };
}
/** Retrato sin fondo y del mismo tamaño, para elegir la cara. */
export const portrait = (photo: Blob) => cut(photo, false).catch(() => null);
