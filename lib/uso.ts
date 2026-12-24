import type { Item } from "./types.ts";

const DAY = 86_400_000;
export const dayKey = (t: number) => new Date(t).toLocaleDateString("en-CA");
/** Usos con fecha. Las prendas de versiones anteriores solo recuerdan el último. */
export const wears = (i: Item): number[] => i.usos ?? (i.lastWorn ? [i.lastWorn] : []);

/** Anota el uso de hoy. Tocar dos veces el mismo día no cuenta doble. */
export function wearToday(i: Item, now: number): Item {
  const u = wears(i);
  if (u.some((t) => dayKey(t) === dayKey(now))) return i;
  return { ...i, usos: [...u, now].slice(-400), worn: i.worn + 1, lastWorn: now };
}

export function summary(items: Item[], now: number) {
  const recent = items.filter((i) => i.lastWorn && now - i.lastWorn < 30 * DAY).length;
  const idle = (i: Item) => now - (i.lastWorn ?? i.createdAt);
  const forgotten = items.filter((i) => idle(i) > 30 * DAY).sort((a, b) => idle(b) - idle(a));
  const top = items.filter((i) => i.worn > 0).sort((a, b) => b.worn - a.worn).slice(0, 5);
  const days = new Map<string, { at: number; items: Item[] }>();
  for (const i of items) for (const t of wears(i)) {
    const d = days.get(dayKey(t)) ?? { at: t, items: [] };
    if (!d.items.includes(i)) d.items.push(i);
    days.set(dayKey(t), d);
  }
  return { recent, forgotten, top, history: [...days.values()].sort((a, b) => b.at - a.at) };
}
