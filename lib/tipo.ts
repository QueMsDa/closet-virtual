import type { Category } from "./types";

/**
 * Propone el tipo según la silueta (n × n puntos; `ancho`/`alto` son los de la foto real). Solo opina cuando la
 * forma es clara: dos piernas, o calzado. Si no, devuelve null y queda el tipo que ya estaba.
 */
export function adivinarTipo(f: Float32Array, ancho: number, alto: number, n: number): Category | null {
  const lleno = (i: number) => f[i] > 0.5;
  let x0 = n, x1 = -1, y0 = n, y1 = -1;
  for (let i = 0; i < f.length; i++) if (lleno(i)) { const x = i % n, y = (i / n) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < 0) return null;
  const w = x1 - x0 + 1, h = y1 - y0 + 1, largo = (h * alto) / (w * ancho);
  const tramos = (y: number) => { const t: number[] = []; let k = 0; for (let x = x0; x <= x1 + 1; x++) if (x <= x1 && lleno(y * n + x)) k++; else { if (k > w * 0.04) t.push(k); k = 0; } return t; };
  const filas = (a: number, b: number) => { const v: number[][] = []; for (let y = y0 + Math.floor(h * a); y < y0 + h * b; y++) v.push(tramos(y)); return v; };
  const parte = (v: number[][], c: (t: number[]) => boolean) => v.filter(c).length / (v.length || 1);

  // Dos piernas parejas abajo y una sola pieza ancha en la cintura (así una persona de cuerpo entero no cuenta).
  const piernas = parte(filas(0.75, 0.95), (t) => t.length === 2 && Math.min(...t) > Math.max(...t) * 0.6);
  const cintura = parte(filas(0.05, 0.2), (t) => t.length === 1 && t[0] > w * 0.5);
  if (piernas > 0.7 && cintura > 0.8) return largo > 1.25 ? "Pantalones" : "Shorts";
  // Un zapato de lado, o el par visto de costado: mucho más ancho que alto.
  if (largo < 0.62) return "Zapatos";
  // Un par separado: dos piezas parecidas en toda la altura.
  if (largo < 1.6 && parte(filas(0.1, 0.9), (t) => t.length === 2 && Math.min(...t) > Math.max(...t) * 0.55) > 0.9) return "Zapatos";
  return null;
}
