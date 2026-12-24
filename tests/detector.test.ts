import assert from "node:assert/strict";
import test from "node:test";
import { ampliar, limpiar } from "../lib/detector.ts";

const N = 40;
const con = (...r: [number, number, number, number][]) => { const f = new Float32Array(N * N); for (const [x, y, w, h] of r) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) f[j * N + i] = 1; return f; };

test("quita manchas sueltas y conserva un par de zapatos", () => {
  const f = limpiar(con([4, 10, 12, 20], [22, 10, 12, 20], [0, 0, 2, 2]), N)!;
  assert.equal(f[0], 0); assert.equal(f[15 * N + 8], 1); assert.equal(f[15 * N + 28], 1);
});
test("sin una prenda clara devuelve null", () => {
  assert.equal(limpiar(con(), N), null);
  assert.equal(limpiar(con([0, 0, 3, 3]), N), null);
  assert.equal(limpiar(con([0, 0, N, N]), N), null);
});
test("amplía al tamaño de la foto sin correrla", () => {
  const f = ampliar(con([10, 10, 20, 20]), 400, 200, N);
  assert.equal(f.length, 80000); assert.equal(f[100 * 400 + 200], 1); assert.equal(f[100 * 400 + 60], 0); assert.equal(f[20 * 400 + 200], 0);
});
