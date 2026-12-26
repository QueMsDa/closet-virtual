"use client";
import { Check, CloudRain, Luggage, MapPin, RefreshCw, Save, Sparkles, Thermometer, ThumbsDown, UserRound, WifiOff, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ENOUGH, STYLE_INFO, STYLES, styleMatch, type Look, type Style } from "@/lib/style";
import { planWeek, suggest } from "@/lib/suggest";
import { OCCASIONS, type DayWeather, type Item, type Occasion } from "@/lib/types";
import { fetchWeather, getPlace, savedDay, searchPlace } from "@/lib/weather";
import Photo from "./Photo";
import Trip from "./Trip";

const MANUAL: Record<string, DayWeather> = { Calor: { min: 17, max: 27, rain: 0 }, Templado: { min: 12, max: 20, rain: 10 }, Frío: { min: 3, max: 12, rain: 20 }, Lluvia: { min: 8, max: 16, rain: 90 } };

interface Props { items: Item[]; pinned: string | null; avoid: ReadonlySet<string>; look: Look; onStyle: (s: Style) => void; onReject: (base: string) => void; onForgive: () => void; onUnpin: () => void; onWear: (ids: string[]) => Promise<void>; onSave: (items: Item[]) => Promise<void>; onTry: (items: Item[]) => void }

export default function Suggestions({ items, pinned, avoid, look, onStyle, onReject, onForgive, onUnpin, onWear, onSave, onTry }: Props) {
  const [offset, setOffset] = useState(0);
  const [manual, setManual] = useState<string | null>(null);
  const [occasion, setOccasion] = useState<Occasion>("Casual");
  const [trip, setTrip] = useState(false);
  const [week, setWeek] = useState(false);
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
    return suggest(items, { min, max, rain }, occasion, now, 12, pinned ?? undefined, avoid, look);
  }, [items, key, occasion, now, pinned, avoid, look]);
  const fixed = items.find((i) => i.id === pinned);
  const showWeek = week && !manual && !fixed;
  const forecast = showWeek && status !== "cargando" ? [0, 1, 2, 3, 4, 5, 6].flatMap((n) => { const d = savedDay(n)?.day; return d ? [{ n, d }] : []; }) : [];
  const plan = planWeek(items, forecast.map((f) => f.d), occasion, now, avoid, look);
  const list = result?.suggestions ?? [];
  const page = list.length ? Array.from({ length: Math.min(3, list.length) }, (_, i) => list[(skip + i) % list.length]) : [];

  const shown = showWeek ? plan.flatMap((s) => s ?? []) : page;
  const short = look.style !== "A mi gusto" && shown.length > 0 && !shown.some((s) => styleMatch(s.items, look.style) >= ENOUGH);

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
      {trip && <Trip items={items} avoid={avoid} look={look} onClose={() => setTrip(false)} />}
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
          {["Hoy", "Mañana"].map((d, i) => <button key={d} className="chip" aria-pressed={!manual && !showWeek && offset === i} onClick={() => { setManual(null); setWeek(false); setOffset(i); setSkip(0); }}>{d}</button>)}
          <button className="chip" aria-pressed={showWeek} onClick={() => { setManual(null); setOffset(0); setWeek(true); onUnpin(); }}>Semana</button>
          <button className="chip flex items-center gap-1.5" onClick={() => setTrip(true)}><Luggage size={14} />Maleta</button>
          <Thermometer size={16} className="text-suave" aria-hidden />
          {Object.keys(MANUAL).map((m) => <button key={m} className="chip" aria-pressed={manual === m} onClick={() => { setManual(m); setSkip(0); }}>{m}</button>)}
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Ocasión">
          {OCCASIONS.map((o) => <button key={o} className="chip" aria-pressed={occasion === o} onClick={() => { setOccasion(o); setSkip(0); }}>{o}</button>)}
        </div>
      </div>

      <section aria-labelledby="estilo">
        <h2 id="estilo" className="mb-2 flex items-center gap-1.5 text-sm font-medium"><Sparkles size={16} className="text-marca" />Mi estilo</h2>
        <div className="flex flex-wrap gap-2" role="group" aria-labelledby="estilo">
          {STYLES.map((s) => <button key={s} className="chip" aria-pressed={look.style === s} onClick={() => { onStyle(s); setSkip(0); }}>{s}</button>)}
        </div>
        <p className="mt-2 text-sm text-suave">{STYLE_INFO[look.style].about}{look.style === "A mi gusto" && look.taste.sure < 0.5 && " Todavía te conozco poco: marca favoritas y toca «Me lo pongo»."}</p>
      </section>

      {fixed && (
        <div className="flex items-center gap-3 rounded-2xl border border-linea bg-carta p-2 pr-3">
          <Photo blob={fixed.photo} alt="" className="size-12 rounded-xl" />
          <p className="mr-auto text-sm">Combinando con <strong className="font-medium">{fixed.name}</strong></p>
          <button className="btn2" onClick={onUnpin}><X size={16} />Quitar</button>
        </div>
      )}

      {result && result.missing.length > 0 && <p className="rounded-2xl border border-linea bg-carta p-4 text-sm">{list.length ? "Para mejores conjuntos te falta agregar " : "Para poder sugerirte un conjunto, agrega "}{result.missing.join(", ")}.</p>}

      {short && <p className="rounded-2xl border border-linea bg-carta p-4 text-sm">Con la ropa disponible esto es lo más cercano a {look.style.toLowerCase()}. {STYLE_INFO[look.style].need}</p>}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {showWeek ? forecast.map(({ n, d }, i) => {
          const s = plan[i], date = new Date(now + n * 86_400_000).toLocaleDateString("es-PE", { weekday: "long", day: "numeric" });
          return s && <Card key={n + s.items.map((x) => x.id).join()} s={s} title={n === 0 ? "Hoy" : n === 1 ? "Mañana" : date} detail={`${d.max}° / ${d.min}° · ${d.rain} % de lluvia`} onWear={n === 0 ? onWear : undefined} onTry={onTry} onSave={onSave} onReject={onReject} />;
        }) : page.map((s) => <Card key={s.items.map((i) => i.id).join()} s={s} onWear={onWear} onTry={onTry} onSave={onSave} onReject={onReject} />)}
      </div>
      {!showWeek && list.length > 3 && <button className="btn2" onClick={() => setSkip((n) => (n + 3) % list.length)}><RefreshCw size={16} />Ver otras opciones</button>}
      {avoid.size > 0 && <p className="text-sm text-suave">{result && !list.length && !result.missing.length ? "Descartaste todas las combinaciones para este día. " : `${avoid.size} ${avoid.size === 1 ? "combinación descartada" : "combinaciones descartadas"}. `}<button className="underline underline-offset-4" onClick={onForgive}>Volver a mostrarlas</button></p>}
    </div>
  );
}

function Card({ s, title, detail, onWear, onSave, onReject, onTry }: { onTry: Props["onTry"]; s: { items: Item[]; reasons: string[]; tip?: string; base: string }; onReject: Props["onReject"]; title?: string; detail?: string; onWear?: Props["onWear"]; onSave: Props["onSave"] }) {
  const [saved, setSaved] = useState(false);
  return (
    <article className="flex flex-col rounded-3xl border border-linea bg-carta p-4">
      {title && <div className="mb-3 flex items-baseline justify-between gap-2"><h2 className="font-medium first-letter:uppercase">{title}</h2><p className="text-xs text-suave tabular-nums">{detail}</p></div>}
      <div className="grid grid-cols-2 gap-2">
        {s.items.map((i, n) => (
          <figure key={i.id} className={s.items.length % 2 && n === 0 ? "col-span-2" : ""}>
            <Photo blob={i.photo} alt={i.name} className="h-36 w-full rounded-xl bg-lino" />
            <figcaption className="mt-1 truncate text-xs text-suave">{i.name}</figcaption>
          </figure>
        ))}
      </div>
      <ul className="my-3 space-y-1 text-sm">{s.reasons.map((r) => <li key={r} className="flex gap-2"><Check size={16} className="mt-0.5 shrink-0 text-marca" />{r}</li>)}</ul>
      {s.tip && <p className="mb-3 flex gap-2 rounded-xl bg-lino p-3 text-sm"><Sparkles size={16} className="mt-0.5 shrink-0 text-marca" />{s.tip}</p>}
      <button className="btn2 mt-auto mb-2 w-full" onClick={() => onTry(s.items)}><UserRound size={16} />Ver en mí</button>
      <div className="flex flex-wrap gap-2">
        {onWear && <button className="btn flex-1" onClick={() => onWear(s.items.map((i) => i.id))}>Me lo pongo</button>}
        <button className={`btn2 ${onWear ? "" : "flex-1"}`} disabled={saved} onClick={() => onSave(s.items).then(() => setSaved(true))}><Save size={16} />{saved ? "Guardado" : "Guardar"}</button>
        <button className="btn2 !px-3" aria-label="No me gusta" title="No me gusta: no volver a sugerir" onClick={() => onReject(s.base)}><ThumbsDown size={16} /></button>
      </div>
    </article>
  );
}
