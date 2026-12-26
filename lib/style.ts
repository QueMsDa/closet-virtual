import { COLORS, harmony } from "./colors.ts";
import type { Category, Item, Outfit } from "./types.ts";
import { dayKey, wears } from "./uso.ts";

export const STYLES = ["A mi gusto", "Elegante", "Minimalista", "Urbano", "Con color"] as const;
export type Style = (typeof STYLES)[number];
export const isStyle = (v: unknown): v is Style => STYLES.includes(v as Style);

/** Qué busca cada estilo y qué marcar o usar cuando el closet no alcanza. */
export const STYLE_INFO: Record<Style, { about: string; need: string }> = {
  "A mi gusto": { about: "Aprende de tus favoritas, lo que usas y los outfits que guardas.", need: "" },
  Elegante: { about: "Camisas, pantalón y pocos colores.", need: "Ayudan una camisa, un pantalón y zapatos marcados para Trabajo o Fiesta." },
  Minimalista: { about: "Tonos neutros y nada que compita.", need: "Ayudan prendas negras, blancas, grises, beige o azul marino." },
  Urbano: { about: "Remeras, buzos y capas con contraste.", need: "Ayudan una remera o un buzo, y juntar una prenda clara con una oscura." },
  "Con color": { about: "Un color protagonista sobre una base tranquila.", need: "Ayuda una prenda de color vivo con el resto en tonos neutros." },
};

export interface Taste { color: Map<string, number>; category: Map<Category, number>; pairs: Map<string, number>; /** 0 a 1: cuánto se sabe ya de la persona. */ sure: number }
export interface Look { style: Style; taste: Taste }

const neutral = (i: Item) => COLORS[i.color]?.neutral ?? true;
const light = (i: Item) => { const c = COLORS[i.color]?.rgb ?? [128, 128, 128]; return (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255; };
const pairKey = (a: string, b: string) => [a, b].sort().join("|");
const clamp = (n: number) => Math.min(1, Math.max(0, n));
const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);

/** Lee el gusto de la persona en lo que ya hizo. Con pocos datos casi no influye. */
export function learnTaste(items: Item[], outfits: Outfit[]): Taste {
  const byId = new Map(items.map((i) => [i.id, i])), saved = new Map<string, number>(), pairs = new Map<string, number>();
  const together = (v: Item[], n: number) => { for (let a = 0; a < v.length; a++) for (let b = a + 1; b < v.length; b++) { const k = pairKey(v[a].color, v[b].color); pairs.set(k, (pairs.get(k) ?? 0) + n); } };
  for (const o of outfits) {
    const v = [...new Set(o.itemIds)].flatMap((id) => byId.get(id) ?? []);
    for (const i of v) saved.set(i.id, (saved.get(i.id) ?? 0) + 1);
    together(v, 2);
  }
  const days = new Map<string, Item[]>();
  for (const i of items) for (const d of new Set(wears(i).map(dayKey))) days.set(d, [...(days.get(d) ?? []), i]);
  for (const v of days.values()) if (v.length <= 6) together(v, 1);

  // Tope por prenda: una sola muy usada no define todo el gusto.
  const liking = (i: Item) => Math.min(i.worn, 8) + (i.favorite ? 3 : 0) + Math.min(saved.get(i.id) ?? 0, 4) * 2;
  const total = items.reduce((n, i) => n + liking(i), 0), usual = total / (items.length || 1);
  const rate = <K,>(key: (i: Item) => K) => {
    const sums = new Map<K, [number, number]>();
    for (const i of items) { const s = sums.get(key(i)) ?? [0, 0]; sums.set(key(i), [s[0] + liking(i), s[1] + 1]); }
    // 0,5 = gusta igual que el resto. Se compara el promedio por prenda, no cuántas hay.
    return new Map([...sums].map(([k, [sum, n]]) => { const avg = (sum + usual * 2) / (n + 2); return [k, usual ? avg / (avg + usual) : 0.5]; }));
  };
  return { color: rate((i) => i.color), category: rate((i) => i.category), pairs, sure: clamp(total / 20) };
}

const FORMAL: Record<Category, number> = { Camisas: 1, Abrigos: 0.8, Vestidos: 0.9, Pantalones: 0.75, Zapatos: 0.6, Accesorios: 0.6, Remeras: 0.3, Buzos: 0.1, Shorts: 0, Otro: 0.4 };
const STREET: Record<Category, number> = { Buzos: 1, Remeras: 0.9, Shorts: 0.75, Abrigos: 0.75, Pantalones: 0.7, Zapatos: 0.7, Accesorios: 0.7, Camisas: 0.3, Vestidos: 0.3, Otro: 0.5 };
function formality(i: Item) {
  const dressy = i.occasions.includes("Trabajo") || i.occasions.includes("Fiesta"), sport = i.occasions.includes("Deporte");
  return clamp(FORMAL[i.category] + (dressy ? 0.25 : 0) - (sport ? (dressy ? 0.15 : 0.4) : 0));
}

/** 0 a 1: cuánto aporta una prenda sola a ese estilo. Sirve para no descartarla antes de armar los conjuntos. */
function itemStyle(i: Item, s: Style): number {
  if (s === "Elegante") return formality(i);
  if (s === "Minimalista") return neutral(i) ? 1 : 0;
  if (s === "Urbano") return STREET[i.category];
  return s === "Con color" ? (neutral(i) ? 0.4 : 1) : 0;
}

/** 0 a 1: cuánto se parece el conjunto al estilo. */
export function styleMatch(items: Item[], s: Style): number {
  if (!items.length || s === "A mi gusto") return 0;
  const accents = [...new Set(items.filter((i) => !neutral(i)).map((i) => i.color))], colors = new Set(items.map((i) => i.color)).size;
  if (s === "Elegante") return clamp(mean(items.map(formality)) + (accents.length <= 1 ? 0.1 : -0.25 * (accents.length - 1)));
  if (s === "Minimalista") return clamp([1, 0.55, 0.15][accents.length] ?? 0) * (colors <= 3 ? 1 : 0.85);
  if (s === "Urbano") { const l = items.map(light); return clamp(mean(items.map((i) => STREET[i.category])) * 0.8 + (Math.max(...l) - Math.min(...l)) * 0.3); }
  if (accents.length === 1) return items.filter((i) => !neutral(i)).length === 1 ? 1 : 0.8;
  if (accents.length === 2) return harmony(accents[0], accents[1]) >= 0.8 ? 0.85 : 0.2;
  return 0;
}

const tasteItem = (i: Item, t: Taste) => (((t.color.get(i.color) ?? 0.5) + (t.category.get(i.category) ?? 0.5)) / 2 - 0.5) * 2 * t.sure;
/** De -1 a 2, aproximadamente: 0 si todavía no se sabe nada. */
export function tasteMatch(items: Item[], t: Taste): number {
  if (!t.sure || !items.length) return 0;
  const p: number[] = [];
  for (let a = 0; a < items.length; a++) for (let b = a + 1; b < items.length; b++) { const n = t.pairs.get(pairKey(items[a].color, items[b].color)) ?? 0; p.push(n / (n + 3)); }
  return mean(items.map((i) => tasteItem(i, t))) + mean(p) * t.sure;
}

const weight = (l: Look) => (l.style === "A mi gusto" ? 2 : 0.7);
export const itemBonus = (i: Item, l?: Look) => (l ? itemStyle(i, l.style) * 1.5 + tasteItem(i, l.taste) * weight(l) : 0);
export const lookBonus = (items: Item[], l?: Look) => (l ? styleMatch(items, l.style) * 3 + tasteMatch(items, l.taste) * weight(l) : 0);

/** Desde aquí se puede decir que el conjunto es de ese estilo. */
export const ENOUGH = 0.7;

export function styleReason(items: Item[], l: Look): string | null {
  if (l.style === "A mi gusto") return tasteMatch(items, l.taste) >= 0.2 ? "Se parece a lo que más usas y guardas" : null;
  if (styleMatch(items, l.style) < ENOUGH) return null;
  const accent = items.find((i) => !neutral(i))?.color.toLowerCase();
  if (l.style === "Elegante") return "Elegante: prendas formales y pocos colores";
  if (l.style === "Minimalista") return "Minimalista: solo tonos neutros";
  if (l.style === "Urbano") return "Urbano: prendas relajadas y contraste";
  return `Con color: el ${accent} es el protagonista`;
}

/** Un consejo concreto para llevar ese conjunto, según lo que tiene. */
export function wearTip(items: Item[], style: Style, rain: number): string | null {
  const find = (...c: Category[]) => items.find((i) => c.includes(i.category));
  const shirt = find("Camisas"), tee = find("Remeras"), top = shirt ?? tee, coat = find("Abrigos"), bottom = find("Pantalones", "Shorts");
  const accents = items.filter((i) => !neutral(i));
  if (style === "Elegante" && shirt && bottom) return "Lleva la camisa por dentro del pantalón: ordena la figura.";
  if (style === "Con color" && accents.length === 1) return `Deja que «${accents[0].name}» destaque y no sumes otro color.`;
  if (style === "Urbano" && tee && bottom) return "Deja la remera por fuera, sin ajustar.";
  if (coat && top && rain < 60 && Math.abs(light(coat) - light(top)) > 0.3) return `Lleva el abrigo abierto para que contraste con ${shirt ? "la camisa" : "la remera"}.`;
  if (top && bottom && top.color === bottom.color) return "Arriba y abajo son del mismo color: alarga la figura.";
  if (top && bottom && Math.abs(light(top) - light(bottom)) < 0.12) return "Los tonos son parecidos: mete un poco la prenda de arriba para marcar la cintura.";
  return null;
}
