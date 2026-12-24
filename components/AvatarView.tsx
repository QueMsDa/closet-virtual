"use client";
import { Camera, Settings2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AVATAR, dibujar, PANZA, sePrueba, ubicarCabeza, type Avatar, type Capa, type Recorte } from "@/lib/avatar";
import { cutout, portrait, processPhoto } from "@/lib/photo";
import { guardarAvatar, leerAvatar } from "@/lib/store";
import type { Item } from "@/lib/types";
import Modal from "./Modal";

/** Muestra la ropa elegida puesta en un muñeco con las medidas y la cara de la persona. */
export default function AvatarView({ items, onClose }: { items: Item[]; onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [avatar, setAvatar] = useState<Avatar | null>(null);
  const [layers, setLayers] = useState<Capa[] | null>(null);
  const [setup, setSetup] = useState(false);
  const [face, setFace] = useState<Recorte | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Una prenda por tipo: si hay dos remeras elegidas, se prueba la primera.
  const [worn] = useState(() => items.filter((i, n) => sePrueba(i.category) && items.findIndex((x) => x.category === i.category) === n));
  const skipped = items.filter((i) => !worn.includes(i)).map((i) => i.name);

  useEffect(() => { leerAvatar().then((a) => { setAvatar({ ...AVATAR, ...a }); if (!a) setSetup(true); }, () => setAvatar(AVATAR)); }, []);
  useEffect(() => {
    let alive = true;
    (async () => {
      const v: Capa[] = [];
      for (const i of worn) { const r = await cutout(i.photo); if (r) v.push({ tipo: i.category, r }); }
      if (alive) setLayers(v);
    })();
    return () => { alive = false; };
  }, [worn]);
  useEffect(() => {
    if (!avatar || !layers || face) return;
    let alive = true;
    (avatar.cara ? createImageBitmap(avatar.cara).catch(() => null) : Promise.resolve(null)).then((c) => { if (alive && canvas.current) dibujar(canvas.current, avatar, c, layers); });
    return () => { alive = false; };
  }, [avatar, layers, face]);

  function change(v: Partial<Avatar>) { if (!avatar) return; const a = { ...avatar, ...v }; setAvatar(a); guardarAvatar(a).catch(() => setError("No se pudo guardar el avatar en este equipo.")); }
  async function choose(f?: File) {
    if (!f) return;
    setBusy(true); setError("");
    try { const r = await portrait((await processPhoto(f)).photo); if (r) setFace(r); else setError("No distingo a la persona. Prueba con una foto de frente y con buena luz."); }
    catch (e) { setError(e instanceof Error ? e.message : "No se pudo leer la foto"); }
    setBusy(false);
  }

  return (
    <Modal title="Así te quedaría" onClose={onClose}>
      {face ? <FaceCrop source={face} onCancel={() => setFace(null)} onDone={(cara, piel) => { setFace(null); change({ cara, piel }); }} /> : (
        <>
          <div className="relative rounded-3xl bg-gradient-to-b from-white to-[#e9e6df]">
            <canvas ref={canvas} role="img" aria-label={`Avatar con: ${worn.map((i) => i.name).join(", ") || "ropa base"}`} className="mx-auto h-[56dvh] max-w-full object-contain" />
            {!layers && <p role="status" className="absolute inset-0 grid place-items-center text-sm text-[#6b665c]">Vistiendo al avatar…</p>}
          </div>
          <p className="mt-2 text-xs text-suave">Es un dibujo aproximado para ver colores y combinación; no indica la talla.{skipped.length > 0 && ` No se muestra: ${skipped.join(", ")}.`}{layers && layers.length < worn.length && " Alguna foto no se pudo recortar."}</p>
          <button className="btn2 mt-3 w-full" aria-expanded={setup} onClick={() => setSetup(!setup)}><Settings2 size={16} />Mi avatar</button>
          {setup && avatar && (
            <div className="mt-3 space-y-4">
              <label className="btn w-full cursor-pointer focus-within:outline-2"><Camera size={16} />{busy ? "Buscando tu cara…" : avatar.cara ? "Cambiar mi cara" : "Poner mi cara"}<input type="file" accept="image/*,.heic,.heif" className="sr-only" disabled={busy} onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ""; }} /></label>
              <p className="text-xs text-suave">Elige una foto de frente. Tu cara y tus medidas quedan solo en este equipo.</p>
              <label className="block text-sm font-medium">Altura: {(avatar.alto / 100).toFixed(2)} m<input type="range" min={140} max={210} value={avatar.alto} onChange={(e) => change({ alto: Number(e.target.value) })} className="mt-1 w-full accent-pino2" /></label>
              <label className="block text-sm font-medium">Peso: {avatar.peso} kg<input type="range" min={40} max={150} value={avatar.peso} onChange={(e) => change({ peso: Number(e.target.value) })} className="mt-1 w-full accent-pino2" /></label>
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

const W = 300, H = 400;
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
    // Tono de piel: el del centro de la cara.
    const px = ref.current!.getContext("2d")!.getImageData(W * 0.32, H * 0.45, W * 0.36, H * 0.2).data, v: number[][] = [[], [], []];
    for (let i = 0; i < px.length; i += 16) if (px[i + 3] > 200) v.forEach((c, n) => c.push(px[i + n]));
    const piel = v[0].length ? "#" + v.map((c) => c.sort((a, b) => a - b)[c.length >> 1].toString(16).padStart(2, "0")).join("") : AVATAR.piel;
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
