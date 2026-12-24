import test from "node:test";
import assert from "node:assert/strict";
import { planTrip, planWeek, suggest, neededWarmth, needsLayer } from "../lib/suggest.ts";
import { harmony, nearestColor } from "../lib/colors.ts";
import type { Item } from "../lib/types.ts";

let n = 0;
const it = (category: Item["category"], color: string, warmth: 1 | 2 | 3, extra: Partial<Item> = {}): Item =>
  ({ id: String(++n), name: category, category, color, warmth, occasions: ["Casual"], photo: new Blob(), favorite: false, worn: 0, lastWorn: null, createdAt: n, ...extra });
const cold = { min: 4, max: 13, rain: 10 }, hot = { min: 17, max: 29, rain: 0 }, now = 1e12;
const closet = () => [it("Remeras", "Blanco", 1), it("Remeras", "Rojo", 1), it("Camisas", "Celeste", 2), it("Pantalones", "Azul marino", 2), it("Pantalones", "Negro", 3), it("Shorts", "Beige", 1), it("Abrigos", "Negro", 3), it("Zapatos", "Marrón", 2)];

test("con frío lleva abrigo y nunca short", () => {
  const { suggestions } = suggest(closet(), cold, "Casual", now);
  assert.equal(suggestions.length, 3);
  for (const s of suggestions) { const c = s.items.map((i) => i.category); assert.ok(c.includes("Abrigos")); assert.ok(!c.includes("Shorts")); }
});
test("con calor no pone abrigo y prefiere short", () => {
  const { suggestions } = suggest(closet(), hot, "Casual", now);
  for (const s of suggestions) assert.ok(!s.items.some((i) => i.category === "Abrigos"));
  assert.ok(suggestions[0].items.some((i) => i.category === "Shorts"));
});
test("lluvia pide abrigo aunque esté templado", () => { assert.ok(needsLayer({ min: 14, max: 22, rain: 80 })); assert.equal(neededWarmth(hot), 1); assert.equal(neededWarmth(cold), 3); });
test("respeta la ocasión", () => {
  const work = it("Camisas", "Blanco", 2, { occasions: ["Trabajo"] });
  assert.ok(suggest([...closet(), work], cold, "Trabajo", now).suggestions[0].items.includes(work));
});
test("evita repetir lo usado ayer", () => {
  const c = [it("Remeras", "Blanco", 1, { lastWorn: now - 864e5 }), it("Remeras", "Blanco", 1), it("Shorts", "Negro", 1)];
  assert.ok(suggest(c, hot, "Casual", now).suggestions[0].items.includes(c[1]));
});
test("closet vacío o incompleto dice qué falta", () => {
  const r = suggest([], cold, "Casual", now);
  assert.equal(r.suggestions.length, 0); assert.equal(r.missing.length, 4);
  assert.deepEqual(suggest([it("Remeras", "Gris", 1), it("Pantalones", "Azul", 2)], hot, "Casual", now).missing, ["zapatos"]);
});
test("un buzo no se duplica como capa y no hay prendas repetidas", () => {
  const { suggestions } = suggest([it("Buzos", "Gris", 3), it("Pantalones", "Negro", 2)], cold, "Casual", now);
  for (const s of suggestions) assert.equal(new Set(s.items).size, s.items.length);
  assert.equal(suggestions.length, 1);
});
test("vestido funciona solo", () => assert.equal(suggest([it("Vestidos", "Negro", 1)], hot, "Fiesta", now).suggestions.length, 1));
test("colores", () => { assert.equal(nearestColor(250, 250, 250), "Blanco"); assert.equal(nearestColor(190, 30, 40), "Rojo"); assert.equal(harmony("Rojo", "Azul"), harmony("Azul", "Rojo")); assert.ok(harmony("Negro", "Rojo") > harmony("Verde", "Rojo")); });
test("lo que está en lavado no se sugiere", () => {
  const c = closet(); c[7].washing = true;
  const r = suggest(c, cold, "Casual", now);
  assert.ok(r.missing.includes("zapatos")); for (const s of r.suggestions) assert.ok(!s.items.includes(c[7]));
});
test("combinar: la prenda fija sale en todos y nunca compite con otra igual", () => {
  const c = [...closet(), it("Buzos", "Gris", 3), it("Vestidos", "Rojo", 1), it("Accesorios", "Negro", 2)];
  for (const f of c) for (const w of [cold, hot]) {
    const { suggestions } = suggest(c, w, "Casual", now, 5, f.id);
    assert.ok(suggestions.length, f.category);
    for (const s of suggestions) {
      const k = s.items.map((i) => i.category);
      assert.ok(s.items.includes(f), f.category); assert.equal(new Set(k).size, k.length);
      if (k.includes("Vestidos")) assert.ok(!k.includes("Pantalones") && !k.includes("Remeras"));
    }
  }
});
test("semana: un conjunto por día, sin repetir combinación ni tocar los datos", () => {
  const c = closet(), before = JSON.stringify(c), days = [cold, cold, hot, hot, cold, hot, cold], p = planWeek(c, days, "Casual", now);
  assert.equal(p.length, 7); assert.ok(p.every(Boolean)); assert.equal(JSON.stringify(c), before);
  assert.ok(new Set(p.map((s) => s!.items.map((i) => i.id).sort().join())).size >= 6);
  for (const s of p) for (const i of s!.items) assert.ok(c.includes(i));
  assert.deepEqual(planWeek([], days, "Casual", now), Array(7).fill(null));
});
test("maleta: cubre todos los días con pocas prendas y repite lo de abajo", () => {
  const c = [...closet(), it("Remeras", "Gris", 1), it("Zapatos", "Negro", 2), it("Abrigos", "Beige", 3)];
  const { plan, pack } = planTrip(c, [cold, cold, cold, cold], "Casual", now);
  assert.ok(plan.every((p) => p && p.length >= 4)); for (const p of plan) for (const i of p!) assert.ok(pack.includes(i) && c.includes(i));
  const n = (k: string) => pack.filter((i) => i.category === k).length;
  assert.equal(n("Zapatos"), 1); assert.equal(n("Abrigos"), 1); assert.ok(n("Pantalones") <= 2); assert.ok(n("Remeras") + n("Camisas") >= 3);
  assert.deepEqual(planTrip([], [cold], "Casual", now), { plan: [null], pack: [] });
});
test("no me gusta: esa pareja no vuelve en ningún lado", () => {
  const c = closet(), first = suggest(c, cold, "Casual", now).suggestions[0], avoid = new Set([first.base]);
  assert.equal(first.base.split("+").length, 2);
  for (const s of suggest(c, cold, "Casual", now, 50, undefined, avoid).suggestions) assert.notEqual(s.base, first.base);
  for (const s of planWeek(c, [cold, cold, cold], "Casual", now, avoid)) assert.notEqual(s!.base, first.base);
  const all = new Set(suggest(c, cold, "Casual", now, 500).suggestions.map((s) => s.base));
  assert.equal(suggest(c, cold, "Casual", now, 3, undefined, all).suggestions.length, 0);
});
test("rápido con 600 prendas", () => {
  const cats = ["Remeras", "Camisas", "Buzos", "Pantalones", "Shorts", "Vestidos", "Abrigos", "Zapatos", "Accesorios"] as const, cols = ["Negro", "Azul", "Rojo", "Beige", "Verde"];
  const c = Array.from({ length: 600 }, (_, i) => it(cats[i % 9], cols[i % 5], ((i % 3) + 1) as 1 | 2 | 3)), t = performance.now();
  planWeek(c, Array(7).fill(cold), "Casual", now); planTrip(c, Array(14).fill(cold), "Casual", now);
  assert.ok(performance.now() - t < 3000, `${performance.now() - t} ms`);
});
