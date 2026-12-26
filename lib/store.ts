import type { Ajuste, Avatar } from "./avatar";
import type { Item, Outfit } from "./types";

// Todo se guarda primero en este dispositivo (IndexedDB). Cada cambio queda además en una cola
// ("cola") que lib/nube.ts sube a la nube cuando hay sesión e internet.
export type S = "items" | "outfits";
export interface Pendiente { clave: string; tipo: S; id: string; en: number; borrado: boolean }
type Marca = { id: string; createdAt: number; en?: number };

let dbp: Promise<IDBDatabase> | null = null;
function open() {
  dbp ??= new Promise((ok, no) => {
    const r = indexedDB.open("mi-closet", 2);
    r.onupgradeneeded = (e) => {
      const db = r.result;
      if (e.oldVersion < 1) { db.createObjectStore("items", { keyPath: "id" }); db.createObjectStore("outfits", { keyPath: "id" }); }
      if (e.oldVersion < 2) { db.createObjectStore("cola", { keyPath: "clave" }); db.createObjectStore("meta"); }
    };
    r.onsuccess = () => {
      // Si otra pestaña trae una versión más nueva, se suelta la base para no trabarla.
      r.result.onversionchange = () => { r.result.close(); dbp = null; };
      ok(r.result);
    };
    r.onerror = () => { dbp = null; no(r.error); };
  });
  return dbp;
}
async function run(stores: string[], mode: IDBTransactionMode, f: (t: IDBTransaction) => void) {
  const db = await open();
  return new Promise<void>((ok, no) => {
    const t = db.transaction(stores, mode);
    t.oncomplete = () => ok(); t.onerror = () => no(t.error); t.onabort = () => no(t.error);
    f(t);
  });
}
async function read<T>(s: string, f: (o: IDBObjectStore) => IDBRequest): Promise<T> {
  let q!: IDBRequest;
  await run([s], "readonly", (t) => { q = f(t.objectStore(s)); });
  return q.result as T;
}

export async function all<T>(s: S): Promise<T[]> {
  return (await read<(T & { createdAt: number })[]>(s, (o) => o.getAll())).sort((a, b) => b.createdAt - a.createdAt);
}

let avisar = () => {};
export const alCambiar = (f: () => void) => { avisar = f; };
const encolar = (t: IDBTransaction, tipo: S, id: string, en: number, borrado: boolean) =>
  t.objectStore("cola").put({ clave: `${tipo}:${id}`, tipo, id, en, borrado } satisfies Pendiente);

/** Hora del cambio; siempre mayor que la anterior aunque el reloj del equipo esté atrasado. */
const hora = (antes?: Marca) => Math.max(Date.now(), (antes?.en ?? 0) + 1);

function escribir(t: IDBTransaction, s: S, v: (Item | Outfit)[]) {
  for (const x of v) {
    const g = t.objectStore(s).get(x.id);
    g.onsuccess = () => { const en = hora(g.result); t.objectStore(s).put({ ...x, en }); encolar(t, s, x.id, en, false); };
  }
}
export async function put(s: S, ...v: (Item | Outfit)[]) { await run([s, "cola"], "readwrite", (t) => escribir(t, s, v)); avisar(); }
export async function remove(s: S, id: string) {
  await run([s, "cola"], "readwrite", (t) => {
    const g = t.objectStore(s).get(id);
    g.onsuccess = () => { encolar(t, s, id, hora(g.result), true); t.objectStore(s).delete(id); };
  });
  avisar();
}

// --- Para lib/nube.ts ---
export const meta = <T>(k: string) => read<T | undefined>("meta", (o) => o.get(k));
export const setMeta = (v: Record<string, unknown>) => run(["meta"], "readwrite", (t) => { for (const [k, x] of Object.entries(v)) t.objectStore("meta").put(x, k); });
/** El avatar (medidas y cara) queda en este equipo y, si está conectado, en la nube privada. No va en la copia. */
export type AvatarGuardado = Avatar & { en?: number };
export const leerAvatar = () => meta<AvatarGuardado>("avatar");
/** Versión del avatar. Los guardados antes de la nube no tienen hora: entre ellos gana el que ya tiene cara. */
export const versionAvatar = (a?: AvatarGuardado) => (a ? a.en ?? (a.cara ? 2 : 1) : 0);
const oyentesAvatar = new Set<(a: AvatarGuardado) => void>();
/** Avisa cuando llega un avatar desde otro equipo. */
export const oirAvatar = (f: (a: AvatarGuardado) => void) => { oyentesAvatar.add(f); return () => { oyentesAvatar.delete(f); }; };
let esperaAvatar: ReturnType<typeof setTimeout> | undefined;
export async function guardarAvatar(a: Avatar) {
  await run(["meta"], "readwrite", (t) => {
    const m = t.objectStore("meta"), g = m.get("avatar");
    g.onsuccess = () => { const v = g.result as AvatarGuardado | undefined; m.put({ ...a, cara: a.cara ?? v?.cara ?? null, en: Math.max(Date.now(), versionAvatar(v) + 1) }, "avatar"); };
  });
  // Las barras de altura y peso cambian muchas veces seguidas: se sube una sola vez, al final.
  clearTimeout(esperaAvatar); esperaAvatar = setTimeout(() => avisar(), 1500);
}
/** Aplica el avatar de la nube. Si aquí se editó mientras tanto, se conserva lo de aquí y solo se completa la cara. */
export async function recibirAvatar(n: Avatar & { en: number }) {
  let queda = n as AvatarGuardado;
  await run(["meta"], "readwrite", (t) => {
    const m = t.objectStore("meta"), g = m.get("avatar");
    g.onsuccess = () => {
      const v = g.result as AvatarGuardado | undefined;
      queda = v && versionAvatar(v) > n.en ? { ...v, cara: v.cara ?? n.cara } : { ...n, cara: n.cara ?? v?.cara ?? null };
      m.put(queda, "avatar"); m.put(n.en, "avatarSubido");
    };
  });
  oyentesAvatar.forEach((f) => f(queda));
}
/** Ajustes a mano que todavía no se escriben: las barras cambian muchas veces seguidas. */
const ajustes = new Map<string, Ajuste | null>();
let esperaAjuste: ReturnType<typeof setTimeout> | undefined;
export function guardarAjuste(id: string, a: Ajuste | null) { ajustes.set(id, a); clearTimeout(esperaAjuste); esperaAjuste = setTimeout(() => { terminarAjustes().catch(() => {}); }, 900); }
/** Escribe lo pendiente en cada prenda, sobre su versión más reciente. */
export async function terminarAjustes() {
  clearTimeout(esperaAjuste);
  if (!ajustes.size) return;
  const v = [...ajustes];
  await run(["items", "cola"], "readwrite", (t) => { for (const [id, ajuste] of v) { const g = t.objectStore("items").get(id); g.onsuccess = () => { if (g.result) escribir(t, "items", [{ ...g.result, ajuste }]); }; } });
  for (const [id, a] of v) if (ajustes.get(id) === a) ajustes.delete(id);
  avisar();
}
export async function leerAjustes(): Promise<Record<string, Ajuste>> {
  const items = await all<Item>("items"), r: Record<string, Ajuste> = {}, viejos = await meta<Record<string, Ajuste> | null>("ajustes");
  // Antes se guardaban aparte, solo en este equipo: pasan a su prenda una sola vez.
  if (viejos) { for (const i of items) if (viejos[i.id] && i.ajuste === undefined) ajustes.set(i.id, viejos[i.id]); await terminarAjustes(); await setMeta({ ajustes: null }); for (const i of items) if (viejos[i.id] && i.ajuste === undefined) i.ajuste = viejos[i.id]; }
  for (const i of items) { const a = ajustes.has(i.id) ? ajustes.get(i.id) : i.ajuste; if (a) r[i.id] = a; }
  return r;
}
/** Foto de antes de quitarle el fondo. Queda solo en este equipo, para poder volver a ella. */
export interface Original { photo: Blob; color: string }
export const leerOriginal = (id: string) => meta<Original>(`original:${id}`);
export const guardarOriginal = (id: string, o: Original | null) => run(["meta"], "readwrite", (t) => { const m = t.objectStore("meta"); if (o) m.put(o, `original:${id}`); else m.delete(`original:${id}`); });
/** Al abrir: suelta las originales de prendas que ya no están. */
export const limpiarOriginales = () => run(["items", "meta"], "readwrite", (t) => {
  const g = t.objectStore("items").getAllKeys(), m = t.objectStore("meta"), k = m.getAllKeys();
  k.onsuccess = () => { const hay = new Set(g.result); for (const x of k.result) if (typeof x === "string" && x.startsWith("original:") && !hay.has(x.slice(9))) m.delete(x); };
});
export const pendientes = () => read<Pendiente[]>("cola", (o) => o.getAll());
export const uno = (s: S, id: string) => read<((Item | Outfit) & Marca) | undefined>(s, (o) => o.get(id));

/** Al conectar este equipo: todo lo que ya tenía entra a la cola, con su hora original. */
export const encolarTodo = () => run(["items", "outfits", "cola"], "readwrite", (t) => {
  for (const s of ["items", "outfits"] as const) {
    const g = t.objectStore(s).getAll();
    g.onsuccess = () => (g.result as Marca[]).forEach((x) => encolar(t, s, x.id, x.en ?? x.createdAt, false));
  }
});

/** Quita de la cola lo subido, salvo que se haya vuelto a editar mientras tanto. */
export const subidos = (v: Pendiente[]) => run(["cola"], "readwrite", (t) => {
  const c = t.objectStore("cola");
  for (const p of v) { const g = c.get(p.clave); g.onsuccess = () => { if (g.result?.en === p.en) c.delete(p.clave); }; }
});

export interface Entrante { tipo: S; id: string; en: number; borrado: boolean; valor: Item | Outfit | null }
/** Aplica cambios de otros equipos y avanza el cursor en la misma transacción. */
export const recibir = (v: Entrante[], desde: number) => run(["items", "outfits", "cola", "meta"], "readwrite", (t) => {
  for (const e of v) {
    const clave = `${e.tipo}:${e.id}`, o = t.objectStore(e.tipo), g = o.get(e.id), p = t.objectStore("cola").get(clave);
    p.onsuccess = () => {
      if (Math.max((g.result as Marca | undefined)?.en ?? 0, (p.result as Pendiente | undefined)?.en ?? 0) > e.en) return;
      if (e.borrado || !e.valor) o.delete(e.id); else o.put({ ...e.valor, en: e.en });
      t.objectStore("cola").delete(clave);
    };
  }
  t.objectStore("meta").put(desde, "desde");
});

export const toUrl = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = () => no(r.error); r.readAsDataURL(b); });
export const toBlob = async (u: string) => (await fetch(u)).blob();

export async function backup(): Promise<Blob> {
  const items = await all<Item>("items"), outfits = await all<Outfit>("outfits");
  const packed = [];
  for (const i of items) packed.push({ ...i, photo: await toUrl(i.photo) });
  return new Blob([JSON.stringify({ app: "mi-closet", version: 1, items: packed, outfits })], { type: "application/json" });
}

export async function restore(file: File): Promise<number> {
  const d = JSON.parse(await file.text());
  if (d?.app !== "mi-closet" || !Array.isArray(d.items) || !Array.isArray(d.outfits)) throw new Error("Ese archivo no es una copia de Mi Closet");
  const items: Item[] = [];
  for (const i of d.items) {
    if (typeof i.photo !== "string" || !i.photo.startsWith("data:image/")) throw new Error("La copia está dañada");
    items.push({ ...i, photo: await toBlob(i.photo) });
  }
  await run(["items", "outfits", "cola"], "readwrite", (t) => { escribir(t, "items", items); escribir(t, "outfits", d.outfits as Outfit[]); });
  avisar();
  return items.length;
}
