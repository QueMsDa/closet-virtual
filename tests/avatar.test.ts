import assert from "node:assert/strict";
import test from "node:test";
import { silueta, ubicarCabeza } from "../lib/avatar.ts";

test("más peso o más panza ensanchan la barriga; más altura la afina", () => {
  const b = (alto: number, peso: number, panza: number) => silueta({ alto, peso, panza }).medio(410);
  assert.ok(b(170, 80, 2) > b(170, 65, 2)); assert.ok(b(170, 80, 2) > b(170, 80, 0)); assert.ok(b(190, 80, 2) < b(170, 80, 2));
  for (const y of [100, 178, 300, 515, 1200]) assert.ok(Number.isFinite(silueta({ alto: 140, peso: 150, panza: 3 }).medio(y)));
});
test("ubica la cabeza sobre los hombros", () => {
  const w = 100, h = 140, a = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (((x - 50) / 18) ** 2 + ((y - 35) / 25) ** 2 < 1 || (y > 50 && y < 75 && Math.abs(x - 50) < 9) || (y >= 75 && Math.abs(x - 50) < 45)) a[y * w + x] = 255;
  const c = ubicarCabeza(a, w, h);
  assert.ok(Math.abs(c.x - 50) < 2 && Math.abs(c.y - 35) < 4 && Math.abs(c.alto - 50) < 6, JSON.stringify(c));
});
