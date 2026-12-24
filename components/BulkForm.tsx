"use client";
import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { nuevoId } from "@/lib/id";
import { COLOR_NAMES } from "@/lib/colors";
import { processPhoto, removeBackground } from "@/lib/photo";
import type { Original } from "@/lib/store";
import { autoName, CATEGORIES, defaultWarmth, type Category, type Item } from "@/lib/types";
import Modal from "./Modal";
import Photo from "./Photo";

interface Row { id: string; photo: Blob; color: string; clean?: { photo: Blob; color: string } | null; original?: { photo: Blob; color: string }; category: Category; chosen?: boolean }

/** Varias fotos a la vez: solo hay que revisar el tipo y el color de cada una. */
export default function BulkForm({ files, onClose, onSave }: { files: File[]; onClose: () => void; onSave: (i: Item[], originals: Map<string, Original>) => Promise<void> }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [done, setDone] = useState(0);
  const [failed, setFailed] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [cleaned, setCleaned] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      for (const f of files) {
        const r = await processPhoto(f).catch(() => null);
        if (!alive) return;
        if (r) {
          const id = nuevoId();
          setRows((p) => [...p, { id, ...r, category: "Remeras" }]);
          const c = await removeBackground(r.photo).catch(() => null);
          if (!alive) return;
          setRows((p) => p.map((x) => (x.id !== id ? x : c ? { ...x, photo: c.photo, color: x.color === r.color ? c.color : x.color, category: (!x.chosen && c.category) || x.category, clean: c, original: r } : { ...x, clean: null })));
          if (c) setCleaned(true);
        } else setFailed((p) => [...p, f.name]);
        setDone((n) => n + 1);
      }
    })();
    return () => { alive = false; };
  }, [files]);

  const edit = (id: string, v: Partial<Row>) => setRows((p) => p.map((r) => (r.id === id ? { ...r, ...v } : r)));
  async function save() {
    setBusy(true); setError("");
    const now = Date.now();
    try {
      await onSave(rows.map((r, n) => ({ id: r.id, photo: r.photo, color: r.color, category: r.category, name: autoName(r.category, r.color), warmth: defaultWarmth(r.category), occasions: ["Casual"], favorite: false, worn: 0, lastWorn: null, createdAt: now - n })), new Map(rows.flatMap((r) => (r.original ? [[r.id, r.original] as const] : []))));
    } catch { setError("No se pudo guardar. Puede que el dispositivo no tenga espacio."); setBusy(false); }
  }
  /** Alterna entre las fotos sin fondo y las originales. */
  async function toggleClean() {
    if (cleaned) { setRows((p) => p.map((r) => (r.original ? { ...r, ...r.original, original: undefined } : r))); return setCleaned(false); }
    setBusy(true);
    for (const r of rows) {
      const c = r.clean === undefined ? await removeBackground(r.photo).catch(() => null) : r.clean;
      edit(r.id, c ? { photo: c.photo, color: c.color, clean: c, original: { photo: r.photo, color: r.color } } : { clean: null });
    }
    setBusy(false); setCleaned(true);
  }
  const loading = done < files.length;

  return (
    <Modal title={`Agregar ${files.length} prendas`} onClose={onClose}>
      <p className="mb-3 text-sm text-suave">{loading ? `Preparando y quitando el fondo: foto ${done + 1} de ${files.length}…` : "Revisa el tipo y el color. Lo demás lo puedes cambiar después."}</p>
      {!loading && rows.length > 0 && <button type="button" className="btn2 mb-3 w-full" disabled={busy} onClick={toggleClean}>{cleaned ? "Volver a las fotos originales" : busy ? "Quitando fondos…" : "Quitar el fondo de todas"}</button>}
      <ul className="space-y-2">
        {rows.map((r, n) => (
          <li key={r.id} className="flex items-center gap-3 rounded-2xl border border-linea bg-carta p-2">
            <Photo blob={r.photo} alt={`Foto ${n + 1}`} className="size-20 shrink-0 rounded-xl" />
            <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
              <select aria-label={`Tipo de la foto ${n + 1}`} className="campo !py-2" value={r.category} onChange={(e) => edit(r.id, { category: e.target.value as Category, chosen: true })}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
              <select aria-label={`Color de la foto ${n + 1}`} className="campo !py-2" value={r.color} onChange={(e) => edit(r.id, { color: e.target.value })}>{COLOR_NAMES.map((c) => <option key={c}>{c}</option>)}</select>
            </div>
            <button type="button" aria-label={`Quitar la foto ${n + 1}`} className="rounded-full p-2 text-suave hover:bg-lino" onClick={() => setRows((p) => p.filter((x) => x.id !== r.id))}><X size={16} /></button>
          </li>
        ))}
      </ul>
      {failed.length > 0 && <p role="alert" className="mt-3 text-sm text-alerta">No se pudo leer: {failed.join(", ")}</p>}
      {error && <p role="alert" className="mt-3 text-sm text-alerta">{error}</p>}
      <div className="sticky -bottom-5 -mx-1 bg-lino px-1 py-3 sm:-bottom-6"><button className="btn w-full py-3" disabled={busy || loading || !rows.length} onClick={save}>{loading ? "Un momento…" : rows.length === 1 ? "Guardar 1 prenda" : `Guardar ${rows.length} prendas`}</button></div>
    </Modal>
  );
}
