"use client";
import { Camera, ChevronLeft, ChevronRight, CloudSun, Download, RotateCw, Save, Settings2, SlidersHorizontal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AVATAR, dibujar, LUGARES, PANZA, SIN_AJUSTE, ubicarCabeza, type Ajuste, type Avatar, type Capa, type Recorte } from "@/lib/avatar";
import { cutout, portrait, processPhoto } from "@/lib/photo";
import { guardarAjuste, guardarAvatar, leerAjustes, leerAvatar, oirAvatar } from "@/lib/store";
import type { Look } from "@/lib/style";
import { suggest } from "@/lib/suggest";
import type { Item } from "@/lib/types";
import { savedDay } from "@/lib/weather";
import Modal from "./Modal";

/** En la app de la PC la cara puede venir ya preparada en un archivo de este equipo; en la web no existe. */
async function localFace() {
  if (location.hostname !== "localhost") return null;
  try {
    const r = await fetch("/mi-cara.png");
    if (!r.ok || !r.headers.get("content-type")?.startsWith("image/")) return null;
    const cara = await r.blob(), bmp = await createImageBitmap(cara), c = document.createElement("canvas"); c.width = W; c.height = H;
    const x = c.getContext("2d")!; x.drawImage(bmp, 0, 0, W, H); bmp.close();
    return { cara, piel: skinTone(x) };
  } catch { return null; }
}

interface Props { items: Item[]; closet: Item[]; avoid: ReadonlySet<string>; look: Look; onClose: () => void; onSave: (items: Item[]) => Promise<void> }

/** Probador: muestra la ropa en un muñeco con las medidas y la cara de la persona, y permite cambiarla ahí mismo. */
export default function AvatarView({ items, closet, avoid, look, onClose, onSave }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [avatar, setAvatar] = useState<Avatar | null>(null);
  const [layers, setLayers] = useState<{ id: string; tipo: Capa["tipo"]; r: Recorte }[] | null>(null);
  const [ready, setReady] = useState<string | null>(null);
  const [fits, setFits] = useState<Record<string, Ajuste>>({});
  const [panel, setPanel] = useState<"avatar" | "ajuste" | null>(null);
  const [slot, setSlot] = useState(1);
  const [face, setFace] = useState<Recorte | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState("");
  const [turn, setTurn] = useState(0);
  const [tip, setTip] = useState("");

  // Una prenda por lugar; null = nada en ese lugar.
  const options = LUGARES.map((l) => closet.filter((i) => l.tipos.includes(i.category)));
  const [chosen, setChosen] = useState<(string | null)[]>(() => LUGARES.map((l, n) => (items.length ? items : n ? closet : []).find((i) => l.tipos.includes(i.category))?.id ?? null));
  const worn = chosen.map((id) => closet.find((i) => i.id === id) ?? null), visible = worn.filter((i) => !!i), key = visible.map((i) => i.id).join();
  const skipped = items.filter((i) => !LUGARES.some((l) => l.tipos.includes(i.category))).map((i) => i.name);
  const current = worn[slot] ?? visible[0] ?? null, fit = (current && fits[current.id]) || SIN_AJUSTE;

  useEffect(() => oirAvatar((a) => setAvatar({ ...AVATAR, ...a })), []);
  useEffect(() => {
    (async () => {
      let a = { ...AVATAR, ...(await leerAvatar().catch(() => null)) };
      if (!a.cara) { const c = await localFace(); if (c) { a = { ...a, ...c }; guardarAvatar(a).catch(() => {}); } else setPanel("avatar"); }
      setAvatar(a);
    })();
  }, []);
  // También cuando llega un cambio de otro equipo.
  useEffect(() => { leerAjustes().then(setFits, () => {}); }, [closet]);
  useEffect(() => {
    let alive = true;
    (async () => {
      const v = [];
      for (const i of closet.filter((x) => key.split(",").includes(x.id))) { const r = await cutout(i.photo, i.id); if (r) v.push({ id: i.id, tipo: i.category, r }); }
      if (alive) { setLayers(v); setReady(key); }
    })();
    return () => { alive = false; };
  }, [key, closet]);
  useEffect(() => {
    if (!avatar || !layers || face) return;
    let alive = true;
    (avatar.cara ? createImageBitmap(avatar.cara).catch(() => null) : Promise.resolve(null)).then((c) => { if (alive && canvas.current) dibujar(canvas.current, avatar, c, layers.map((l) => ({ ...l, ajuste: fits[l.id] }))); });
    return () => { alive = false; };
  }, [avatar, layers, face, fits]);

  function change(v: Partial<Avatar>) { if (!avatar) return; const a = { ...avatar, ...v }; setAvatar(a); guardarAvatar(a).catch(() => setError("No se pudo guardar el avatar en este equipo.")); }
  function refit(v: Partial<Ajuste> | null) {
    if (!current) return;
    const f = { ...fits }, n = v && { ...fit, ...v }; if (n) f[current.id] = n; else delete f[current.id];
    setFits(f); guardarAjuste(current.id, n);
  }
  /** Pasa a la prenda siguiente o anterior de ese lugar; entre la última y la primera queda "Nada". */
  function step(n: number, d: number) {
    const ids = [null, ...options[n].map((i) => i.id)];
    setChosen(chosen.map((c, k) => (k === n ? ids[(ids.indexOf(c) + d + ids.length) % ids.length] : c))); setSlot(n); setSaved(""); setTip("");
  }
  /** Lo viste con una sugerencia para el clima de hoy; cada toque muestra otra. */
  function dress() {
    const day = savedDay(0)?.day, { suggestions: s, missing } = suggest(closet, day ?? { min: 12, max: 20, rain: 10 }, "Casual", Date.now(), 12, undefined, avoid, look);
    if (!s.length) return setTip(missing.length ? `Para vestirte, agrega ${missing.join(", ")}.` : "No hay más combinaciones para hoy.");
    const pick = s[turn % s.length];
    setChosen(LUGARES.map((l) => pick.items.find((i) => l.tipos.includes(i.category))?.id ?? null)); setTurn(turn + 1); setSaved("");
    setTip(`${day ? `Hoy, ${day.min}° a ${day.max}°` : "Clima templado (sin pronóstico guardado)"}: ${pick.reasons[0] ?? "buena combinación"}.${pick.tip ? ` ${pick.tip}` : ""}`);
  }
  async function choose(f?: File) {
    if (!f) return;
    setBusy(true); setError("");
    try { const r = await portrait((await processPhoto(f)).photo); if (r) setFace(r); else setError("No distingo a la persona. Prueba con una foto de frente y con buena luz."); }
    catch (e) { setError(e instanceof Error ? e.message : "No se pudo leer la foto"); }
    setBusy(false);
  }
  function download() {
    const c = document.createElement("canvas"), o = canvas.current!; c.width = o.width; c.height = o.height + 20;
    const x = c.getContext("2d")!; x.fillStyle = "#f4f2ed"; x.fillRect(0, 0, c.width, c.height); x.drawImage(o, 0, 12);
    c.toBlob((b) => { if (!b) return; const a = document.createElement("a"), url = URL.createObjectURL(b); a.href = url; a.download = "mi-conjunto.png"; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000); }, "image/png");
  }
  const toggle = (p: "avatar" | "ajuste") => setPanel(panel === p ? null : p);

  return (
    <Modal title="Así te quedaría" onClose={onClose}>
      {face ? <FaceCrop source={face} onCancel={() => setFace(null)} onDone={(cara, piel) => { setFace(null); setPanel(null); change({ cara, piel }); }} /> : (
        <>
          <div className="relative rounded-3xl bg-gradient-to-b from-white to-[#e9e6df]">
            <canvas ref={canvas} role="img" aria-label={`Avatar con: ${visible.map((i) => i.name).join(", ") || "ropa base"}`} className="mx-auto h-[50dvh] max-w-full object-contain" />
            {ready !== key && <p role="status" className="absolute inset-x-0 bottom-3 mx-auto w-fit rounded-full bg-[#2b2925] px-4 py-1.5 text-sm text-white">Vistiendo al avatar…</p>}
          </div>
          <button className="btn mt-3 w-full" onClick={dress}><CloudSun size={16} />{turn ? "Otra opción para hoy" : "Vísteme para hoy"}</button>
          {tip && <p role="status" className="mt-2 text-center text-sm">{tip}</p>}
          <div className="mt-3 divide-y divide-linea rounded-2xl border border-linea bg-carta">
            {LUGARES.map((l, n) => options[n].length > 0 && (
              <div key={l.nombre} role="group" aria-label={l.nombre} className="flex items-center gap-1 px-1">
                <button className="rounded-full p-2.5 hover:bg-lino" aria-label={`${l.nombre}: anterior`} onClick={() => step(n, -1)}><ChevronLeft size={18} /></button>
                <p className="min-w-0 flex-1 text-center text-sm"><span className="block text-xs text-suave">{l.nombre}</span><span className="block truncate" aria-live="polite">{worn[n]?.name ?? "Nada"}</span></p>
                <button className="rounded-full p-2.5 hover:bg-lino" aria-label={`${l.nombre}: siguiente`} onClick={() => step(n, 1)}><ChevronRight size={18} /></button>
              </div>
            ))}
          </div>
          {avatar && worn[1] && worn[1].category !== "Vestidos" && worn[2] && (
            <div className="mt-3 flex items-center gap-2 text-sm" role="group" aria-label={`Cómo llevar ${worn[1].name}`}><span className="mr-auto">{worn[1].category === "Camisas" ? "Camisa" : "Remera"}</span>
              <button className="chip" aria-pressed={!avatar.dentro} onClick={() => change({ dentro: false })}>Por fuera</button><button className="chip" aria-pressed={!!avatar.dentro} onClick={() => change({ dentro: true })}>Por dentro</button></div>
          )}
          <p className="mt-2 text-xs text-suave">Es un dibujo aproximado para ver colores y combinación; no indica la talla.{skipped.length > 0 && ` No se muestra: ${skipped.join(", ")}.`}{layers && ready === key && visible.length > layers.length && " Alguna foto no se pudo recortar."}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button className="btn2" disabled={visible.length < 2 || saved === key} onClick={() => onSave(visible).then(() => setSaved(key), () => setError("No se pudo guardar el outfit."))}><Save size={16} />{saved === key && key ? "Guardado" : "Guardar outfit"}</button>
            <button className="btn2" disabled={!layers} onClick={download}><Download size={16} />Guardar imagen</button>
            <button className="btn2" aria-expanded={panel === "ajuste"} disabled={!current} onClick={() => toggle("ajuste")}><SlidersHorizontal size={16} />Ajustar prenda</button>
            <button className="btn2" aria-expanded={panel === "avatar"} onClick={() => toggle("avatar")}><Settings2 size={16} />Mi avatar</button>
          </div>

          {panel === "ajuste" && current && (
            <div className="mt-4 space-y-4">
              <div className="flex flex-wrap gap-2" role="group" aria-label="Prenda para ajustar">{LUGARES.map((l, n) => worn[n] && <button key={l.nombre} className="chip" aria-pressed={worn[n].id === current.id} onClick={() => setSlot(n)}>{l.nombre}</button>)}</div>
              <Range label={`Ancho: ${Math.round(fit.ancho * 100)} %`} min={70} max={150} value={fit.ancho * 100} onChange={(v) => refit({ ancho: v / 100 })} />
              {current.category !== "Zapatos" && <Range label={`Largo: ${Math.round(fit.largo * 100)} %`} min={60} max={150} value={fit.largo * 100} onChange={(v) => refit({ largo: v / 100 })} />}
              <button className="btn2 w-full" onClick={() => refit({ giro: ((fit.giro ?? 0) + 1) % 4 })}><RotateCw size={16} />Girar la prenda</button>
              <Range label="Subir o bajar" min={-70} max={70} value={fit.y} onChange={(v) => refit({ y: v })} />
              <button className="btn2 w-full" onClick={() => refit(null)}>Volver al ajuste automático</button>
            </div>
          )}
          {panel === "avatar" && avatar && (
            <div className="mt-4 space-y-4">
              <label className="btn w-full cursor-pointer focus-within:outline-2"><Camera size={16} />{busy ? "Buscando tu cara…" : avatar.cara ? "Cambiar mi cara" : "Poner mi cara"}<input type="file" accept="image/*,.heic,.heif" className="sr-only" disabled={busy} onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ""; }} /></label>
              <p className="text-xs text-suave">Elige una foto de frente. Tu cara y tus medidas se guardan en este equipo y, si lo conectaste, en tu nube privada con clave.</p>
              <Range label={`Altura: ${(avatar.alto / 100).toFixed(2)} m`} min={140} max={210} value={avatar.alto} onChange={(v) => change({ alto: v })} />
              <Range label={`Peso: ${avatar.peso} kg`} min={40} max={150} value={avatar.peso} onChange={(v) => change({ peso: v })} />
              <fieldset><legend className="mb-1.5 text-sm font-medium">Panza</legend><div className="flex flex-wrap gap-2">{PANZA.map((t, n) => <button key={t} type="button" className="chip" aria-pressed={avatar.panza === n} onClick={() => change({ panza: n })}>{t}</button>)}</div></fieldset>
              <label className="flex items-center gap-3 text-sm font-medium">Tono de piel<input type="color" value={avatar.piel} onChange={(e) => change({ piel: e.target.value })} className="h-9 w-14 rounded" /></label>
            </div>
          )}
          {error && <p role="alert" className="mt-3 text-sm text-alerta">{error}</p>}
        </>
      )}
    </Modal>
  );
}

function Range({ label, min, max, value, onChange }: { label: string; min: number; max: number; value: number; onChange: (v: number) => void }) {
  return <label className="block text-sm font-medium">{label}<input type="range" min={min} max={max} value={Math.round(value)} onChange={(e) => onChange(Number(e.target.value))} className="mt-1 w-full accent-pino2" /></label>;
}

const W = 300, H = 400;
/** Tono de piel: el del centro de la cara. */
function skinTone(x: CanvasRenderingContext2D) {
  const px = x.getImageData(W * 0.32, H * 0.45, W * 0.36, H * 0.2).data, v: number[][] = [[], [], []];
  for (let i = 0; i < px.length; i += 16) if (px[i + 3] > 200) v.forEach((c, n) => c.push(px[i + n]));
  return v[0].length ? "#" + v.map((c) => c.sort((a, b) => a - b)[c.length >> 1].toString(16).padStart(2, "0")).join("") : AVATAR.piel;
}
/** Encuadre de la cara en un óvalo: se arrastra y se acerca. */
function FaceCrop({ source, onDone, onCancel }: { source: Recorte; onDone: (cara: Blob, piel: string) => void; onCancel: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null), last = useRef<[number, number] | null>(null);
  const [view, setView] = useState(() => { const c = ubicarCabeza(source.alfa, source.img.width, source.img.height); return { x: c.x, y: c.y, zoom: (H * 0.97) / c.alto }; });
  const [base] = useState(view.zoom);

  useEffect(() => {
    const x = ref.current!.getContext("2d")!;
    x.clearRect(0, 0, W, H); x.save(); x.beginPath(); x.ellipse(W / 2, H / 2, W / 2, H / 2, 0, 0, 7); x.clip();
    x.imageSmoothingQuality = "high"; x.translate(W / 2, H / 2); x.scale(view.zoom, view.zoom); x.drawImage(source.img, -view.x, -view.y); x.restore();
  }, [view, source]);
  function move(e: React.PointerEvent) {
    if (!last.current) return;
    const k = W / ref.current!.getBoundingClientRect().width, dx = (e.clientX - last.current[0]) * k, dy = (e.clientY - last.current[1]) * k;
    last.current = [e.clientX, e.clientY]; setView((v) => ({ ...v, x: v.x - dx / v.zoom, y: v.y - dy / v.zoom }));
  }
  function done() {
    const piel = skinTone(ref.current!.getContext("2d")!);
    ref.current!.toBlob((b) => { if (b) onDone(b, piel); }, "image/png");
  }
  return (
    <div className="text-center">
      <p className="mb-3 text-sm text-suave">Arrastra y acerca hasta que tu cara llene el óvalo, del pelo al mentón.</p>
      <canvas ref={ref} width={W} height={H} aria-label="Encuadre de tu cara" className="mx-auto w-52 cursor-grab touch-none rounded-[50%] bg-carta outline-2 outline-marca"
        onPointerDown={(e) => { last.current = [e.clientX, e.clientY]; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={move} onPointerUp={() => { last.current = null; }} onPointerCancel={() => { last.current = null; }} />
      <label className="mt-4 block text-sm font-medium">Acercar<input type="range" min={0.4} max={3} step={0.01} value={view.zoom / base} onChange={(e) => setView({ ...view, zoom: base * Number(e.target.value) })} className="mt-1 w-full accent-pino2" /></label>
      <div className="mt-4 flex gap-2"><button className="btn2 flex-1" onClick={onCancel}>Cancelar</button><button className="btn flex-1" onClick={done}>Usar esta cara</button></div>
    </div>
  );
}
