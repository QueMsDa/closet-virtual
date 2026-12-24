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

export interface Rejilla { f: ArrayLike<number>; w: number; h: number }
/** Un cuarto de vuelta en el sentido del reloj. */
export function girar({ f, w, h }: Rejilla): Rejilla {
  const s = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) s[x * h + (h - 1 - y)] = f[y * w + x];
  return { f: s, w: h, h: w };
}
/** Tramos llenos de cada fila, solo donde hay prenda. */
function filasDe({ f, w, h }: Rejilla) {
  const filas: number[][] = [];
  for (let y = 0; y < h; y++) { const t: number[] = []; let k = 0; for (let x = 0; x <= w; x++) if (x < w && f[y * w + x] > 0.5) k++; else { if (k > w * 0.03) t.push(k); k = 0; } filas.push(t); }
  while (filas.length && !filas[0].length) filas.shift();
  while (filas.length && !filas[filas.length - 1].length) filas.pop();
  return filas;
}

/**
 * Cuántos cuartos de vuelta hay que girar un pantalón para que la cintura quede arriba. Primero busca las dos
 * piernas; si están juntas, usa que la cadera es más ancha que la parte de los tobillos.
 */
export function enderezarPantalon(r: Rejilla, corto = false): { giro: number; piernas: number } {
  const vueltas = [r]; for (let i = 0; i < 3; i++) vueltas.push(girar(vueltas[i]));
  const datos = vueltas.map((v) => {
    const filas = filasDe(v), n = filas.length, tramo = (a: number, b: number) => filas.slice(Math.floor(n * a), Math.ceil(n * b));
    const parte = (t: number[][], c: (x: number[]) => boolean) => t.filter(c).length / (t.length || 1);
    const ancho = (t: number[][]) => t.reduce((s, x) => s + x.reduce((p, q) => p + q, 0), 0) / (t.length || 1);
    const piernas = parte(tramo(0.6, 0.96), (x) => x.length === 2 && Math.min(...x) > Math.max(...x) * 0.45) * parte(tramo(0.04, 0.22), (x) => x.length === 1);
    return { piernas, n, arriba: ancho(tramo(0.08, 0.45)), abajo: ancho(tramo(0.55, 0.92)) };
  });
  const mejor = datos.reduce((m, d, i) => (d.piernas > datos[m].piernas + 0.1 ? i : m), 0);
  if (datos[mejor].piernas > 0.3) return { giro: mejor, piernas: datos[mejor].piernas };
  if (corto) return { giro: 0, piernas: 0 };
  const echado = datos[1].n > datos[0].n * 1.3, [a, b] = echado ? [1, 3] : [0, 2];
  return { giro: datos[b].arriba > datos[b].abajo * 1.05 ? b : a, piernas: 0 };
}

/**
 * Lo mismo para remeras, camisas y abrigos: las mangas nacen en los hombros y se abren hacia el ruedo. Donde se ven
 * tres tramos (manga, torso, manga), del lado de los hombros la prenda es ancha y del otro queda solo el torso.
 */
export function enderezarArriba(r: Rejilla): number {
  let v = r, giro = 0, mejor = 0;
  for (let g = 0; g < 4; g++) {
    if (g) v = girar(v);
    const filas = filasDe(v), n = filas.length, ancho = (i: number) => (filas[i] ?? []).reduce((a, b) => a + b, 0);
    let ini = -1, largo = 0;
    for (let i = 0, a = -1; i <= n; i++) { const on = i < n && filas[i].length === 3; if (on && a < 0) a = i; else if (!on && a >= 0) { if (i - a > largo) { largo = i - a; ini = a; } a = -1; } }
    if (largo < n * 0.04 || ini < 2) continue;
    const hombros = ancho(ini - 2), ruedo = ancho(ini + largo + 1);
    if (hombros <= ruedo * 1.25) continue;
    if (!g) return 0;
    if (largo > mejor) { mejor = largo; giro = g; }
  }
  return giro;
}
