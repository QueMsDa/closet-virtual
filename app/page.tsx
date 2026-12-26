"use client";
import { ChartNoAxesColumn, CheckCheck, Cloud as CloudIcon, CloudOff, CloudSun, Download, Heart, KeyRound, Eraser, Pencil, Plus, Search, Send, Shirt, Trash2, Upload, UserRound, WashingMachine, WifiOff } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { nuevoId } from "@/lib/id";
import AvatarView from "@/components/AvatarView";
import BulkForm from "@/components/BulkForm";
import Cloud from "@/components/Cloud";
import ItemForm from "@/components/ItemForm";
import Modal from "@/components/Modal";
import Photo from "@/components/Photo";
import Suggestions from "@/components/Suggestions";
import Summary from "@/components/Summary";
import { iniciarNube, leerDetalle, leerEstado, oirEstado, sincronizar, type Estado } from "@/lib/nube";
import { onWhite, removeBackground } from "@/lib/photo";
import { all, backup, guardarOriginal, limpiarOriginales, meta, put, remove, restore, setMeta, terminarAjustes, uno, type Original } from "@/lib/store";
import { isStyle, learnTaste, type Look, type Style } from "@/lib/style";
import { CATEGORIES, defaultWarmth, type Category, type Item, type Outfit } from "@/lib/types";
import { wearToday } from "@/lib/uso";

type Tab = "prendas" | "sugerencias" | "outfits" | "resumen";
type Note = { text: string; undo?: () => Promise<void> };
type Order = "recientes" | "mas" | "menos";
const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const canSend = () => typeof navigator !== "undefined" && !!navigator.canShare?.({ files: [new File(["x"], "x.txt", { type: "text/plain" })] }) && matchMedia("(pointer: coarse)").matches;
interface InstallEvent extends Event { prompt: () => Promise<void> }
const NUBE: Partial<Record<Estado, string>> = { guardando: "Guardando…", guardado: "Guardado en la nube", sin_internet: "Pendiente de subir", llena: "La nube está llena: lo nuevo queda solo en este equipo", falla: "No se pudo guardar en la nube" };
const watchHash = (f: () => void) => { window.addEventListener("hashchange", f); return () => window.removeEventListener("hashchange", f); };
const watchNet = (f: () => void) => { window.addEventListener("online", f); window.addEventListener("offline", f); return () => { window.removeEventListener("online", f); window.removeEventListener("offline", f); }; };

export default function Home() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [outfits, setOutfits] = useState<Outfit[]>([]);
  const [tab, setTab] = useState<Tab>("prendas");
  const [category, setCategory] = useState<Category | null>(null);
  const [onlyFav, setOnlyFav] = useState(false);
  const [editing, setEditing] = useState<Item | "new" | null>(null);
  const [building, setBuilding] = useState<Outfit | "new" | null>(null);
  const [onlyWash, setOnlyWash] = useState(false);
  const [picked, setPicked] = useState<ReadonlySet<string> | null>(null);
  const [sure, setSure] = useState(false);
  const [erasing, setErasing] = useState<{ n: number; total: number } | null>(null);
  const stopErasing = useRef(false);
  const [avoid, setAvoid] = useState<ReadonlySet<string>>(new Set());
  const [style, setStyle] = useState<Style>("A mi gusto");
  const look = useMemo<Look>(() => ({ style, taste: learnTaste(items ?? [], outfits) }), [style, items, outfits]);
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
  const detail = useSyncExternalStore(oirEstado, leerDetalle, () => "");
  const [connecting, setConnecting] = useState(false);
  const [trying, setTrying] = useState<Item[] | null>(null);
  const [changing, setChanging] = useState(false);
  // El enlace /#nube abre directamente la pantalla de la clave.
  const [linked, setLinked] = useState(true);
  const wantsCloud = useSyncExternalStore(watchHash, () => location.hash === "#nube", () => false) && linked && nube === "desconectado";
  const wantsAvatar = useSyncExternalStore(watchHash, () => location.hash === "#avatar", () => false);
  const file = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => { const [i, o] = await Promise.all([all<Item>("items"), all<Outfit>("outfits")]); setItems(i); setOutfits(o); }, []);

  useEffect(() => {
    Promise.all([all<Item>("items"), all<Outfit>("outfits")]).then(([i, o]) => { setItems(i); setOutfits(o); }, () => { setItems([]); setNote("Este navegador no permite guardar datos. Evita el modo incógnito."); });
    if (process.env.NODE_ENV === "production") navigator.serviceWorker?.register("/sw.js").catch(() => {});
    const h = (e: Event) => { e.preventDefault(); setInstall(e as InstallEvent); };
    window.addEventListener("beforeinstallprompt", h);
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, [setNote]);
  useEffect(() => { meta<number>("copia").then((t) => setNeedsCopy(Date.now() - (t ?? 0) > 14 * 86_400_000), () => {}); meta<string[]>("rechazos").then((v) => setAvoid(new Set(v)), () => {}); meta<string>("estilo").then((v) => { if (isStyle(v)) setStyle(v); }, () => {}); }, []);
  useEffect(() => iniciarNube(refresh), [refresh]);
  useEffect(() => { limpiarOriginales().catch(() => {}); }, []);
  useEffect(() => { if (!noteState) return; const t = setTimeout(() => setNoteState(null), noteState.undo ? 8000 : 4000); return () => clearTimeout(t); }, [noteState]);

  async function save(i: Item, original: Original | null) { await put("items", i); await guardarOriginal(i.id, original).catch(() => {}); navigator.storage?.persist?.(); await refresh(); setEditing(null); setNote("Prenda guardada"); }
  async function del(...ids: string[]) {
    const old = (items ?? []).filter((i) => ids.includes(i.id)), before = outfits.filter((o) => o.itemIds.some((x) => ids.includes(x)));
    for (const id of ids) await remove("items", id);
    const touched = before.map((o) => ({ ...o, itemIds: o.itemIds.filter((x) => !ids.includes(x)) }));
    if (touched.length) await put("outfits", ...touched);
    await refresh(); setEditing(null); if (pinned && ids.includes(pinned)) setPinned(null);
    const one = ids.length === 1;
    setNote(one ? "Prenda eliminada" : `${ids.length} prendas eliminadas`, (async () => { await put("items", ...old); if (before.length) await put("outfits", ...before); await refresh(); setNote(one ? "Prenda recuperada" : "Prendas recuperadas"); }));
  }
  function combine(i: Item) { setPinned(i.id); setEditing(null); setTab("sugerencias"); window.scrollTo(0, 0); }
  async function saveMany(v: Item[], originals: Map<string, Original>) { await put("items", ...v); for (const [id, o] of originals) await guardarOriginal(id, o).catch(() => {}); navigator.storage?.persist?.(); await refresh(); setMany(null); setNote(`${v.length} ${v.length === 1 ? "prenda guardada" : "prendas guardadas"}`); }
  async function wash(i: Item) { await put("items", { ...i, washing: !i.washing }); await refresh(); setEditing(null); setNote(i.washing ? "Lista para usar otra vez" : "En lavado: no la sugeriré hasta que esté limpia"); }
  function stopPicking() { setPicked(null); setSure(false); }
  /** Aplica un cambio a todas las seleccionadas, con opción de deshacer. */
  async function patch(change: Partial<Item>, text: string) {
    const before = (items ?? []).filter((i) => picked?.has(i.id));
    await put("items", ...before.map((i) => ({ ...i, ...change })));
    await refresh(); stopPicking();
    setNote(text, async () => { await put("items", ...before); await refresh(); setNote("Cambio deshecho"); });
  }
  /** Quita el fondo a las elegidas, una por una. Guarda cada original para poder volver. */
  async function eraseMany() {
    const ids = [...(picked ?? [])], done: { id: string; before: Original }[] = [];
    let same = 0, missed = 0;
    stopPicking(); stopErasing.current = false;
    for (let n = 0; n < ids.length && !stopErasing.current; n++) {
      setErasing({ n: n + 1, total: ids.length });
      const id = ids[n], seen = (await uno("items", id)) as Item | undefined;
      if (!seen) continue;
      if (await onWhite(seen.photo).catch(() => false)) { same++; continue; }
      const r = await removeBackground(seen.photo).catch(() => null);
      // Se vuelve a leer: pudo editarse, borrarse o llegar un cambio de otro equipo mientras tanto.
      const now = (await uno("items", id)) as Item | undefined;
      if (!now || now.photo.size !== seen.photo.size) continue;
      if (!r) { missed++; continue; }
      const before = { photo: seen.photo, color: seen.color };
      await guardarOriginal(id, before); await put("items", { ...now, photo: r.photo });
      done.push({ id, before }); await refresh();
    }
    setErasing(null);
    const text = [done.length ? `Fondo quitado: ${done.length}` : "Sin cambios", same && `${same} ya estaban listas`, missed && `${missed} no se distinguen bien`].filter(Boolean).join(" · ");
    setNote(text, done.length ? async () => {
      for (const d of done) { const i = (await uno("items", d.id)) as Item | undefined; if (i) await put("items", { ...i, photo: d.before.photo }); await guardarOriginal(d.id, null); }
      await refresh(); setNote("Fotos originales recuperadas");
    } : undefined);
  }
  function chooseStyle(s: Style) { setStyle(s); setMeta({ estilo: s }).catch(() => setNote("No se pudo recordar tu estilo en este equipo.")); }
  async function storeAvoid(v: ReadonlySet<string>) { setAvoid(v); await setMeta({ rechazos: [...v] }); }
  async function reject(base: string) {
    const before = avoid;
    await storeAvoid(new Set([...before, base]));
    setNote("No volveré a sugerir esa combinación", async () => { await storeAvoid(before); setNote("Combinación recuperada"); });
  }
  async function removeOutfit(o: Outfit) { await remove("outfits", o.id); await refresh(); setNote("Outfit eliminado", async () => { await put("outfits", o); await refresh(); setNote("Outfit recuperado"); }); }
  async function wear(ids: string[]) {
    const now = Date.now(), before = (items ?? []).filter((i) => ids.includes(i.id) && wearToday(i, now) !== i);
    if (!before.length) return setNote("Ya estaba anotado para hoy");
    await put("items", ...before.map((i) => wearToday(i, now)));
    await refresh(); setNote("Anotado para hoy", async () => { await put("items", ...before); await refresh(); setNote("Quitado del historial"); });
  }
  async function saveOutfit(ids: string[], name = "", old?: Outfit) { await put("outfits", { id: old?.id ?? nuevoId(), name: name.trim() || old?.name || `Outfit ${outfits.length + 1}`, itemIds: ids, createdAt: old?.createdAt ?? Date.now() }); await refresh(); setNote("Outfit guardado"); }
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
  const shown = (items ?? []).filter((i) => (!category || i.category === category) && (!onlyFav || i.favorite) && (!onlyWash || i.washing) && words.every((w) => plain(`${i.name} ${i.category} ${i.color}`).includes(w)));
  if (order !== "recientes") shown.sort((a, b) => (order === "mas" ? b.worn - a.worn : a.worn - b.worn));
  const present = CATEGORIES.filter((c) => c === category || items?.some((i) => i.category === c));
  const washing = (items ?? []).filter((i) => i.washing).length;
  const byId = new Map((items ?? []).map((i) => [i.id, i]));

  return (
    <div className="mx-auto max-w-6xl px-4 pb-32 sm:px-6 sm:pb-24">
      <header className="flex flex-wrap items-center gap-3 py-5">
        <h1 className="mr-auto text-2xl font-semibold tracking-tight">Mi Closet</h1>
        {!online && <span className="flex items-center gap-1.5 text-sm text-suave"><WifiOff size={15} />Sin internet</span>}
        {online && NUBE[nube] && <span className="flex max-sm:order-last max-sm:w-full items-center gap-1.5 text-sm text-suave">{nube === "falla" || nube === "llena" || nube === "sin_internet" ? <CloudOff size={15} /> : <CloudIcon size={15} />}{NUBE[nube]}{nube === "guardando" && detail && ` ${detail}`}</span>}
        {install && <button className="btn2" onClick={() => { install.prompt(); setInstall(null); }}><Download size={16} />Instalar</button>}
        <button className="btn" onClick={() => setEditing("new")}><Plus size={16} />Agregar</button>
      </header>

      {online && detail && nube !== "desconectado" && nube !== "sin_nube" && nube !== "guardando" && (
        <section role="alert" className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-linea bg-carta p-4">
          <p className="mr-auto max-w-xl text-sm">{detail} Tus prendas siguen guardadas en este equipo.</p>
          <button className="btn2" onClick={() => sincronizar()}>Reintentar</button>
        </section>
      )}

      {nube === "desconectado" && (
        <section className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-linea bg-carta p-4">
          <p className="mr-auto max-w-xl text-sm">Tus prendas están solo en este equipo. Guárdalas en la nube para no perderlas y verlas en tu celular y tu PC.</p>
          <button className="btn" onClick={() => setConnecting(true)}><CloudIcon size={16} />Guardar en la nube</button>
        </section>
      )}

      {nube === "sin_nube" && needsCopy && (items?.length ?? 0) >= 5 && (
        <section className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-linea bg-carta p-4">
          <p className="mr-auto max-w-xl text-sm">Tus prendas están solo en este equipo. Guarda una copia para no perderlas.</p>
          <button className="btn" onClick={() => exportAll()}><Download size={16} />Guardar copia</button>
        </section>
      )}

      {erasing && (
        <section role="status" className="mb-5 flex items-center gap-3 rounded-2xl border border-linea bg-carta p-4">
          <p className="mr-auto text-sm">Quitando el fondo: {erasing.n} de {erasing.total}. Puedes seguir usando la app.</p>
          <button className="btn2" onClick={() => { stopErasing.current = true; }}>Detener</button>
        </section>
      )}

      <nav className="z-10 flex gap-1 border-linea max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:border-t max-sm:bg-carta max-sm:pb-[env(safe-area-inset-bottom)] sm:mb-5 sm:border-b" aria-label="Secciones">
        {([["prendas", "Prendas", Shirt], ["sugerencias", "Qué me pongo", CloudSun], ["avatar", "Mi avatar", UserRound], ["outfits", "Outfits", Heart], ["resumen", "Resumen", ChartNoAxesColumn]] as const).map(([id, label, Icon]) => (
          <button key={id} onClick={() => (id === "avatar" ? setTrying([]) : setTab(id))} aria-current={tab === id ? "page" : undefined}
            className="flex items-center gap-2 border-transparent px-3 py-2.5 text-sm font-medium text-suave aria-[current]:border-marca aria-[current]:text-marca max-sm:flex-1 max-sm:flex-col max-sm:px-1 max-sm:whitespace-nowrap max-sm:gap-1 max-sm:text-xs sm:-mb-px sm:border-b-2"><Icon size={16} />{label}</button>
        ))}
      </nav>

      {items === null ? <p className="text-suave">Abriendo tu closet…</p> : tab === "sugerencias" ? (
        <Suggestions items={items} pinned={pinned} avoid={avoid} look={look} onStyle={chooseStyle} onReject={reject} onForgive={() => storeAvoid(new Set())} onUnpin={() => setPinned(null)} onWear={wear} onTry={setTrying} onSave={(x) => saveOutfit(x.map((i) => i.id))} />
      ) : tab === "resumen" ? (
        <Summary items={items} onOpen={setEditing} onCombine={combine} />
      ) : tab === "outfits" ? (
        <>
          <div className="mb-4 flex flex-wrap gap-2"><button className="btn" disabled={!items.length} onClick={() => setTrying([])}><UserRound size={16} />Abrir mi probador</button><button className="btn2" disabled={items.length < 2} onClick={() => setBuilding("new")}><Plus size={16} />Armar outfit</button></div>
          {!outfits.length && <p className="text-suave">Todavía no tienes outfits. {items.length < 2 ? "Agrega al menos dos prendas para armar uno." : "Arma uno o guarda una sugerencia."}</p>}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {outfits.map((o) => (
              <article key={o.id} className="rounded-3xl border border-linea bg-carta p-4">
                <div className="mb-3 flex items-center justify-between gap-2"><h2 className="mr-auto truncate font-medium">{o.name}</h2>
                  <button aria-label={`Editar ${o.name}`} className="rounded-full p-2 text-suave hover:bg-lino" onClick={() => setBuilding(o)}><Pencil size={16} /></button>
                  <button aria-label={`Eliminar ${o.name}`} className="rounded-full p-2 text-suave hover:bg-lino hover:text-alerta" onClick={() => removeOutfit(o)}><Trash2 size={16} /></button></div>
                <div className="grid grid-cols-3 gap-2">{o.itemIds.map((id) => byId.get(id)).filter((i) => !!i).map((i) => <Photo key={i.id} blob={i.photo} alt={i.name} className="aspect-square w-full rounded-xl" />)}</div>
                <div className="mt-3 flex gap-2"><button className="btn2 flex-1" onClick={() => setTrying(o.itemIds.flatMap((id) => byId.get(id) ?? []))}><UserRound size={16} />Ver en mí</button><button className="btn2 flex-1" onClick={() => wear(o.itemIds)}>Me lo pongo</button></div>
              </article>
            ))}
          </div>
        </>
      ) : (
        <>
          {items.length > 0 && (
            <div className="mb-3 flex gap-2">
              <label className="relative min-w-0 flex-1 sm:max-w-sm"><Search size={16} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-suave" aria-hidden />
                <input type="search" aria-label="Buscar prenda" placeholder="Buscar" className="campo !rounded-full !pl-10" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
              <select aria-label="Ordenar" className="campo !w-auto !rounded-full" value={order} onChange={(e) => setOrder(e.target.value as Order)}><option value="recientes">Recientes</option><option value="mas">Más usadas</option><option value="menos">Menos usadas</option></select>
              <button className="btn2 !px-3" aria-label="Seleccionar varias" title="Seleccionar varias" aria-pressed={!!picked} onClick={() => (picked ? stopPicking() : setPicked(new Set()))}><CheckCheck size={16} /></button>
            </div>
          )}
          <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
            <button className="chip" aria-pressed={!category && !onlyFav && !onlyWash} onClick={() => { setCategory(null); setOnlyFav(false); setOnlyWash(false); }}>Todo</button>
            <button className="chip" aria-pressed={onlyFav} onClick={() => setOnlyFav(!onlyFav)}>Favoritas</button>
            {(washing > 0 || onlyWash) && <button className="chip" aria-pressed={onlyWash} onClick={() => setOnlyWash(!onlyWash)}>En lavado ({washing})</button>}
            {present.map((c) => <button key={c} className="chip" aria-pressed={category === c} onClick={() => setCategory(category === c ? null : c)}>{c}</button>)}
          </div>
          {!shown.length && (
            <div className="rounded-3xl border border-linea bg-carta px-6 py-14 text-center">
              <p className="text-lg font-medium">{items.length ? "No encontré prendas así" : "Empieza con tu primera prenda"}</p>
              {!items.length && <><p className="mx-auto mt-1 mb-5 max-w-sm text-sm text-suave">Puedes elegir varias fotos a la vez. Funciona también sin internet.</p><button className="btn" onClick={() => setEditing("new")}><Plus size={16} />Agregar prenda</button></>}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
            {shown.map((i) => (
              <article key={i.id} className="relative">
                <button className="group block w-full text-left" aria-label={`${picked ? "Seleccionar" : "Editar"} ${i.name}`} aria-pressed={picked ? picked.has(i.id) : undefined}
                  onClick={() => { if (!picked) return setEditing(i); const s = new Set(picked); if (!s.delete(i.id)) s.add(i.id); setPicked(s); setSure(false); }}>
                  <Photo blob={i.photo} alt="" className={`aspect-[4/5] w-full rounded-2xl bg-carta outline-marca group-aria-pressed:outline-3 ${i.washing ? "opacity-45" : ""}`} />
                  {i.washing && <span className="absolute top-2 left-2 flex items-center gap-1 rounded-full bg-carta/95 px-2.5 py-1.5 text-xs shadow-sm"><WashingMachine size={13} />En lavado</span>}
                  <span className="mt-2 block truncate text-sm font-medium">{i.name}</span>
                  <span className="block text-xs text-suave">{i.category}{i.worn > 0 && ` · usada ${i.worn} ${i.worn === 1 ? "vez" : "veces"}`}</span>
                </button>
                {!picked && <button aria-pressed={i.favorite} aria-label={`Favorita: ${i.name}`} className="absolute top-2 right-2 rounded-full bg-carta/95 p-2 shadow-sm"
                  onClick={async () => { await put("items", { ...i, favorite: !i.favorite }); await refresh(); }}><Heart size={16} className={i.favorite ? "fill-red-600 text-red-600" : "text-suave"} /></button>}
              </article>
            ))}
          </div>
        </>
      )}

      {picked && tab === "prendas" && (
        <div role="toolbar" aria-label="Acciones para la selección" className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 mx-auto max-w-xl px-3 sm:bottom-5">
          <div className="rounded-3xl border border-linea bg-carta p-3 shadow-lg">
            <div className="mb-2 flex items-center gap-4 px-1 text-sm"><p className="mr-auto">{picked.size ? `${picked.size} ${picked.size === 1 ? "elegida" : "elegidas"}` : "Toca las prendas que quieras"}</p>
              <button className="underline underline-offset-4" onClick={() => setPicked(new Set(shown.map((i) => i.id)))}>Todas</button><button className="underline underline-offset-4" onClick={stopPicking}>Cancelar</button></div>
            <button className="btn mb-2 w-full" disabled={!picked.size} onClick={() => setTrying(items!.filter((i) => picked.has(i.id)))}><UserRound size={16} />Ver en mí</button>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <button className="btn2" disabled={!picked.size || !!erasing} onClick={eraseMany}><Eraser size={16} />Quitar fondo</button>
              <select aria-label="Cambiar el tipo" className="campo !rounded-full !py-2 text-sm" disabled={!picked.size} value="" onChange={(e) => { const c = e.target.value as Category; patch({ category: c, warmth: defaultWarmth(c) }, `Ahora son: ${c}`); }}><option value="" disabled>Cambiar tipo</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
              <button className="btn2" disabled={!picked.size} onClick={() => patch({ washing: true }, "Marcadas en lavado")}><WashingMachine size={16} />A lavar</button>
              <button className="btn2" disabled={!picked.size} onClick={() => patch({ washing: false }, "Listas para usar")}><Shirt size={16} />Limpias</button>
              <button className="btn2" disabled={!picked.size} onClick={() => patch({ favorite: true }, "Agregadas a favoritas")}><Heart size={16} />Favoritas</button>
              <button className="btn2 text-alerta" disabled={!picked.size} onClick={() => { if (!sure) return setSure(true); const ids = [...picked]; stopPicking(); del(...ids); }}><Trash2 size={16} />{sure ? `¿Eliminar ${picked.size}?` : "Eliminar"}</button>
            </div>
          </div>
        </div>
      )}

      <footer className="mt-12 flex flex-wrap items-center gap-2 border-t border-linea pt-5 text-sm text-suave">
        <p className="mr-auto max-w-md">{nube === "desconectado" || nube === "sin_nube" ? "Tus prendas se guardan en este equipo. Para pasarlas a otro, lleva una copia y cárgala allá." : "Tus prendas se guardan en este equipo y en tu nube privada. Si quieres, descarga además una copia."}</p>
        <button className="btn2 text-tinta" disabled={!items?.length} onClick={() => exportAll()}><Download size={16} />Descargar copia</button>
        {send && <button className="btn2 text-tinta" disabled={!items?.length} onClick={() => exportAll(true)}><Send size={16} />Enviar copia</button>}
        {nube !== "desconectado" && nube !== "sin_nube" && nube !== "iniciando" && <button className="btn2 text-tinta" onClick={() => setChanging(true)}><KeyRound size={16} />Cambiar la clave</button>}
        <button className="btn2 text-tinta" onClick={() => file.current?.click()}><Upload size={16} />Cargar copia</button>
        <input ref={file} type="file" accept=".json,.txt,application/json,text/plain" className="hidden" onChange={(e) => { importAll(e.target.files?.[0]); e.target.value = ""; }} />
      </footer>

      {editing && <ItemForm item={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSave={save} onDelete={(id) => del(id)} onWash={wash}
        onMany={(f) => { setEditing(null); setMany(f); }} onCombine={combine} />}
      {many && <BulkForm files={many} onClose={() => setMany(null)} onSave={saveMany} />}
      {(trying ?? (wantsAvatar && items ? [] : null)) && <AvatarView items={trying ?? []} closet={items ?? []} avoid={avoid} look={look} onClose={() => { setTrying(null); if (location.hash === "#avatar") location.hash = ""; terminarAjustes().then(refresh, () => setNote("No se pudo guardar el ajuste de la prenda.")); }} onSave={(x) => saveOutfit(x.map((i) => i.id))} />}
      {changing && <Cloud change onClose={() => setChanging(false)} onDone={() => { setChanging(false); setNote("Clave cambiada. Anótala"); }} />}
      {(connecting || wantsCloud) && <Cloud onClose={() => { setConnecting(false); setLinked(false); }} onDone={(ok) => { setConnecting(false); setLinked(false); refresh(); setNote(ok ? "Listo: tu ropa se guarda en la nube" : "Clave correcta, pero falta subir tu ropa"); }} />}
      {building && items && <Builder items={items} outfit={building === "new" ? undefined : building} onClose={() => setBuilding(null)} onSave={async (ids, n) => { await saveOutfit(ids, n, building === "new" ? undefined : building); setBuilding(null); }} />}
      <div role="status" className={`pointer-events-none fixed inset-x-0 z-20 flex justify-center px-4 ${picked && tab === "prendas" ? "bottom-80 sm:bottom-60" : "bottom-20 sm:bottom-5"}`}>{noteState && <p className="flex items-center gap-4 rounded-full bg-[#2b2925] px-5 py-2.5 text-sm text-white shadow-lg">{noteState.text}{noteState.undo && <button className="pointer-events-auto font-semibold underline underline-offset-4" onClick={() => noteState.undo?.()}>Deshacer</button>}</p>}</div>
    </div>
  );
}

function Builder({ items, outfit, onClose, onSave }: { items: Item[]; outfit?: Outfit; onClose: () => void; onSave: (ids: string[], name: string) => Promise<void> }) {
  const [ids, setIds] = useState<string[]>(outfit?.itemIds ?? []);
  const [name, setName] = useState(outfit?.name ?? "");
  return (
    <Modal title={outfit ? "Editar outfit" : "Armar outfit"} onClose={onClose}>
      <input aria-label="Nombre del outfit" className="campo mb-3" placeholder="Nombre (opcional)" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
      <div className="grid max-h-[50dvh] grid-cols-3 gap-2 overflow-y-auto p-1">
        {items.map((i) => (
          <button key={i.id} type="button" aria-pressed={ids.includes(i.id)} aria-label={i.name} onClick={() => setIds((p) => (p.includes(i.id) ? p.filter((x) => x !== i.id) : [...p, i.id]))}
            className="overflow-hidden rounded-xl outline-marca aria-pressed:outline-3"><Photo blob={i.photo} alt="" className="aspect-square w-full" /></button>
        ))}
      </div>
      <button className="btn mt-4 w-full py-3" disabled={ids.length < 2} onClick={() => onSave(ids, name)}>{ids.length < 2 ? "Elige al menos dos prendas" : `Guardar con ${ids.length} prendas`}</button>
    </Modal>
  );
}
