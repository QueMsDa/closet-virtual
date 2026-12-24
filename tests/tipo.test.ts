import assert from "node:assert/strict";
import test from "node:test";
import { adivinarTipo } from "../lib/tipo.ts";

const N = 100;
const con = (...r: [number, number, number, number][]) => { const f = new Float32Array(N * N); for (const [x, y, w, h] of r) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) f[j * N + i] = 1; return f; };
const tipo = (...r: [number, number, number, number][]) => adivinarTipo(con(...r), 900, 900, N);

test("reconoce pantalón, short y zapatos", () => {
  assert.equal(tipo([30, 5, 40, 30], [30, 35, 17, 60], [53, 35, 17, 60]), "Pantalones");
  assert.equal(tipo([20, 20, 60, 30], [20, 50, 27, 20], [53, 50, 27, 20]), "Shorts");
  assert.equal(tipo([10, 40, 80, 30]), "Zapatos");
  assert.equal(tipo([15, 20, 28, 60], [57, 20, 28, 60]), "Zapatos");
});
test("no opina con una remera, una manga larga, una persona o nada", () => {
  assert.equal(tipo([10, 15, 80, 20], [30, 35, 40, 50]), null);
  assert.equal(tipo([10, 15, 80, 15], [10, 30, 12, 50], [30, 30, 40, 55], [78, 30, 12, 50]), null);
  assert.equal(tipo([44, 2, 12, 15], [30, 17, 40, 35], [32, 52, 14, 45], [54, 52, 14, 45]), null);
  assert.equal(tipo(), null);
});
