/** Detecta la prenda en la foto con un modelo que corre en este equipo: la foto no sale de aquí. */
export const LADO = 320;
let worker: Worker | null = null, cuenta = 0, descanso = 0;
const espera = new Map<number, (f: Float32Array | null) => void>();
function cerrar() { worker?.terminate(); worker = null; descanso = Date.now() + 60_000; espera.forEach((f) => f(null)); espera.clear(); }

/** Forma de la prenda de 320 × 320 (0 = fondo, 1 = prenda) o null si no se pudo usar el detector. */
export async function detectar(img: CanvasImageSource): Promise<Float32Array | null> {
  // Si acaba de fallar (sin internet la primera vez), no hace esperar en cada foto.
  if (typeof Worker === "undefined" || Date.now() < descanso) return null;
  const c = document.createElement("canvas"); c.width = c.height = LADO;
  const x = c.getContext("2d", { willReadFrequently: true })!;
  x.imageSmoothingQuality = "high"; x.drawImage(img, 0, 0, LADO, LADO);
  const px = x.getImageData(0, 0, LADO, LADO).data;
  if (!worker) {
    try { worker = new Worker("/detector/trabajador.js"); } catch { cerrar(); return null; }
    worker.onmessage = ({ data }) => { if (data.error) return cerrar(); espera.get(data.id)?.(data.forma); espera.delete(data.id); };
    worker.onerror = cerrar;
  }
  const id = ++cuenta;
  return new Promise((ok) => {
    const t = setTimeout(cerrar, 90_000);
    espera.set(id, (f) => { clearTimeout(t); ok(f); });
    worker!.postMessage({ id, px }, [px.buffer]);
  });
}

/** Limpia manchas sueltas (deja piezas grandes, como un par de zapatos). Null si no hay una prenda clara. */
export function limpiar(forma: Float32Array, n = LADO): Float32Array | null {
  const zona = new Int32Array(n * n), tam = [0];
  for (let s = 0; s < zona.length; s++) {
    if (zona[s] || forma[s] < 0.5) continue;
    const k = tam.length, pila = [s]; zona[s] = k; tam.push(0);
    while (pila.length) {
      const i = pila.pop()!, x = i % n; tam[k]++;
      for (const j of [x > 0 ? i - 1 : -1, x < n - 1 ? i + 1 : -1, i - n, i + n]) if (j >= 0 && j < zona.length && !zona[j] && forma[j] >= 0.5) { zona[j] = k; pila.push(j); }
    }
  }
  const mayor = tam.reduce((a, b) => Math.max(a, b), 0);
  if (mayor < n * n * 0.03 || mayor > n * n * 0.97) return null;
  const sale = new Float32Array(n * n);
  for (let i = 0; i < sale.length; i++) {
    let ok = tam[zona[i]] >= mayor * 0.12;
    // Conserva el borde suave alrededor de las piezas que se quedan.
    if (!ok) for (const j of [i - 1, i + 1, i - n, i + n]) if (j >= 0 && j < sale.length && zona[j] && tam[zona[j]] >= mayor * 0.12) { ok = true; break; }
    if (ok) sale[i] = forma[i];
  }
  return sale;
}

/** Lleva la forma al tamaño de la foto, con el borde definido. */
export function ampliar(f: Float32Array, w: number, h: number, n = LADO): Float32Array {
  const sale = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const v = Math.min(n - 1, Math.max(0, ((y + 0.5) * n) / h - 0.5)), y0 = v | 0, y1 = Math.min(n - 1, y0 + 1), fy = v - y0;
    for (let x = 0; x < w; x++) {
      const u = Math.min(n - 1, Math.max(0, ((x + 0.5) * n) / w - 0.5)), x0 = u | 0, x1 = Math.min(n - 1, x0 + 1), fx = u - x0;
      const a = (f[y0 * n + x0] * (1 - fx) + f[y0 * n + x1] * fx) * (1 - fy) + (f[y1 * n + x0] * (1 - fx) + f[y1 * n + x1] * fx) * fy;
      sale[y * w + x] = Math.min(1, Math.max(0, (a - 0.35) / 0.4));
    }
  }
  return sale;
}
