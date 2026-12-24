import assert from "node:assert/strict";
import test from "node:test";
import { adivinarTipo, enderezarArriba, enderezarPantalon, girar } from "../lib/tipo.ts";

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

test("endereza un pantalón en cualquier posición", () => {
  const formas = {
    separado: con([30, 5, 40, 30], [30, 35, 17, 60], [53, 35, 17, 60]),
    abierto: con([35, 5, 30, 25], [22, 30, 20, 65], [58, 30, 20, 65]),
    juntas: con([30, 5, 40, 40], [35, 45, 30, 50]),
  };
  for (const [n, f] of Object.entries(formas)) {
    let r = { f: f as ArrayLike<number>, w: N, h: N };
    for (let v = 0; v < 4; v++) { assert.equal(enderezarPantalon(r).giro, (4 - v) % 4, `${n} girado ${v}`); r = girar(r); }
  }
  assert.equal(enderezarPantalon({ f: con([20, 30, 60, 30]), w: N, h: N }, true).giro, 0);
});

test("endereza remeras y mangas largas; no toca lo que no tiene mangas", () => {
  const corta = con([30, 10, 40, 80], [12, 14, 76, 18], [12, 32, 14, 10], [74, 32, 14, 10]);
  const larga = con([32, 10, 36, 85], [12, 14, 76, 14], [12, 28, 13, 50], [75, 28, 13, 50]);
  const masLarga = con([32, 10, 36, 60], [12, 14, 76, 14], [12, 28, 13, 60], [75, 28, 13, 60]);
  for (const [n, f] of Object.entries({ corta, larga, masLarga })) {
    let r = { f: f as ArrayLike<number>, w: N, h: N };
    for (let v = 0; v < 4; v++) { assert.equal(enderezarArriba(r), (4 - v) % 4, `${n} girada ${v}`); r = girar(r); }
  }
  assert.equal(enderezarArriba({ f: con([30, 10, 40, 80]), w: N, h: N }), 0);
});
