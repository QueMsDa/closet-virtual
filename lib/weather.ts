import type { DayWeather, Weather } from "./types";

const KEY = "clima", PLACE = "lugar";
export interface Place { name: string; lat: number; lon: number }
const CUSCO: Place = { name: "Cusco", lat: -13.53, lon: -71.94 };

function read<T>(k: string): T | null {
  try { return JSON.parse(localStorage.getItem(k) ?? "null") as T | null; } catch { return null; }
}
export const getPlace = () => read<Place>(PLACE) ?? CUSCO;

async function json(url: string) {
  const corte = new AbortController(), reloj = setTimeout(() => corte.abort(), 9000);
  const r = await fetch(url, { signal: corte.signal }).finally(() => clearTimeout(reloj));
  if (!r.ok) throw new Error("clima");
  return r.json();
}

export async function searchPlace(q: string): Promise<Place | null> {
  const d = await json(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=es&name=${encodeURIComponent(q)}`);
  const p = d.results?.[0];
  return p ? { name: p.name, lat: p.latitude, lon: p.longitude } : null;
}

/** Pronóstico de un lugar, sin guardarlo (hasta 16 días). */
export async function forecast(p: Place, days = 7): Promise<{ days: DayWeather[]; dates: string[] }> {
  const x = (await json(`https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lon}&daily=apparent_temperature_max,apparent_temperature_min,precipitation_probability_max&timezone=auto&forecast_days=${days}`)).daily;
  const all = (x.time as string[]).map((date, i) => ({ date, max: x.apparent_temperature_max[i], min: x.apparent_temperature_min[i], rain: x.precipitation_probability_max[i] ?? 0 })).filter((d) => d.max !== null && d.min !== null);
  return { dates: all.map((d) => d.date), days: all.map((d) => ({ max: Math.round(d.max), min: Math.round(d.min), rain: d.rain })) };
}

export async function fetchWeather(p: Place): Promise<Weather> {
  const f = await forecast(p);
  const w: Weather = { place: p.name, at: Date.now(), days: f.days, firstDate: f.dates[0] };
  localStorage.setItem(KEY, JSON.stringify(w));
  localStorage.setItem(PLACE, JSON.stringify(p));
  return w;
}

/** Pronóstico guardado: se bajan 7 días, así que sirve varios días sin internet. */
export function savedDay(offset: number): { day: DayWeather; w: Weather } | null {
  const w = read<Weather>(KEY);
  if (!w) return null;
  const today = new Date();
  const [y, m, d] = w.firstDate.split("-").map(Number);
  const i = Math.round((Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) - Date.UTC(y, m - 1, d)) / 86_400_000) + offset;
  return w.days[i] ? { day: w.days[i], w } : null;
}
