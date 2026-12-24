import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanEdge, dropSpecks } from "../lib/fondo.ts";

const N = 100;
/** Prenda de 60 × 60 al centro; `borde` pinta una franja de 3 puntos por fuera que la máscara incluyó por error. */
function foto(prenda: number[], borde: number[], fondo: number[]) {
  const px = new Uint8ClampedArray(N * N * 4), mask = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const d = Math.max(Math.abs(x - 50), Math.abs(y - 50)), i = y * N + x, c = d <= 30 ? prenda : d <= 33 ? borde : fondo;
    px.set([...c, 255], i * 4); mask[i] = d <= 33 ? 1 : 0;
  }
  return { px, mask };
}
const total = (m: Float32Array) => m.reduce((a, b) => a + (b > 0.5 ? 1 : 0), 0);

test("quita la franja morada, con el fondo original o ya en blanco", () => {
  for (const fondo of [[120, 60, 150], [255, 255, 255]]) {
    const { px, mask } = foto([40, 80, 90], [120, 60, 150], fondo);
    cleanEdge(px, mask, N, N);
    assert.equal(total(mask), 61 * 61);
  }
});
test("conserva un borde más claro del mismo tono, como un cuello", () => {
  const { px, mask } = foto([40, 80, 90], [140, 190, 200], [255, 255, 255]);
  cleanEdge(px, mask, N, N);
  assert.equal(total(mask), 67 * 67);
});
test("borra motas sueltas y deja un par de zapatos", () => {
  const m = new Float32Array(N * N);
  const caja = (x0: number, y0: number, l: number) => { for (let y = y0; y < y0 + l; y++) for (let x = x0; x < x0 + l; x++) m[y * N + x] = 1; };
  caja(10, 30, 30); caja(60, 30, 28); caja(2, 2, 3); caja(95, 95, 4);
  dropSpecks(m, N);
  assert.equal(total(m), 30 * 30 + 28 * 28);
});
