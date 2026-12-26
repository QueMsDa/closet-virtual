"use client";
import { useState } from "react";
import type { Look } from "@/lib/style";
import { planTrip } from "@/lib/suggest";
import { OCCASIONS, type DayWeather, type Item, type Occasion } from "@/lib/types";
import { forecast, searchPlace } from "@/lib/weather";
import Modal from "./Modal";
import Photo from "./Photo";

interface Saved { place: string; start: string; days: DayWeather[]; plan: string[][]; pack: string[]; done: string[] }
const KEY = "maleta", HORIZON = 15;
const iso = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString("en-CA"); };
const load = (): Saved | null => { try { return JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { return null; } };

export default function Trip({ items, avoid, look, onClose }: { items: Item[]; avoid: ReadonlySet<string>; look: Look; onClose: () => void }) {
  const [trip, setTrip] = useState<Saved | null>(load);
  const [city, setCity] = useState("");
  const [start, setStart] = useState(() => iso(1));
  const [length, setLength] = useState(3);
  const [occasion, setOccasion] = useState<Occasion>("Casual");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const byId = new Map(items.map((i) => [i.id, i]));

  function store(t: Saved | null) {
    setTrip(t);
    if (t) localStorage.setItem(KEY, JSON.stringify(t)); else localStorage.removeItem(KEY);
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    try {
      const p = await searchPlace(city.trim());
      if (!p) setError("No encontré esa ciudad.");
      else {
        const f = await forecast(p, HORIZON + 1), from = f.dates.indexOf(start);
        const days = from < 0 ? [] : f.days.slice(from, from + length);
        const { plan, pack } = planTrip(items, days, occasion, undefined, avoid, look);
        if (days.length < length) setError("El pronóstico solo llega a 15 días. Elige fechas más cercanas o menos días.");
        else if (!pack.length) setError("Faltan prendas para armar conjuntos: agrega al menos una de arriba y una de abajo.");
        else store({ place: p.name, start, days, plan: plan.map((x) => (x ?? []).map((i) => i.id)), pack: pack.map((i) => i.id), done: [] });
      }
    } catch { setError("Necesitas internet para ver el clima del destino."); }
    setBusy(false);
  }

  if (!trip) return (
    <Modal title="Armar maleta" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <label className="block text-sm font-medium">¿A dónde viajas?<input className="campo mt-1 font-normal" required placeholder="Ej.: Arequipa" value={city} onChange={(e) => setCity(e.target.value)} /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-medium">Primer día<input type="date" className="campo mt-1 font-normal" required min={iso(0)} max={iso(HORIZON)} value={start} onChange={(e) => setStart(e.target.value)} /></label>
          <label className="block text-sm font-medium">Días<select className="campo mt-1 font-normal" value={length} onChange={(e) => setLength(Number(e.target.value))}>{Array.from({ length: 14 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select></label>
        </div>
        <fieldset><legend className="mb-1.5 text-sm font-medium">¿Para qué viajas?</legend>
          <div className="flex flex-wrap gap-2">{OCCASIONS.map((o) => <button key={o} type="button" className="chip" aria-pressed={occasion === o} onClick={() => setOccasion(o)}>{o}</button>)}</div>
        </fieldset>
        {error && <p role="alert" className="text-sm text-alerta">{error}</p>}
        <button className="btn w-full py-3" disabled={busy}>{busy ? "Consultando el clima…" : "Armar maleta"}</button>
      </form>
    </Modal>
  );

  const pack = trip.pack.map((id) => byId.get(id)).filter((i) => !!i);
  const [y, m, d] = trip.start.split("-").map(Number);
  return (
    <Modal title={`Maleta para ${trip.place}`} onClose={onClose}>
      <p className="mb-3 text-sm text-suave">{trip.days.length} {trip.days.length === 1 ? "día" : "días"} con {pack.length} prendas. Marca lo que ya guardaste.</p>
      <ul className="space-y-2">
        {pack.map((i) => (
          <li key={i.id}><label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-linea bg-carta p-2 pr-4 has-checked:opacity-55">
            <Photo blob={i.photo} alt="" className="size-14 rounded-xl" /><span className="mr-auto text-sm">{i.name}</span>
            <input type="checkbox" className="size-5 accent-pino" checked={trip.done.includes(i.id)} onChange={() => store({ ...trip, done: trip.done.includes(i.id) ? trip.done.filter((x) => x !== i.id) : [...trip.done, i.id] })} />
          </label></li>
        ))}
      </ul>
      <h3 className="mt-5 mb-2 font-medium">Qué usar cada día</h3>
      <ul className="space-y-2">
        {trip.plan.map((ids, n) => (
          <li key={n} className="rounded-2xl border border-linea bg-carta p-3">
            <p className="mb-2 flex justify-between gap-2 text-sm"><span className="first-letter:uppercase">{new Date(y, m - 1, d + n).toLocaleDateString("es-PE", { weekday: "long", day: "numeric" })}</span><span className="text-suave tabular-nums">{trip.days[n].max}° / {trip.days[n].min}° · {trip.days[n].rain} %</span></p>
            <div className="flex flex-wrap gap-2">{ids.map((id) => byId.get(id)).filter((i) => !!i).map((i) => <Photo key={i.id} blob={i.photo} alt={i.name} className="size-14 rounded-xl" />)}</div>
          </li>
        ))}
      </ul>
      <button className="btn2 mt-4 w-full" onClick={() => store(null)}>Armar otra maleta</button>
    </Modal>
  );
}
