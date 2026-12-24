"use client";
import { ChartNoAxesColumn, Cloud as CloudIcon, CloudOff, CloudSun, Download, Heart, Plus, Search, Send, Shirt, Trash2, Upload, WashingMachine, WifiOff } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import BulkForm from "@/components/BulkForm";
import Cloud from "@/components/Cloud";
import ItemForm from "@/components/ItemForm";
import Modal from "@/components/Modal";
import Photo from "@/components/Photo";
import Suggestions from "@/components/Suggestions";
import Summary from "@/components/Summary";
import { iniciarNube, leerEstado, oirEstado, type Estado } from "@/lib/nube";
import { all, backup, meta, put, remove, restore, setMeta } from "@/lib/store";
import { CATEGORIES, type Category, type Item, type Outfit } from "@/lib/types";
import { wearToday } from "@/lib/uso";

type Tab = "prendas" | "sugerencias" | "outfits" | "resumen";
type Note = { text: string; undo?: () => Promise<void> };
type Order = "recientes" | "mas" | "menos";
const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const canSend = () => typeof navigator !== "undefined" && !!navigator.canShare?.({ files: [new File(["x"], "x.txt", { type: "text/plain" })] }) && matchMedia("(pointer: coarse)").matches;
interface InstallEvent extends Event { prompt: () => Promise<void> }
const NUBE: Partial<Record<Estado, string>> = { guardando: "Guardando…", guardado: "Guardado en la nube", sin_internet: "Se subirá al volver internet", falla: "La nube no responde; reintentando" };
const watchNet = (f: () => void) => { window.addEventListener("online", f); window.addEventListener("offline", f); return () => { window.removeEventListener("online", f); window.removeEventListener("offline", f); }; };

export default function Home() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [outfits, setOutfits] = useState<Outfit[]>([]);
  const [tab, setTab] = useState<Tab>("prendas");
  const [category, setCategory] = useState<Category | null>(null);
  const [onlyFav, setOnlyFav] = useState(false);
  const [editing, setEditing] = useState<Item | "new" | null>(null);
  const [building, setBuilding] = useState(false);
  const [noteState, setNoteState] = useState<Note | null>(null);
  const setNote = useCallback((text: string, undo?: Note["undo"]) => setNoteState({ text, undo }), []);
  const [many, setMany] = useState<File[] | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [order, setOrder] = useState<Order>("recientes");
  const [needsCopy, setNeedsCopy] = useState(false);
  const send = useSyncExternalStore(() => () => {}, canSend, () => false);
  const [install, setInstall] = useState<InstallEvent | null>(null);
  const online = useSyncExternalStore(watchNet, () => navigator.onLine, () => true);
  const nube = useSyncExternalStore(oirEstado, leerEstado, () => "iniciando" as Estado);
  const [connecting, setConnecting] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => { const [i, o] = await Promise.all([all<Item>("items"), all<Outfit>("outfits")]); setItems(i); setOutfits(o); }, []);

  useEffect(() => {
    Promise.all([all<Item>("items"), all<Outfit>("outfits")]).then(([i, o]) => { setItems(i); setOutfits(o); }, () => { setItems([]); setNote("Este navegador no permite guardar datos. Evita el modo incógnito."); });
    if (process.env.NODE_ENV === "production") navigator.serviceWorker?.register("/sw.js").catch(() => {});
    const h = (e: Event) => { e.preventDefault(); setInstall(e as InstallEvent); };
    window.addEventListener("beforeinstallprompt", h);
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, [setNote]);
  useEffect(() => { meta<number>("copia").then((t) => setNeedsCopy(Date.now() - (t ?? 0) > 14 * 86_400_000), () => {}); }, []);
  useEffect(() => iniciarNube(refresh), [refresh]);
  useEffect(() => { if (!noteState) return; const t = setTimeout(() => setNoteState(null), noteState.undo ? 8000 : 4000); return () => clearTimeout(t); }, [noteState]);

  async function save(i: Item) { await put("items", i); navigator.storage?.persist?.(); await refresh(); setEditing(null); setNote("Prenda guardada"); }
  async function del(id: string) {
    const old = items?.find((i) => i.id === id), before = outfits.filter((o) => o.itemIds.includes(id));
    await remove("items", id);
    const touched = before.map((o) => ({ ...o, itemIds: o.itemIds.filter((x) => x !== id) }));
    if (touched.length) await put("outfits", ...touched);
    await refresh(); setEditing(null); if (pinned === id) setPinned(null);
    setNote("Prenda eliminada", old && (async () => { await put("items", old); if (before.length) await put("outfits", ...before); await refresh(); setNote("Prenda recuperada"); }));
  }
  function combine(i: Item) { setPinned(i.id); setEditing(null); setTab("sugerencias"); window.scrollTo(0, 0); }
  async function saveMany(v: Item[]) { await put("items", ...v); navigator.storage?.persist?.(); await refresh(); setMany(null); setNote(`${v.length} ${v.length === 1 ? "prenda guardada" : "prendas guardadas"}`); }
  async function wash(i: Item) { await put("items", { ...i, washing: !i.washing }); await refresh(); setEditing(null); setNote(i.washing ? "Lista para usar otra vez" : "En lavado: no la sugeriré hasta que esté limpia"); }
  async function removeOutfit(o: Outfit) { await remove("outfits", o.id); await refresh(); setNote("Outfit eliminado", async () => { await put("outfits", o); await refresh(); setNote("Outfit recuperado"); }); }
  async function wear(ids: string[]) {
    const now = Date.now(), before = (items ?? []).filter((i) => ids.includes(i.id) && wearToday(i, now) !== i);
    if (!before.length) return setNote("Ya estaba anotado para hoy");
    await put("items", ...before.map((i) => wearToday(i, now)));
    await refresh(); setNote("Anotado para hoy", async () => { await put("items", ...before); await refresh(); setNote("Quitado del historial"); });
  }
  async function saveOutfit(ids: string[], name = "") { await put("outfits", { id: crypto.randomUUID(), name: name.trim() || `Outfit ${outfits.length + 1}`, itemIds: ids, createdAt: Date.now() }); await refresh(); setNote("Outfit guardado"); }
  async function exportAll(share = false) {
    const data = await backup(), name = `mi-closet-${new Date().toLocaleDateString("en-CA")}`;
    const copied = async () => { await setMeta({ copia: Date.now() }); setNeedsCopy(false); };
    if (share) {
      // Los celulares no dejan compartir .json; el mismo contenido va como .txt.
      try { await navigator.share({ title: "Copia de Mi Closet", files: [new File([data], `${name}.txt`, { type: "text/plain" })] }); return await copied(); }
      catch (e) { if (e instanceof DOMException && e.name === "AbortError") return; }
    }
    const a = document.createElement("a"), url = URL.createObjectURL(data);
    a.href = url; a.download = `${name}.json`; a.click();
    await copied();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
  async function importAll(f?: File) {
    if (!f) return;
    try { const n = await restore(f); await refresh(); setNote(`Copia cargada: ${n} prendas`); }
    catch (e) { setNote(e instanceof SyntaxError ? "Ese archivo no es una copia de Mi Closet" : e instanceof Error ? e.message : "No se pudo cargar la copia"); }
  }

  const words = plain(query).split(/\s+/).filter(Boolean);
  const shown = (items ?? []).filter((i) => (!category || i.category === category) && (!onlyFav || i.favorite) && words.every((w) => plain(`${i.name} ${i.category} ${i.color}`).includes(w)));
  if (order !== "recientes") shown.sort((a, b) => (order === "mas" ? b.worn - a.worn : a.worn - b.worn));
  const present = CATEGORIES.filter((c) => c === category || items?.some((i) => i.category === c));
  const byId = new Map((items ?? []).map((i) => [i.id, i]));

  return (
    <div className="mx-auto max-w-6xl px-4 pb-32 sm:px-6 sm:pb-24">
      <header className="flex flex-wrap items-center gap-3 py-5">
        <h1 className="mr-auto text-2xl font-semibold tracking-tight">Mi Closet</h1>
        {!online && <span className="flex items-center gap-1.5 text-sm text-suave"><WifiOff size={15} />Sin internet</span>}
        {online && NUBE[nube] && <span className="flex max-sm:order-last max-sm:w-full items-center gap-1.5 text-sm text-suave">{nube === "falla" || nube === "sin_internet" ? <CloudOff size={15} /> : <CloudIcon size={15} />}{NUBE[nube]}</span>}
        {install && <button className="btn2" onClick={() => { install.prompt(); setInstall(null); }}><Download size={16} />Instalar</button>}
        <button className="btn" onClick={() => setEditing("new")}><Plus size={16} />Agregar</button>
      </header>

      {nube === "desconectado" && (
        <section className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-linea bg-white p-4">
          <p className="mr-auto max-w-xl text-sm">Tus prendas están solo en este equipo. Guárdalas en la nube para no perderlas y verlas en tu celular y tu PC.</p>
          <button className="btn" onClick={() => setConnecting(true)}><CloudIcon size={16} />Guardar en la nube</button>
        </section>
      )}

      {nube === "sin_nube" && needsCopy && (items?.length ?? 0) >= 5 && (
        <section className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-linea bg-white p-4">
          <p className="mr-auto max-w-xl text-sm">Tus prendas están solo en este equipo. Guarda una copia para no perderlas.</p>
          <button className="btn" onClick={() => exportAll()}><Download size={16} />Guardar copia</button>
        </section>
      )}

      <nav className="z-10 flex gap-1 border-linea max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:border-t max-sm:bg-white max-sm:pb-[env(safe-area-inset-bottom)] sm:mb-5 sm:border-b" aria-label="Secciones">
        {([["prendas", "Prendas", Shirt], ["sugerencias", "Qué me pongo", CloudSun], ["outfits", "Outfits", Heart], ["resumen", "Resumen", ChartNoAxesColumn]] as const).map(([id, label, Icon]) => (
          <button key={id} onClick={() => setTab(id)} aria-current={tab === id ? "page" : undefined}
            className="flex items-center gap-2 border-transparent px-3 py-2.5 text-sm font-medium text-suave aria-[current]:border-pino aria-[current]:text-pino max-sm:flex-1 max-sm:flex-col max-sm:px-1 max-sm:whitespace-nowrap max-sm:gap-1 max-sm:text-xs sm:-mb-px sm:border-b-2"><Icon size={16} />{label}</button>
        ))}
      </nav>

      {items === null ? <p className="text-suave">Abriendo tu closet…</p> : tab === "sugerencias" ? (
        <Suggestions items={items} pinned={pinned} onUnpin={() => setPinned(null)} onWear={wear} onSave={(x) => saveOutfit(x.map((i) => i.id))} />
      ) : tab === "resumen" ? (
        <Summary items={items} onOpen={setEditing} onCombine={combine} />
      ) : tab === "outfits" ? (
        <>
          <button className="btn2 mb-4" disabled={items.length < 2} onClick={() => setBuilding(true)}><Plus size={16} />Armar outfit</button>
          {!outfits.length && <p className="text-suave">Todavía no tienes outfits. {items.length < 2 ? "Agrega al menos dos prendas para armar uno." : "Arma uno o guarda una sugerencia."}</p>}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {outfits.map((o) => (
              <article key={o.id} className="rounded-3xl border border-linea bg-white p-4">
                <div className="mb-3 flex items-center justify-between gap-2"><h2 className="truncate font-medium">{o.name}</h2>
                  <button aria-label={`Eliminar ${o.name}`} className="rounded-full p-2 text-suave hover:bg-lino hover:text-red-700" onClick={() => removeOutfit(o)}><Trash2 size={16} /></button></div>
                <div className="grid grid-cols-3 gap-2">{o.itemIds.map((id) => byId.get(id)).filter((i) => !!i).map((i) => <Photo key={i.id} blob={i.photo} alt={i.name} className="aspect-square w-full rounded-xl" />)}</div>
                <button className="btn2 mt-3 w-full" onClick={() => wear(o.itemIds)}>Me lo pongo</button>
              </article>
            ))}
          </div>
        </>
      ) : (
        <>
          {items.length > 0 && (
            <div className="mb-3 flex gap-2">
              <label className="relative flex-1 sm:max-w-sm"><Search size={16} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-suave" aria-hidden />
                <input type="search" aria-label="Buscar prenda" placeholder="Buscar: camisa azul…" className="campo !rounded-full !pl-10" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
              <select aria-label="Ordenar" className="campo !w-auto !rounded-full" value={order} onChange={(e) => setOrder(e.target.value as Order)}><option value="recientes">Recientes</option><option value="mas">Más usadas</option><option value="menos">Menos usadas</option></select>
            </div>
          )}
          <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
            <button className="chip" aria-pressed={!category && !onlyFav} onClick={() => { setCategory(null); setOnlyFav(false); }}>Todo</button>
            <button className="chip" aria-pressed={onlyFav} onClick={() => setOnlyFav(!onlyFav)}>Favoritas</button>
            {present.map((c) => <button key={c} className="chip" aria-pressed={category === c} onClick={() => setCategory(category === c ? null : c)}>{c}</button>)}
          </div>
          {!shown.length && (
            <div className="rounded-3xl border border-linea bg-white px-6 py-14 text-center">
              <p className="text-lg font-medium">{items.length ? "No encontré prendas así" : "Empieza con tu primera prenda"}</p>
              {!items.length && <><p className="mx-auto mt-1 mb-5 max-w-sm text-sm text-suave">Puedes elegir varias fotos a la vez. Funciona también sin internet.</p><button className="btn" onClick={() => setEditing("new")}><Plus size={16} />Agregar prenda</button></>}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
            {shown.map((i) => (
              <article key={i.id} className="relative">
                <button className="block w-full text-left" onClick={() => setEditing(i)} aria-label={`Editar ${i.name}`}>
                  <Photo blob={i.photo} alt="" className={`aspect-[4/5] w-full rounded-2xl bg-white ${i.washing ? "opacity-45" : ""}`} />
                  {i.washing && <span className="absolute top-2 left-2 flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1.5 text-xs shadow-sm"><WashingMachine size={13} />En lavado</span>}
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
        <p className="mr-auto max-w-md">{nube === "desconectado" || nube === "sin_nube" ? "Tus prendas se guardan en este equipo. Para pasarlas a otro, lleva una copia y cárgala allá." : "Tus prendas se guardan en este equipo y en tu nube privada. Si quieres, descarga además una copia."}</p>
        <button className="btn2 text-tinta" disabled={!items?.length} onClick={() => exportAll()}><Download size={16} />Descargar copia</button>
        {send && <button className="btn2 text-tinta" disabled={!items?.length} onClick={() => exportAll(true)}><Send size={16} />Enviar copia</button>}
        <button className="btn2 text-tinta" onClick={() => file.current?.click()}><Upload size={16} />Cargar copia</button>
        <input ref={file} type="file" accept=".json,.txt,application/json,text/plain" className="hidden" onChange={(e) => { importAll(e.target.files?.[0]); e.target.value = ""; }} />
      </footer>

      {editing && <ItemForm item={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSave={save} onDelete={del} onWash={wash}
        onMany={(f) => { setEditing(null); setMany(f); }} onCombine={combine} />}
      {many && <BulkForm files={many} onClose={() => setMany(null)} onSave={saveMany} />}
      {connecting && <Cloud onClose={() => setConnecting(false)} onDone={() => { setConnecting(false); refresh(); }} />}
      {building && items && <Builder items={items} onClose={() => setBuilding(false)} onSave={async (ids, n) => { await saveOutfit(ids, n); setBuilding(false); }} />}
      <div role="status" className="pointer-events-none fixed inset-x-0 bottom-20 z-20 sm:bottom-5 flex justify-center px-4">{noteState && <p className="flex items-center gap-4 rounded-full bg-tinta px-5 py-2.5 text-sm text-white shadow-lg">{noteState.text}{noteState.undo && <button className="pointer-events-auto font-semibold underline underline-offset-4" onClick={() => noteState.undo?.()}>Deshacer</button>}</p>}</div>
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
