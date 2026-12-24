import { alCambiar, encolarTodo, meta, pendientes, recibir, setMeta, subidos, toBlob, toUrl, uno, type Entrante, type Pendiente, type S } from "./store";
import type { Item, Outfit } from "./types";

export type Estado = "iniciando" | "sin_nube" | "desconectado" | "guardando" | "guardado" | "sin_internet" | "llena" | "falla";
let estado: Estado = "iniciando";
const oyentes = new Set<() => void>();
export const leerEstado = () => estado;
export const oirEstado = (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f); }; };
function poner(e: Estado) { if (e !== estado) { estado = e; oyentes.forEach((f) => f()); } }

const MENSAJES: Record<string, string> = {
  sin_base: "La nube todavía no tiene una base de datos conectada.",
  base_no_responde: "La base de datos no responde. Inténtalo más tarde.",
  clave_corta: "La clave debe tener al menos 8 caracteres.",
  clave_incorrecta: "Esa clave no es correcta.",
  ya_existe: "Ya existe una clave para este closet. Entra con ella.",
  espera: "Demasiados intentos. Espera 10 minutos.",
};
class ErrorNube extends Error { codigo: string; constructor(codigo: string) { super(MENSAJES[codigo] ?? "La nube no responde. Inténtalo más tarde."); this.codigo = codigo; } }

// La nube vive en la base del portafolio (lib/closet.ts de ese proyecto). La usan la web y la app de la PC.
const NUBE = "https://portafolio-kappa-sooty-41.vercel.app/api/closet";
const CON_NUBE = ["https://mi-closet.vercel.app", "http://localhost:4180"];

async function pedir(ruta: "cuenta" | "sync", cuerpo: unknown, token?: string) {
  const base = CON_NUBE.includes(location.origin) ? NUBE : "/api";
  let r: Response;
  try {
    r = await fetch(`${base}/${ruta}`, { method: "POST", signal: AbortSignal.timeout(45_000), body: JSON.stringify(cuerpo), headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) } });
  } catch { throw new ErrorNube("red"); }
  const d = await r.json().catch(() => null);
  if (!r.ok || !d) throw new ErrorNube(d?.error ?? "error");
  return d;
}

export const hayCuenta = async (): Promise<boolean> => (await pedir("cuenta", { accion: "estado" })).cuenta;
export async function conectar(clave: string, nueva: boolean) {
  const { token } = await pedir("cuenta", { accion: nueva ? "crear" : "entrar", clave });
  await activa; // que una sincronización anterior no se cruce con el equipo nuevo
  // Equipo nuevo y cursor en cero: baja todo lo que haya en la nube y sube todo lo de aquí.
  await setMeta({ token, equipo: crypto.randomUUID(), desde: 0 });
  await encolarTodo();
  await activa;
  await sincronizar();
}

let alRecibir = () => {};
async function empacar(p: Pendiente) {
  const v = p.borrado ? null : await uno(p.tipo, p.id);
  if (!v) return { tipo: p.tipo, id: p.id, en: p.en, borrado: true, datos: {} };
  const { photo, ...datos } = v as Item & { en?: number };
  return { tipo: p.tipo, id: p.id, en: p.en, borrado: false, datos, foto: photo ? await toUrl(photo) : null };
}

async function vuelta(token: string) {
  for (;;) {
    const cola = await pendientes(), lote: Pendiente[] = [], cambios = [];
    let peso = 0;
    for (const p of cola) {
      const c = await empacar(p), n = JSON.stringify(c).length;
      if (lote.length && (peso + n > 3_500_000 || lote.length >= 50)) break;
      lote.push(p); cambios.push(c); peso += n;
    }
    const desde = (await meta<number>("desde")) ?? 0;
    const r = await pedir("sync", { equipo: await meta<string>("equipo"), desde, cambios }, token);
    await subidos(lote);
    const llegan: Entrante[] = [];
    for (const c of r.cambios as { tipo: S; id: string; en: number; borrado: boolean; datos: object; foto: string | null; seq: number }[])
      llegan.push({ tipo: c.tipo, id: c.id, en: c.en, borrado: c.borrado, valor: c.borrado ? null : ({ ...c.datos, ...(c.foto && { photo: await toBlob(c.foto) }) } as Item | Outfit) });
    if (llegan.length) { await recibir(llegan, r.cambios.at(-1).seq); alRecibir(); }
    if (!r.mas && !(await pendientes()).length) return;
  }
}

/** Sin base de datos conectada no se ofrece la nube: la app sigue completa en el equipo. */
let sinBase = false;
async function sinSesion() {
  if (!sinBase) try { await hayCuenta(); return poner("desconectado"); } catch (e) { sinBase = e instanceof ErrorNube && e.codigo === "sin_base"; }
  poner("sin_nube");
}

let activa: Promise<void> | null = null, otra = false;
export function sincronizar(): Promise<void> {
  if (activa) { otra = true; return activa; }
  activa = (async () => {
    try {
      const token = await meta<string>("token");
      if (!token) return await sinSesion();
      if ((await pendientes()).length) poner("guardando");
      do { otra = false; await vuelta(token); } while (otra);
      poner("guardado");
    } catch (e) {
      const c = e instanceof ErrorNube ? e.codigo : "";
      if (c === "sin_sesion") { await setMeta({ token: "" }); poner("desconectado"); }
      else poner(c === "red" ? "sin_internet" : c === "llena" ? "llena" : "falla");
    } finally { activa = null; }
  })();
  return activa;
}

/** Sincroniza al abrir, tras cada cambio, al volver a la app, al recuperar internet y cada 30 s. */
export function iniciarNube(f: () => void) {
  alRecibir = f;
  const ir = () => { if (document.visibilityState === "visible") sincronizar(); };
  alCambiar(() => { sincronizar(); });
  ir();
  const t = setInterval(ir, 30_000);
  window.addEventListener("online", ir); document.addEventListener("visibilitychange", ir);
  return () => { clearInterval(t); alCambiar(() => {}); window.removeEventListener("online", ir); document.removeEventListener("visibilitychange", ir); };
}
