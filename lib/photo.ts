import { nearestColor } from "./colors";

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
