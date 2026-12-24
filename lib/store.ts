import type { Item, Outfit } from "./types";

// Todo se guarda en este dispositivo (IndexedDB). No hay nube que pueda fallar.
let dbp: Promise<IDBDatabase> | null = null;
function open() {
  dbp ??= new Promise((ok, no) => {
    const r = indexedDB.open("mi-closet", 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("items", { keyPath: "id" }); r.result.createObjectStore("outfits", { keyPath: "id" }); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => { dbp = null; no(r.error); };
  });
  return dbp;
}
type S = "items" | "outfits";
async function run(stores: S[], mode: IDBTransactionMode, f: (t: IDBTransaction) => void) {
  const db = await open();
  return new Promise<void>((ok, no) => {
    const t = db.transaction(stores, mode);
    t.oncomplete = () => ok(); t.onerror = () => no(t.error); t.onabort = () => no(t.error);
    f(t);
  });
}
export async function all<T>(s: S): Promise<T[]> {
  let q!: IDBRequest;
  await run([s], "readonly", (t) => { q = t.objectStore(s).getAll(); });
  return (q.result as (T & { createdAt: number })[]).sort((a, b) => b.createdAt - a.createdAt);
}
export const put = (s: S, ...v: (Item | Outfit)[]) => run([s], "readwrite", (t) => v.forEach((x) => t.objectStore(s).put(x)));
export const remove = (s: S, id: string) => run([s], "readwrite", (t) => { t.objectStore(s).delete(id); });

const toUrl = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = () => no(r.error); r.readAsDataURL(b); });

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
    items.push({ ...i, photo: await (await fetch(i.photo)).blob() });
  }
  await run(["items", "outfits"], "readwrite", (t) => {
    items.forEach((x) => t.objectStore("items").put(x));
    (d.outfits as Outfit[]).forEach((x) => t.objectStore("outfits").put(x));
  });
  return items.length;
}
