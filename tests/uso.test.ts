import test from "node:test";
import assert from "node:assert/strict";
import { backgroundMask } from "../lib/fondo.ts";
import { summary, wears, wearToday } from "../lib/uso.ts";
import type { Item } from "../lib/types.ts";

const DAY = 864e5, now = new Date(2026, 5, 20, 12).getTime();
const it = (id: string, x: Partial<Item> = {}): Item => ({ id, name: id, category: "Remeras", color: "Gris", warmth: 1, occasions: [], photo: new Blob(), favorite: false, worn: 0, lastWorn: null, createdAt: now - 90 * DAY, ...x });

test("anotar uso: una vez por día y conserva lo anterior", () => {
  const a = wearToday(it("a", { worn: 3, lastWorn: now - 5 * DAY }), now);
  assert.equal(a.worn, 4); assert.equal(wears(a).length, 2); assert.equal(wearToday(a, now + 3600e3), a); assert.equal(wearToday(a, now + DAY).worn, 5);
});
test("resumen: recientes, olvidadas e historial por día", () => {
  const a = wearToday(it("a"), now), b = wearToday(it("b"), now), c = it("c"), d = it("d", { createdAt: now - DAY });
  const s = summary([a, b, c, d], now);
  assert.equal(s.recent, 2); assert.deepEqual(s.forgotten.map((i) => i.id), ["c"]); assert.equal(s.history.length, 1); assert.equal(s.history[0].items.length, 2);
});
const foto = (f: (x: number, y: number) => number[], w = 60, h = 60) => { const p = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) p.set([...f(i % w, (i / w) | 0), 255], i * 4); return p; };
test("fondo: separa la prenda de un fondo liso con sombra, y se niega si no es liso", () => {
  const inside = (x: number, y: number) => x > 15 && x < 45 && y > 10 && y < 50;
  const m = backgroundMask(foto((x, y) => (inside(x, y) ? [30, 60, 120] : [225 - y / 3, 220 - y / 3, 210 - y / 3])), 60, 60)!;
  for (let i = 0; i < 3600; i++) assert.equal(m[i], inside(i % 60, (i / 60) | 0) ? 0 : 1);
  assert.equal(backgroundMask(foto((x, y) => ((x >> 2) + (y >> 2)) % 2 ? [250, 40, 40] : [20, 200, 90]), 60, 60), null);
  assert.equal(backgroundMask(foto(() => [200, 200, 200]), 60, 60), null);
});
