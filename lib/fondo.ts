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
