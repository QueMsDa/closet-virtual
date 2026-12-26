/**
 * Marca el fondo de una foto cuando es liso (pared, cama, piso): crece desde los bordes mientras el
 * color se parezca al del borde y no haya un salto brusco. Devuelve null si el fondo no es liso.
 */
export function backgroundMask(px: Uint8ClampedArray, w: number, h: number): Uint8Array | null {
  const edge: number[] = [];
  for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) edge.push(y * w, y * w + w - 1);
  const median = (c: number) => { const v = edge.map((i) => px[i * 4 + c]).sort((a, b) => a - b); return v[v.length >> 1]; };
  const m = [median(0), median(1), median(2)];
  const far = (i: number) => Math.hypot(px[i * 4] - m[0], px[i * 4 + 1] - m[1], px[i * 4 + 2] - m[2]);
  const jump = (a: number, b: number) => Math.hypot(px[a * 4] - px[b * 4], px[a * 4 + 1] - px[b * 4 + 1], px[a * 4 + 2] - px[b * 4 + 2]);
  const LIMIT = 58, STEP = 16;
  if (edge.filter((i) => far(i) < LIMIT).length < edge.length * 0.6) return null;

  const mask = new Uint8Array(w * h), stack: number[] = [];
  for (const i of edge) if (!mask[i] && far(i) < LIMIT) { mask[i] = 1; stack.push(i); }
  let n = stack.length;
  while (stack.length) {
    const i = stack.pop()!, x = i % w;
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
      if (j < 0 || j >= mask.length || mask[j] || far(j) >= LIMIT || jump(i, j) >= STEP) continue;
      mask[j] = 1; n++; stack.push(j);
    }
  }
  const share = n / mask.length;
  return share < 0.08 || share > 0.94 ? null : mask;
}

/**
 * Quita del borde los restos del fondo (una alfombra morada, por ejemplo): avanza desde afuera mientras el color no
 * sea propio de la prenda. Si el fondo original aún está en `px`, compara con él; si no, solo retira colores vivos
 * que la prenda no tiene por dentro. Cambia `mask`.
 */
export function cleanEdge(px: Uint8ClampedArray, mask: Float32Array, w: number, h: number) {
  const bin = (i: number) => ((px[i * 4] >> 5) << 6) | ((px[i * 4 + 1] >> 5) << 3) | (px[i * 4 + 2] >> 5);
  const deep = Math.max(6, Math.round(Math.max(w, h) * 0.02)), inside = new Float32Array(512), outside = new Float32Array(512);
  let a = 0, b = 0, tr = 0, tb = 0; // tono medio de la prenda
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (mask[i] > 0.9) { if (x >= deep && y >= deep && x < w - deep && y < h - deep && mask[i - deep] > 0.9 && mask[i + deep] > 0.9 && mask[i - deep * w] > 0.9 && mask[i + deep * w] > 0.9) { inside[bin(i)]++; a++; tr += px[i * 4] - px[i * 4 + 1]; tb += px[i * 4 + 2] - px[i * 4 + 1]; } }
    else if (mask[i] < 0.1 && Math.min(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]) < 245) { outside[bin(i)]++; b++; }
  }
  if (a < 200) return;
  const known = b > w * h * 0.05;
  const foreign = (i: number, step: number) => {
    const k = bin(i), f = inside[k] / a;
    if (known) return outside[k] / b > f * 4 + 0.002;
    const r = px[i * 4], g = px[i * 4 + 1], c = px[i * 4 + 2];
    // Un cuello o puño más claro, pero del mismo tono, es de la prenda.
    if ((r - g) * tr + (c - g) * tb > 0.7 * Math.hypot(r - g, c - g) * Math.hypot(tr, tb) && Math.hypot(tr, tb) > a * 8) return false;
    // En los primeros puntos, también el halo claro que deja la mezcla con el blanco.
    return f < 0.003 && (Math.max(r, g, c) - Math.min(r, g, c) > 26 || (step < 4 && Math.min(r, g, c) > 165));
  };
  let edge: number[] = [];
  const open = (i: number) => mask[i - 1] < 0.1 || mask[i + 1] < 0.1 || mask[i - w] < 0.1 || mask[i + w] < 0.1;
  for (let i = w; i < mask.length - w; i++) if (mask[i] >= 0.1 && open(i)) edge.push(i);
  for (let step = 0; step < deep * 1.5 && edge.length; step++) {
    const gone = edge.filter((i) => mask[i] >= 0.1 && foreign(i, step)), next: number[] = [];
    for (const i of gone) mask[i] = 0;
    for (const i of gone) for (const j of [i - 1, i + 1, i - w, i + w]) if (j >= w && j < mask.length - w && mask[j] >= 0.1) next.push(j);
    edge = [...new Set(next)];
  }
}

/** Borra motas sueltas alrededor de la prenda: deja solo las piezas grandes (un par de zapatos son dos). */
export function dropSpecks(mask: Float32Array, w: number) {
  const zone = new Int32Array(mask.length), size = [0];
  for (let s = 0; s < mask.length; s++) {
    if (zone[s] || mask[s] < 0.1) continue;
    const k = size.length, stack = [s]; zone[s] = k; size.push(0);
    while (stack.length) {
      const i = stack.pop()!, x = i % w; size[k]++;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < mask.length && !zone[j] && mask[j] >= 0.1) { zone[j] = k; stack.push(j); }
    }
  }
  const min = size.reduce((a, b) => Math.max(a, b), 0) * 0.08;
  for (let i = 0; i < mask.length; i++) if (size[zone[i]] < min) mask[i] = 0;
}

/**
 * Reflejos del fondo que quedan cerca del borde, entre pliegues (el morado de una alfombra en un puño): no se recortan,
 * se pintan del tono de la prenda con su misma luz. Un color que la prenda tiene de verdad no se toca. Cambia `px`.
 */
export function despill(px: Uint8ClampedArray, mask: Float32Array, w: number, h: number) {
  const bin = (i: number) => ((px[i * 4] >> 5) << 6) | ((px[i * 4 + 1] >> 5) << 3) | (px[i * 4 + 2] >> 5), near = Math.round(Math.max(w, h) * 0.07);
  const dist = new Uint8Array(w * h).fill(255), inside = new Float32Array(512); let ring: number[] = [];
  for (let i = 0; i < mask.length; i++) { const x = i % w; if (mask[i] >= 0.1 && (x === 0 || x === w - 1 || i < w || i >= mask.length - w || mask[i - 1] < 0.1 || mask[i + 1] < 0.1 || mask[i - w] < 0.1 || mask[i + w] < 0.1)) { dist[i] = 0; ring.push(i); } }
  for (let d = 1; d <= near && ring.length; d++) {
    const next: number[] = [];
    for (const i of ring) for (const j of [i % w ? i - 1 : -1, i % w < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < mask.length && mask[j] >= 0.1 && dist[j] === 255) { dist[j] = d; next.push(j); }
    ring = next;
  }
  const sum = [0, 0, 0]; let n = 0;
  for (let i = 0; i < mask.length; i++) if (mask[i] > 0.9 && dist[i] === 255) { inside[bin(i)]++; n++; for (let c = 0; c < 3; c++) sum[c] += px[i * 4 + c]; }
  if (n < 500) return;
  const m = sum.map((v) => v / n), light = (m[0] + m[1] + m[2]) / 3 || 1;
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] < 0.1 || dist[i] === 255 || inside[bin(i)] > n * 0.002) continue;
    const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2], l = (r + g + b) / 3, k = l / light;
    const off = Math.hypot(r - g - (m[0] - m[1]) * k, b - g - (m[2] - m[1]) * k), t = Math.min(1, Math.max(0, (off - 16) / 16));
    if (t) for (let c = 0; c < 3; c++) px[i * 4 + c] += (m[c] * k - px[i * 4 + c]) * t;
  }
}
