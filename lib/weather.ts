import type { DayWeather, Weather } from "./types";

const KEY = "clima", PLACE = "lugar";
export interface Place { name: string; lat: number; lon: number }
const CUSCO: Place = { name: "Cusco", lat: -13.53, lon: -71.94 };

function read<T>(k: string): T | null {
  try { return JSON.parse(localStorage.getItem(k) ?? "null") as T | null; } catch { return null; }
}
export const getPlace = () => read<Place>(PLACE) ?? CUSCO;

async function json(url: string) {
  const r = await fetch(url, { signal: AbortSignal.timeout(9000) });
  if (!r.ok) throw new Error("clima");
  return r.json();
}

export async function searchPlace(q: string): Promise<Place | null> {
  const d = await json(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=es&name=${encodeURIComponent(q)}`);
  const p = d.results?.[0];
  return p ? { name: p.name, lat: p.latitude, lon: p.longitude } : null;
}

export async function fetchWeather(p: Place): Promise<Weather> {
  const d = await json(`https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lon}&daily=apparent_temperature_max,apparent_temperature_min,precipitation_probability_max&timezone=auto&forecast_days=7`);
  const x = d.daily;
  const days: DayWeather[] = x.time.map((_: string, i: number) => ({
    max: Math.round(x.apparent_temperature_max[i]), min: Math.round(x.apparent_temperature_min[i]), rain: x.precipitation_probability_max[i] ?? 0,
  }));
  const w: Weather = { place: p.name, at: Date.now(), days, firstDate: x.time[0] };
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
