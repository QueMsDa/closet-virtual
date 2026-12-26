"use client";
import { Camera, Eraser, RotateCw, Sparkles, Undo2, Trash2, WashingMachine } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { nuevoId } from "@/lib/id";
import { COLOR_NAMES } from "@/lib/colors";
import { processPhoto, removeBackground, rotate } from "@/lib/photo";
import { leerOriginal, type Original } from "@/lib/store";
import { autoName, CATEGORIES, defaultWarmth, OCCASIONS, type Category, type Item, type Occasion, type Warmth } from "@/lib/types";
import Modal from "./Modal";
import Photo from "./Photo";

const WARMTH: [Warmth, string][] = [[1, "Fresca"], [2, "Intermedia"], [3, "Abrigada"]];

interface Props { item: Item | null; onClose: () => void; onSave: (i: Item, original: Original | null) => Promise<void>; onDelete: (id: string) => Promise<void>; onMany: (f: File[]) => void; onCombine: (i: Item) => void; onWash: (i: Item) => void }

export default function ItemForm({ item, onClose, onSave, onDelete, onMany, onCombine, onWash }: Props) {
  const [photo, setPhoto] = useState<Blob | null>(item?.photo ?? null);
  const [name, setName] = useState(item?.name ?? "");
  const [category, setCategory] = useState<Category>(item?.category ?? "Remeras");
  const [color, setColor] = useState(item?.color ?? "Negro");
  const [warmth, setWarmth] = useState<Warmth>(item?.warmth ?? 1);
  const [occasions, setOccasions] = useState<Occasion[]>(item?.occasions ?? ["Casual"]);
  const [original, setOriginal] = useState<{ photo: Blob; color: string } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [erasing, setErasing] = useState(false);
  const turnOf = useRef(0); // descarta el resultado si la foto cambió mientras tanto
  const typeChosen = useRef(!!item); // no cambia el tipo que ya eligió la persona
  const [confirm, setConfirm] = useState(false);

  const id = item?.id;
  useEffect(() => { if (id) leerOriginal(id).then((o) => { if (o && !turnOf.current) setOriginal(o); }, () => {}); }, [id]);

  async function choose(f?: File) {
    if (!f) return;
    const n = ++turnOf.current;
    setBusy(true); setError(""); setErasing(false);
    let r;
    try { r = await processPhoto(f); setPhoto(r.photo); setColor(r.color); setOriginal(null); }
    catch (e) { setError(e instanceof Error ? e.message : "No se pudo leer la foto"); }
    setBusy(false);
    if (r && n === turnOf.current) await clean(r, true);
  }

  /** Se puede guardar sin esperar: en ese caso queda la foto original. */
  async function clean(from: { photo: Blob; color: string }, auto: boolean) {
    const n = ++turnOf.current;
    setErasing(true); setError("");
    const r = await removeBackground(from.photo).catch(() => null);
    if (n !== turnOf.current) return;
    setErasing(false);
    if (r) { setOriginal(from); setPhoto(r.photo); setColor((c) => (c === from.color ? r.color : c)); if (r.category && !typeChosen.current) { setCategory(r.category); setWarmth(defaultWarmth(r.category)); } }
    else if (!auto) setError("No se distingue bien la prenda. Prueba con más luz y con la prenda sola en la foto.");
  }
  async function turn() {
    if (!photo) return;
    turnOf.current++;
    setBusy(true);
    try { setPhoto(await rotate(photo)); if (original) setOriginal({ ...original, photo: await rotate(original.photo) }); } catch { setError("No se pudo girar la foto"); }
    setBusy(false);
  }
  async function erase() {
    if (!photo) return;
    turnOf.current++;
    if (original) { setPhoto(original.photo); setColor(original.color); return setOriginal(null); }
    await clean({ photo, color }, false);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!photo) return setError("Elige una foto de la prenda");
    setBusy(true); setError("");
    try {
      await onSave({
        ...item, // conserva lo que no se edita aquí, como el ajuste del avatar
        id: item?.id ?? nuevoId(), name: name.trim() || autoName(category, color), category, color, warmth, occasions, photo,
        favorite: item?.favorite ?? false, washing: item?.washing ?? false, worn: item?.worn ?? 0, lastWorn: item?.lastWorn ?? null, usos: item?.usos, createdAt: item?.createdAt ?? Date.now(),
      }, original);
    } catch { setError("No se pudo guardar. Puede que el dispositivo no tenga espacio."); setBusy(false); }
  }

  return (
    <Modal title={item ? "Editar prenda" : "Agregar prenda"} onClose={onClose}>
      {item && (
        <div className="mb-4 grid grid-cols-2 gap-2">
          {!["Otro"].includes(item.category) && <button type="button" className="btn2" onClick={() => onCombine(item)}><Sparkles size={16} />Combinar</button>}
          <button type="button" className="btn2" aria-pressed={!!item.washing} onClick={() => onWash(item)}><WashingMachine size={16} />{item.washing ? "Ya está limpia" : "En lavado"}</button>
        </div>
      )}
      <form onSubmit={submit} className="space-y-4">
        <label className="flex h-52 w-full cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-2xl border-2 border-dashed border-linea bg-carta text-sm text-suave focus-within:border-pino2 hover:border-pino2">
          {photo ? <Photo blob={photo} alt="Foto elegida" className="h-full w-full !object-contain" /> : <><Camera size={30} />{busy ? "Preparando la foto…" : item ? "Cambiar la foto" : "Elige una o varias fotos"}</>}
          <input type="file" accept="image/*,.heic,.heif" multiple={!item} className="sr-only" onChange={(e) => { const f = [...(e.target.files ?? [])]; if (f.length > 1) onMany(f); else choose(f[0]); }} />
        </label>
        {photo && <div className="flex gap-2"><button type="button" className="btn2 flex-1" disabled={busy || erasing} onClick={erase}>{erasing ? "Quitando el fondo…" : original ? <><Undo2 size={16} />Volver a la foto original</> : <><Eraser size={16} />Quitar el fondo</>}</button><button type="button" className="btn2" disabled={busy || erasing} onClick={turn}><RotateCw size={16} />Girar</button></div>}
        <label className="block text-sm font-medium">Nombre (opcional)
          <input className="campo mt-1 font-normal" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Ej.: camisa celeste de lino" />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-medium">Tipo
            <select className="campo mt-1 font-normal" value={category} onChange={(e) => { const c = e.target.value as Category; typeChosen.current = true; setCategory(c); setWarmth(defaultWarmth(c)); }}>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className="block text-sm font-medium">Color
            <select className="campo mt-1 font-normal" value={color} onChange={(e) => setColor(e.target.value)}>
              {COLOR_NAMES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
        </div>
        <fieldset><legend className="mb-1.5 text-sm font-medium">¿Qué tanto abriga?</legend>
          <div className="flex flex-wrap gap-2">{WARMTH.map(([v, l]) => <button key={v} type="button" className="chip" aria-pressed={warmth === v} onClick={() => setWarmth(v)}>{l}</button>)}</div>
        </fieldset>
        <fieldset><legend className="mb-1.5 text-sm font-medium">¿Para qué la usas?</legend>
          <div className="flex flex-wrap gap-2">{OCCASIONS.map((o) => <button key={o} type="button" className="chip" aria-pressed={occasions.includes(o)} onClick={() => setOccasions((p) => (p.includes(o) ? p.filter((x) => x !== o) : [...p, o]))}>{o}</button>)}</div>
        </fieldset>
        {error && <p role="alert" className="text-sm text-alerta">{error}</p>}
        <div className="flex gap-2">
          <button className="btn flex-1 py-3" disabled={busy}>{busy ? "Un momento…" : "Guardar prenda"}</button>
          {item && <button type="button" className="btn2 text-alerta" onClick={() => (confirm ? onDelete(item.id) : setConfirm(true))}><Trash2 size={16} />{confirm ? "Sí, eliminar" : "Eliminar"}</button>}
        </div>
      </form>
    </Modal>
  );
}
