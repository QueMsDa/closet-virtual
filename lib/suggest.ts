import { harmony } from "./colors.ts";
import { itemBonus, lookBonus, styleReason, wearTip, type Look } from "./style.ts";
import type { DayWeather, Item, Occasion } from "./types.ts";

export interface Suggestion { items: Item[]; score: number; reasons: string[]; /** Cómo llevarlo. */ tip?: string; /** Lo principal del conjunto (arriba y abajo, o vestido): es lo que se descarta con "No me gusta". */ base: string }

export const baseKey = (ids: string[]) => [...ids].sort().join("+");

const TOPS = ["Remeras", "Camisas"];
const BOTTOMS = ["Pantalones", "Shorts"];
const DAY = 86_400_000;

/** Cuánto abrigo pide el día: 1 calor, 2 templado, 3 frío. */
export function neededWarmth(w: DayWeather): 1 | 2 | 3 {
  const t = w.max * 0.65 + w.min * 0.35;
  return t >= 22 ? 1 : t >= 14 ? 2 : 3;
}

export function needsLayer(w: DayWeather): boolean {
  return w.min < 12 || w.max < 18 || w.rain >= 60;
}

function itemScore(i: Item, need: number, occasion: Occasion, now: number): number {
  let s = 3 - Math.abs(i.warmth - need) * 1.1;
  s += i.occasions.includes(occasion) ? 2 : i.occasions.length ? -2 : 0;
  if (i.favorite) s += 0.6;
  if (i.lastWorn) {
    const d = (now - i.lastWorn) / DAY;
    if (d < 2) s -= 2; else if (d < 5) s -= 0.8;
  } else s += 0.3;
  return s;
}

export function suggest(all: Item[], w: DayWeather, occasion: Occasion, now = Date.now(), count = 3, fixedId?: string, avoid?: ReadonlySet<string>, look?: Look): { suggestions: Suggestion[]; missing: string[] } {
  // Prenda fija: ocupa su lugar en todos los conjuntos. Un buzo va como capa si hay algo para llevar debajo.
  const fixed = all.find((i) => i.id === fixedId);
  all = all.filter((i) => !i.washing || i === fixed);
  const slot = (i: Item) => (i.category === "Buzos" && !all.some((x) => TOPS.includes(x.category)) ? "arriba" : ["Abrigos", "Buzos"].includes(i.category) ? "capa" : TOPS.includes(i.category) ? "arriba" : BOTTOMS.includes(i.category) ? "abajo" : i.category);
  if (fixed) {
    const s = slot(fixed);
    all = all.filter((i) => i === fixed || (slot(i) !== s && !(i.category === "Vestidos" && (s === "arriba" || s === "abajo")) && !(s === "Vestidos" && (slot(i) === "arriba" || slot(i) === "abajo"))));
  }
  const need = neededWarmth(w), layer = needsLayer(w) || (!!fixed && slot(fixed) === "capa");
  const pick = (cats: string[], n: number) =>
    all.filter((i) => cats.includes(i.category))
      .map((i) => ({ i, s: itemScore(i, need, occasion, now), extra: itemBonus(i, look) }))
      .sort((a, b) => b.s + b.extra - a.s - a.extra).slice(0, n);

  const tops = pick(TOPS, 8), sweaters = pick(["Buzos"], 4), bottoms = pick(need === 3 && all.some((i) => i.category === "Pantalones") ? ["Pantalones"] : BOTTOMS, 8), dresses = pick(["Vestidos"], 4);
  const shoes = pick(["Zapatos"], 4), coats = pick(["Abrigos"], 4), extras = pick(["Accesorios"], 1);

  const missing: string[] = [];
  const upper = tops.length ? tops : sweaters;
  const dressed = fixed?.category === "Vestidos";
  if (!dressed && !upper.length && !dresses.length) missing.push("una remera o camisa");
  if (!dressed && !bottoms.length && !dresses.length) missing.push("un pantalón o short");
  if (!shoes.length) missing.push("zapatos");
  if (layer && !coats.length && !sweaters.length) missing.push("un abrigo o buzo");

  type P = { i: Item; s: number };
  const bases: P[][] = [];
  for (const t of upper) for (const b of bottoms) bases.push([t, b]);
  for (const d of dresses) bases.push([d]);

  const layersFor = (base: P[]): (P | null)[] => {
    const l = layer ? [...coats, ...sweaters].filter((x) => !base.some((p) => p.i.id === x.i.id)) : [];
    return l.length ? l : [null];
  };
  const feet: (P | null)[] = shoes.length ? shoes : [null];

  const combos: Suggestion[] = [];
  for (const base of bases) {
    const id = baseKey(base.map((p) => p.i.id));
    if (avoid?.has(id)) continue;
    for (const l of layersFor(base)) for (const f of feet) {
    const ps = [...base, l, f].filter((p): p is P => p !== null);
    let h = 0, n = 0;
    for (let a = 0; a < ps.length; a++) for (let b = a + 1; b < ps.length; b++) { h += harmony(ps[a].i.color, ps[b].i.color); n++; }
    const color = n ? h / n : 0.7;
    const score = ps.reduce((x, p) => x + p.s, 0) / ps.length + color * 3 + lookBonus(ps.map((p) => p.i), look);
    const reasons: string[] = [];
    if (layer && l) reasons.push(w.rain >= 60 ? "Lleva abrigo: hay probabilidad de lluvia" : "Con abrigo para las horas frías");
    if (need === 1) reasons.push("Prendas frescas para el calor");
    if (color >= 0.85) reasons.push("Los colores combinan bien");
    if (ps.every((p) => p.i.occasions.includes(occasion))) reasons.push(`Todo sirve para ${occasion.toLowerCase()}`);
    if (ps.some((p) => p.i.favorite)) reasons.push("Incluye una favorita");
    combos.push({ items: ps.map((p) => p.i), score, reasons, base: id });
    }
  }
  combos.sort((a, b) => b.score - a.score);

  // Variedad: cada propuesta nueva cambia la parte principal del conjunto.
  const out: Suggestion[] = [];
  for (const maxShared of [1, 2, 99]) for (const c of combos) {
    if (out.length >= count) break;
    if (out.includes(c)) continue;
    if (out.every((o) => o.items.filter((i) => c.items.includes(i)).length <= maxShared)) out.push(c);
  }
  const extra = extras[0];
  // El accesorio se suma solo si no rompe el estilo del conjunto.
  if (extra) for (const s of out) { const all = [...s.items, extra.i]; if (extra.i === fixed || (extra.s > 2 && lookBonus(all, look) >= lookBonus(s.items, look) - 0.4)) s.items = all; }
  if (look) for (const s of out) {
    const r = styleReason(s.items, look); if (r) s.reasons = [r, ...s.reasons];
    s.tip = wearTip(s.items, look.style, w.rain) ?? undefined;
  }
  return { suggestions: out, missing };
}

/** Un conjunto por día, sin repetir combinación y dejando descansar lo ya usado en la semana. */
export function planWeek(all: Item[], days: DayWeather[], occasion: Occasion, now = Date.now(), avoid?: ReadonlySet<string>, look?: Look): (Suggestion | null)[] {
  let items = all;
  const used = new Set<string>();
  const key = (s: Suggestion) => s.items.map((i) => i.id).sort().join();
  return days.map((d, n) => {
    const t = now + n * DAY;
    const { suggestions } = suggest(items, d, occasion, t, 20, undefined, avoid, look);
    const s = suggestions.find((x) => !used.has(key(x))) ?? suggestions[0];
    if (!s) return null;
    used.add(key(s));
    const ids = new Set(s.items.map((i) => i.id));
    // Se devuelven las prendas originales; la fecha de uso solo cambia para calcular los días siguientes.
    const real = { ...s, items: all.filter((i) => ids.has(i.id)).sort((a, b) => s.items.findIndex((x) => x.id === a.id) - s.items.findIndex((x) => x.id === b.id)) };
    items = items.map((i) => (ids.has(i.id) ? { ...i, lastWorn: t } : i));
    return real;
  });
}

/** Maleta: un conjunto por día llevando poco. Repite pantalón, zapatos y abrigo; cambia la parte de arriba. */
export function planTrip(all: Item[], days: DayWeather[], occasion: Occasion, now = Date.now(), avoid?: ReadonlySet<string>, look?: Look): { plan: (Item[] | null)[]; pack: Item[] } {
  const pack: Item[] = [], tops = new Map<Item, number>();
  const isTop = (i: Item) => TOPS.includes(i.category) || i.category === "Vestidos";
  // En la maleta no importa qué se usó ayer en casa.
  const rested = all.map((i) => ({ ...i, lastWorn: null }));
  const real = new Map(all.map((i) => [i.id, i]));
  const plan = days.map((d) => {
    let best: Item[] | null = null, top = -Infinity;
    for (const s of suggest(rested, d, occasion, now, 60, undefined, avoid, look).suggestions) {
      const items = s.items.map((i) => real.get(i.id)!);
      const v = s.score - items.reduce((n, i) => n + (pack.includes(i) ? 0 : isTop(i) ? 0.3 : 0.9) + (tops.get(i) ?? 0) * 1.2, 0);
      if (v > top) { top = v; best = items; }
    }
    for (const i of best ?? []) { if (!pack.includes(i)) pack.push(i); if (isTop(i)) tops.set(i, (tops.get(i) ?? 0) + 1); }
    return best;
  });
  return { plan, pack };
}
