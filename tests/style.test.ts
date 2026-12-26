import test from "node:test";
import assert from "node:assert/strict";
import { ENOUGH, learnTaste, STYLES, styleMatch, tasteMatch, type Look, type Style } from "../lib/style.ts";
import { planTrip, planWeek, suggest } from "../lib/suggest.ts";
import type { Item, Outfit } from "../lib/types.ts";

let n = 0;
const it = (category: Item["category"], color: string, warmth: 1 | 2 | 3 = 2, extra: Partial<Item> = {}): Item =>
  ({ id: String(++n), name: `${category} ${color}`, category, color, warmth, occasions: ["Casual"], photo: new Blob(), favorite: false, worn: 0, lastWorn: null, createdAt: n, ...extra });
const mild = { min: 13, max: 21, rain: 0 }, cold = { min: 4, max: 13, rain: 10 }, now = 1e12;
const closet = () => [it("Remeras", "Blanco"), it("Remeras", "Rojo"), it("Remeras", "Verde"), it("Camisas", "Celeste"), it("Camisas", "Blanco"), it("Pantalones", "Negro"), it("Pantalones", "Azul"), it("Zapatos", "Negro"), it("Abrigos", "Beige", 3), it("Buzos", "Gris", 3)];
const look = (style: Style, items: Item[], outfits: Outfit[] = []): Look => ({ style, taste: learnTaste(items, outfits) });
const best = (c: Item[], s: Style, w = mild) => suggest(c, w, "Casual", now, 3, undefined, undefined, look(s, c)).suggestions[0];

test("cada estilo cambia lo que recomienda con la misma ropa", () => {
  const c = closet(), has = (s: Style, k: string, w = mild) => best(c, s, w).items.some((i) => i.category === k);
  assert.ok(has("Elegante", "Camisas")); assert.ok(has("Urbano", "Remeras")); assert.ok(has("Urbano", "Buzos", cold)); assert.ok(has("Elegante", "Abrigos", cold));
  assert.equal(styleMatch(best(c, "Minimalista").items, "Minimalista"), 1);
  assert.equal(best(c, "Con color").items.filter((i) => ["Rojo", "Verde", "Celeste", "Azul"].includes(i.color)).length, 1);
});
test("dice por qué solo cuando el conjunto de verdad cumple el estilo", () => {
  const c = closet();
  for (const s of STYLES.slice(1)) assert.ok(best(c, s).reasons[0].startsWith(s), s);
  const poor = [it("Remeras", "Rojo"), it("Pantalones", "Verde"), it("Zapatos", "Naranja")], r = best(poor, "Minimalista");
  assert.ok(styleMatch(r.items, "Minimalista") < ENOUGH); assert.ok(!r.reasons.some((x) => x.startsWith("Minimalista")));
});
test("sin datos, a mi gusto recomienda igual que antes", () => {
  const c = closet(), ids = (l?: Look) => suggest(c, mild, "Casual", now, 5, undefined, undefined, l).suggestions.map((s) => s.items.map((i) => i.id).join());
  assert.deepEqual(ids(look("A mi gusto", c)), ids());
});
test("aprende de favoritas, usos y outfits guardados", () => {
  const c = closet(), red = c[1], blue = c[6]; red.favorite = true; red.worn = 6; blue.worn = 6;
  const o: Outfit = { id: "o", name: "o", itemIds: [red.id, blue.id, "borrada"], createdAt: 1 }, l = look("A mi gusto", c, [o]);
  assert.equal(l.taste.sure, 0.95);
  assert.ok(tasteMatch([red, blue], l.taste) > tasteMatch([c[2], c[5]], l.taste));
  const s = suggest(c, mild, "Casual", now, 3, undefined, undefined, l).suggestions[0];
  assert.ok(s.items.includes(red) && s.items.includes(blue)); assert.equal(s.reasons[0], "Se parece a lo que más usas y guardas");
});
test("el estilo no pasa por encima del clima", () => {
  const c = [...closet(), it("Shorts", "Negro", 1)];
  for (const s of STYLES) for (const x of suggest(c, cold, "Casual", now, 5, undefined, undefined, look(s, c)).suggestions) { const k = x.items.map((i) => i.category); assert.ok(!k.includes("Shorts")); assert.ok(k.includes("Abrigos") || k.includes("Buzos")); }
});
test("minimalista no agrega un accesorio de color; el neutro sí", () => {
  const c = closet(), red = it("Accesorios", "Rojo", 2), black = it("Accesorios", "Negro", 2);
  assert.ok(!best([...c, red], "Minimalista").items.includes(red)); assert.ok(best([...c, black], "Minimalista").items.includes(black));
});
test("semana y maleta también siguen el estilo", () => {
  const c = closet(), l = look("Elegante", c), top = (v: Item[]) => v.some((i) => i.category === "Camisas");
  const w = planWeek(c, [mild, mild, mild, mild], "Casual", now, undefined, l); assert.ok(w.filter((s) => top(s!.items)).length >= 2);
  assert.ok(top(planTrip(c, [mild], "Casual", now, undefined, l).plan[0]!));
});
