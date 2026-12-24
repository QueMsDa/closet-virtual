"use client";
import { CloudSun, Download, Heart, Plus, Shirt, Trash2, Upload, WifiOff } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import ItemForm from "@/components/ItemForm";
import Modal from "@/components/Modal";
import Photo from "@/components/Photo";
import Suggestions from "@/components/Suggestions";
import { all, backup, put, remove, restore } from "@/lib/store";
import { CATEGORIES, type Category, type Item, type Outfit } from "@/lib/types";

type Tab = "prendas" | "sugerencias" | "outfits";
interface InstallEvent extends Event { prompt: () => Promise<void> }
const watchNet = (f: () => void) => { window.addEventListener("online", f); window.addEventListener("offline", f); return () => { window.removeEventListener("online", f); window.removeEventListener("offline", f); }; };

export default function Home() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [outfits, setOutfits] = useState<Outfit[]>([]);
  const [tab, setTab] = useState<Tab>("prendas");
  const [category, setCategory] = useState<Category | null>(null);
  const [onlyFav, setOnlyFav] = useState(false);
  const [editing, setEditing] = useState<Item | "new" | null>(null);
  const [building, setBuilding] = useState(false);
  const [note, setNote] = useState("");
  const [install, setInstall] = useState<InstallEvent | null>(null);
  const online = useSyncExternalStore(watchNet, () => navigator.onLine, () => true);
  const file = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => { const [i, o] = await Promise.all([all<Item>("items"), all<Outfit>("outfits")]); setItems(i); setOutfits(o); }, []);

  useEffect(() => {
    Promise.all([all<Item>("items"), all<Outfit>("outfits")]).then(([i, o]) => { setItems(i); setOutfits(o); }, () => { setItems([]); setNote("Este navegador no permite guardar datos. Evita el modo incógnito."); });
    if (process.env.NODE_ENV === "production") navigator.serviceWorker?.register("/sw.js").catch(() => {});
    const h = (e: Event) => { e.preventDefault(); setInstall(e as InstallEvent); };
    window.addEventListener("beforeinstallprompt", h);
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(""), 5000); return () => clearTimeout(t); }, [note]);

  async function save(i: Item) { await put("items", i); navigator.storage?.persist?.(); await refresh(); setEditing(null); setNote("Prenda guardada en este dispositivo"); }
  async function del(id: string) {
    await remove("items", id);
    const touched = outfits.filter((o) => o.itemIds.includes(id)).map((o) => ({ ...o, itemIds: o.itemIds.filter((x) => x !== id) }));
    if (touched.length) await put("outfits", ...touched);
    await refresh(); setEditing(null); setNote("Prenda eliminada");
  }
  async function wear(ids: string[]) {
    await put("items", ...(items ?? []).filter((i) => ids.includes(i.id)).map((i) => ({ ...i, worn: i.worn + 1, lastWorn: Date.now() })));
    await refresh(); setNote("Anotado. Mañana te sugeriré algo distinto.");
  }
  async function saveOutfit(ids: string[], name = "") { await put("outfits", { id: crypto.randomUUID(), name: name.trim() || `Outfit ${outfits.length + 1}`, itemIds: ids, createdAt: Date.now() }); await refresh(); setNote("Outfit guardado"); }
  async function exportAll() {
    const a = document.createElement("a"), url = URL.createObjectURL(await backup());
    a.href = url; a.download = `mi-closet-${new Date().toLocaleDateString("en-CA")}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
  async function importAll(f?: File) {
    if (!f) return;
    try { const n = await restore(f); await refresh(); setNote(`Copia cargada: ${n} prendas`); }
    catch (e) { setNote(e instanceof SyntaxError ? "Ese archivo no es una copia de Mi Closet" : e instanceof Error ? e.message : "No se pudo cargar la copia"); }
  }

  const shown = (items ?? []).filter((i) => (!category || i.category === category) && (!onlyFav || i.favorite));
  const byId = new Map((items ?? []).map((i) => [i.id, i]));

  return (
    <div className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
      <header className="flex flex-wrap items-center gap-3 py-5">
        <h1 className="mr-auto text-2xl font-semibold tracking-tight">Mi Closet</h1>
        {!online && <span className="flex items-center gap-1.5 text-sm text-suave"><WifiOff size={15} />Sin internet</span>}
        {install && <button className="btn2" onClick={() => { install.prompt(); setInstall(null); }}><Download size={16} />Instalar</button>}
        <button className="btn" onClick={() => setEditing("new")}><Plus size={16} />Agregar</button>
      </header>

      <nav className="mb-5 flex gap-1 border-b border-linea" aria-label="Secciones">
        {([["prendas", "Prendas", Shirt], ["sugerencias", "Qué me pongo", CloudSun], ["outfits", "Outfits", Heart]] as const).map(([id, label, Icon]) => (
          <button key={id} onClick={() => setTab(id)} aria-current={tab === id ? "page" : undefined}
            className="-mb-px flex items-center gap-2 border-b-2 border-transparent px-3 py-2.5 text-sm font-medium text-suave aria-[current]:border-pino aria-[current]:text-pino"><Icon size={16} />{label}</button>
        ))}
      </nav>

      {items === null ? <p className="text-suave">Abriendo tu closet…</p> : tab === "sugerencias" ? (
        <Suggestions items={items} onWear={wear} onSave={(x) => saveOutfit(x.map((i) => i.id))} />
      ) : tab === "outfits" ? (
        <>
          <button className="btn2 mb-4" disabled={items.length < 2} onClick={() => setBuilding(true)}><Plus size={16} />Armar outfit</button>
          {!outfits.length && <p className="text-suave">Todavía no tienes outfits. {items.length < 2 ? "Agrega al menos dos prendas para armar uno." : "Arma uno o guarda una sugerencia."}</p>}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {outfits.map((o) => (
              <article key={o.id} className="rounded-3xl border border-linea bg-white p-4">
                <div className="mb-3 flex items-center justify-between gap-2"><h2 className="truncate font-medium">{o.name}</h2>
                  <button aria-label={`Eliminar ${o.name}`} className="rounded-full p-2 text-suave hover:bg-lino hover:text-red-700" onClick={async () => { await remove("outfits", o.id); await refresh(); setNote("Outfit eliminado"); }}><Trash2 size={16} /></button></div>
                <div className="grid grid-cols-3 gap-2">{o.itemIds.map((id) => byId.get(id)).filter((i) => !!i).map((i) => <Photo key={i.id} blob={i.photo} alt={i.name} className="aspect-square w-full rounded-xl" />)}</div>
                <button className="btn2 mt-3 w-full" onClick={() => wear(o.itemIds)}>Me lo pongo</button>
              </article>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
            <button className="chip" aria-pressed={!category && !onlyFav} onClick={() => { setCategory(null); setOnlyFav(false); }}>Todo</button>
            <button className="chip" aria-pressed={onlyFav} onClick={() => setOnlyFav(!onlyFav)}>Favoritas</button>
            {CATEGORIES.map((c) => <button key={c} className="chip" aria-pressed={category === c} onClick={() => setCategory(category === c ? null : c)}>{c}</button>)}
          </div>
          {!shown.length && (
            <div className="rounded-3xl border border-linea bg-white px-6 py-14 text-center">
              <p className="text-lg font-medium">{items.length ? "No hay prendas con ese filtro" : "Empieza con tu primera prenda"}</p>
              {!items.length && <><p className="mx-auto mt-1 mb-5 max-w-sm text-sm text-suave">Tómale una foto. Se guarda en este dispositivo y funciona sin internet.</p><button className="btn" onClick={() => setEditing("new")}><Plus size={16} />Agregar prenda</button></>}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
            {shown.map((i) => (
              <article key={i.id} className="relative">
                <button className="block w-full text-left" onClick={() => setEditing(i)} aria-label={`Editar ${i.name}`}>
                  <Photo blob={i.photo} alt="" className="aspect-[4/5] w-full rounded-2xl bg-white" />
                  <span className="mt-2 block truncate text-sm font-medium">{i.name}</span>
                  <span className="block text-xs text-suave">{i.category}{i.worn > 0 && ` · usada ${i.worn} ${i.worn === 1 ? "vez" : "veces"}`}</span>
                </button>
                <button aria-pressed={i.favorite} aria-label={`Favorita: ${i.name}`} className="absolute top-2 right-2 rounded-full bg-white/95 p-2 shadow-sm"
                  onClick={async () => { await put("items", { ...i, favorite: !i.favorite }); await refresh(); }}><Heart size={16} className={i.favorite ? "fill-red-600 text-red-600" : "text-suave"} /></button>
              </article>
            ))}
          </div>
        </>
      )}

      <footer className="mt-12 flex flex-wrap items-center gap-2 border-t border-linea pt-5 text-sm text-suave">
        <p className="mr-auto max-w-md">Tus prendas se guardan solo en este dispositivo. Para pasarlas a otro, descarga una copia y cárgala allá.</p>
        <button className="btn2 text-tinta" disabled={!items?.length} onClick={exportAll}><Download size={16} />Descargar copia</button>
        <button className="btn2 text-tinta" onClick={() => file.current?.click()}><Upload size={16} />Cargar copia</button>
        <input ref={file} type="file" accept=".json,application/json" className="hidden" onChange={(e) => { importAll(e.target.files?.[0]); e.target.value = ""; }} />
      </footer>

      {editing && <ItemForm item={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSave={save} onDelete={del} />}
      {building && items && <Builder items={items} onClose={() => setBuilding(false)} onSave={async (ids, n) => { await saveOutfit(ids, n); setBuilding(false); }} />}
      <div role="status" className="pointer-events-none fixed inset-x-0 bottom-5 z-10 flex justify-center px-4">{note && <p className="rounded-full bg-tinta px-5 py-2.5 text-sm text-white shadow-lg">{note}</p>}</div>
    </div>
  );
}

function Builder({ items, onClose, onSave }: { items: Item[]; onClose: () => void; onSave: (ids: string[], name: string) => Promise<void> }) {
  const [ids, setIds] = useState<string[]>([]);
  const [name, setName] = useState("");
  return (
    <Modal title="Armar outfit" onClose={onClose}>
      <input aria-label="Nombre del outfit" className="campo mb-3" placeholder="Nombre (opcional)" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
      <div className="grid max-h-[50dvh] grid-cols-3 gap-2 overflow-y-auto p-1">
        {items.map((i) => (
          <button key={i.id} type="button" aria-pressed={ids.includes(i.id)} aria-label={i.name} onClick={() => setIds((p) => (p.includes(i.id) ? p.filter((x) => x !== i.id) : [...p, i.id]))}
            className="overflow-hidden rounded-xl outline-pino aria-pressed:outline-3"><Photo blob={i.photo} alt="" className="aspect-square w-full" /></button>
        ))}
      </div>
      <button className="btn mt-4 w-full py-3" disabled={ids.length < 2} onClick={() => onSave(ids, name)}>{ids.length < 2 ? "Elige al menos dos prendas" : `Guardar con ${ids.length} prendas`}</button>
    </Modal>
  );
}
