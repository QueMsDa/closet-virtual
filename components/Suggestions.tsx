"use client";
import { Check, CloudRain, MapPin, RefreshCw, Save, Thermometer, WifiOff } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { suggest } from "@/lib/suggest";
import { OCCASIONS, type DayWeather, type Item, type Occasion } from "@/lib/types";
import { fetchWeather, getPlace, savedDay, searchPlace } from "@/lib/weather";
import Photo from "./Photo";

const MANUAL: Record<string, DayWeather> = { Calor: { min: 17, max: 27, rain: 0 }, Templado: { min: 12, max: 20, rain: 10 }, Frío: { min: 3, max: 12, rain: 20 }, Lluvia: { min: 8, max: 16, rain: 90 } };

interface Props { items: Item[]; onWear: (ids: string[]) => Promise<void>; onSave: (items: Item[]) => Promise<void> }

export default function Suggestions({ items, onWear, onSave }: Props) {
  const [offset, setOffset] = useState(0);
  const [manual, setManual] = useState<string | null>(null);
  const [occasion, setOccasion] = useState<Occasion>("Casual");
  const [skip, setSkip] = useState(0);
  const [status, setStatus] = useState<"cargando" | "ok" | "sin">("cargando");
  const [msg, setMsg] = useState("");
  const [city, setCity] = useState("");
  const [now] = useState(() => Date.now());

  const load = useCallback((work: () => Promise<unknown>) => {
    work().then(() => { setStatus("ok"); setMsg(""); }, () => setStatus("sin"));
  }, []);
  useEffect(() => {
    const go = () => load(() => fetchWeather(getPlace()));
    go();
    window.addEventListener("online", go);
    return () => window.removeEventListener("online", go);
  }, [load]);

  const saved = status === "cargando" ? null : savedDay(offset);
  const day = manual ? MANUAL[manual] : saved?.day ?? null;
  const key = day ? `${day.min}/${day.max}/${day.rain}` : "";
  const result = useMemo(() => {
    if (!key) return null;
    const [min, max, rain] = key.split("/").map(Number);
    return suggest(items, { min, max, rain }, occasion, now, 12);
  }, [items, key, occasion, now]);
  const list = result?.suggestions ?? [];
  const page = list.length ? Array.from({ length: Math.min(3, list.length) }, (_, i) => list[(skip + i) % list.length]) : [];

  function changeCity(e: React.FormEvent) {
    e.preventDefault();
    if (!city.trim()) return;
    searchPlace(city.trim()).then((p) => {
      if (!p) return setMsg("No encontré esa ciudad");
      setCity(""); setManual(null); load(() => fetchWeather(p));
    }, () => setMsg("Necesitas internet para cambiar de ciudad"));
  }
  function locate() {
    if (!navigator.geolocation) return setMsg("Este dispositivo no da la ubicación");
    navigator.geolocation.getCurrentPosition(
      (p) => { setManual(null); load(() => fetchWeather({ name: "Mi ubicación", lat: Number(p.coords.latitude.toFixed(2)), lon: Number(p.coords.longitude.toFixed(2)) })); },
      () => setMsg("No se pudo obtener tu ubicación. Escribe tu ciudad."));
  }

  return (
    <div className="space-y-5">
      <section className="rounded-3xl bg-pino p-5 text-white sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm text-white/80">{manual ? "Clima elegido a mano" : saved?.w.place ?? "Clima"}</p>
            {day ? (
              <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-3xl font-semibold tabular-nums">
                <span>{day.max}° <span className="text-white/70">/ {day.min}°</span></span>
                <span className="flex items-center gap-1.5 text-base font-normal"><CloudRain size={18} />{day.rain} % de lluvia</span>
              </p>
            ) : <p className="mt-1 text-lg">{status === "cargando" ? "Consultando el clima…" : "Sin pronóstico guardado. Elige cómo está el día:"}</p>}
            {status === "sin" && !manual && saved && <p className="mt-2 flex items-center gap-1.5 text-sm text-white/80"><WifiOff size={14} />Sin internet: uso el pronóstico guardado el {new Date(saved.w.at).toLocaleDateString("es-PE", { day: "numeric", month: "long" })}</p>}
          </div>
          <form onSubmit={changeCity} className="flex w-full gap-2 sm:w-auto">
            <input aria-label="Ciudad" value={city} onChange={(e) => setCity(e.target.value)} placeholder="Cambiar ciudad" className="min-w-0 flex-1 rounded-full bg-white/15 px-4 py-2 text-base placeholder:text-white/70 sm:w-40 sm:text-sm" />
            <button className="rounded-full bg-white/15 px-4 text-sm hover:bg-white/25">Buscar</button>
            <button type="button" onClick={locate} aria-label="Usar mi ubicación" className="rounded-full bg-white/15 p-2.5 hover:bg-white/25"><MapPin size={16} /></button>
          </form>
        </div>
        {msg && <p role="status" className="mt-3 text-sm">{msg}</p>}
      </section>

      <div className="flex flex-wrap gap-x-6 gap-y-3">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Día o clima">
          {["Hoy", "Mañana"].map((d, i) => <button key={d} className="chip" aria-pressed={!manual && offset === i} onClick={() => { setManual(null); setOffset(i); setSkip(0); }}>{d}</button>)}
          <Thermometer size={16} className="text-suave" aria-hidden />
          {Object.keys(MANUAL).map((m) => <button key={m} className="chip" aria-pressed={manual === m} onClick={() => { setManual(m); setSkip(0); }}>{m}</button>)}
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Ocasión">
          {OCCASIONS.map((o) => <button key={o} className="chip" aria-pressed={occasion === o} onClick={() => { setOccasion(o); setSkip(0); }}>{o}</button>)}
        </div>
      </div>

      {result && result.missing.length > 0 && <p className="rounded-2xl border border-linea bg-white p-4 text-sm">{list.length ? "Para mejores conjuntos te falta agregar " : "Para poder sugerirte un conjunto, agrega "}{result.missing.join(", ")}.</p>}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {page.map((s) => <Card key={s.items.map((i) => i.id).join()} s={s} onWear={onWear} onSave={onSave} />)}
      </div>
      {list.length > 3 && <button className="btn2" onClick={() => setSkip((n) => (n + 3) % list.length)}><RefreshCw size={16} />Ver otras opciones</button>}
    </div>
  );
}

function Card({ s, onWear, onSave }: { s: { items: Item[]; reasons: string[] } } & Pick<Props, "onWear" | "onSave">) {
  const [saved, setSaved] = useState(false);
  return (
    <article className="flex flex-col rounded-3xl border border-linea bg-white p-4">
      <div className="grid grid-cols-2 gap-2">
        {s.items.map((i, n) => (
          <figure key={i.id} className={s.items.length % 2 && n === 0 ? "col-span-2" : ""}>
            <Photo blob={i.photo} alt={i.name} className="h-36 w-full rounded-xl bg-lino" />
            <figcaption className="mt-1 truncate text-xs text-suave">{i.name}</figcaption>
          </figure>
        ))}
      </div>
      <ul className="my-3 space-y-1 text-sm">{s.reasons.map((r) => <li key={r} className="flex gap-2"><Check size={16} className="mt-0.5 shrink-0 text-pino2" />{r}</li>)}</ul>
      <div className="mt-auto flex flex-wrap gap-2">
        <button className="btn flex-1" onClick={() => onWear(s.items.map((i) => i.id))}>Me lo pongo</button>
        <button className="btn2" disabled={saved} onClick={() => onSave(s.items).then(() => setSaved(true))}><Save size={16} />{saved ? "Guardado" : "Guardar"}</button>
      </div>
    </article>
  );
}
