import { alCambiar, encolarTodo, leerAvatar, meta, pendientes, recibir, recibirAvatar, setMeta, subidos, toBlob, toUrl, uno, versionAvatar, type Entrante, type Pendiente, type S } from "./store";
import { nuevoId } from "./id";
import type { Item, Outfit } from "./types";

export type Estado = "iniciando" | "sin_nube" | "desconectado" | "guardando" | "guardado" | "sin_internet" | "llena" | "falla";
let estado: Estado = "iniciando";
const oyentes = new Set<() => void>();
export const leerEstado = () => estado;
export const oirEstado = (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f); }; };
function poner(e: Estado) { if (e !== estado) { estado = e; oyentes.forEach((f) => f()); } }
/** Motivo del último problema y avance, para mostrarlo tal cual en pantalla. */
let detalle = "";
export const leerDetalle = () => detalle;
function contar(t: string) { if (t !== detalle) { detalle = t; oyentes.forEach((f) => f()); } }

const MENSAJES: Record<string, string> = {
  sin_base: "La nube todavía no tiene una base de datos conectada.",
  base_no_responde: "La base de datos no responde. Inténtalo más tarde.",
  clave_corta: "La clave debe tener al menos 8 caracteres.",
  clave_incorrecta: "Esa clave no es correcta.",
  ya_existe: "Ya existe una clave para este closet. Entra con ella.",
  espera: "Demasiados intentos. Espera 10 minutos.",
  sin_sesion: "Este equipo ya no está conectado. Entra otra vez con tu clave.",
  sin_cuenta: "Todavía no hay una clave creada.",
  red: "No se pudo llegar a la nube. Revisa tu conexión.",
  lenta: "La conexión está muy lenta. Prueba con wifi.",
  datos_invalidos: "La nube no aceptó los datos.",
};
class ErrorNube extends Error { codigo: string; constructor(codigo: string) { super(MENSAJES[codigo] ?? "La nube no responde. Inténtalo más tarde."); this.codigo = codigo; } }

// La nube vive en la base del portafolio (lib/closet.ts de ese proyecto). La usan la web y la app de la PC.
const NUBE = "https://portafolio-kappa-sooty-41.vercel.app/api/closet";
const CON_NUBE = ["https://mi-closet.vercel.app", "http://localhost:4180"];

async function pedir(ruta: "cuenta" | "sync", cuerpo: unknown, token?: string) {
  const base = CON_NUBE.includes(location.origin) ? NUBE : "/api";
  // Sin AbortSignal.timeout ni AbortSignal.any: no existen en teléfonos con navegador antiguo.
  const corte = new AbortController(), reloj = setTimeout(() => corte.abort(), 90_000);
  try {
    const r = await fetch(`${base}/${ruta}`, { method: "POST", signal: corte.signal, body: JSON.stringify(cuerpo), headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) } });
    const d = await r.json().catch(() => null);
    if (!r.ok || !d) throw new ErrorNube(d?.error ?? `error ${r.status}`);
    return d;
  } catch (e) { throw e instanceof ErrorNube ? e : new ErrorNube(corte.signal.aborted ? "lenta" : "red"); } finally { clearTimeout(reloj); }
}

export const hayCuenta = async (): Promise<boolean> => (await pedir("cuenta", { accion: "estado" })).cuenta;
export async function conectar(clave: string, nueva: boolean) {
  const { token } = await pedir("cuenta", { accion: nueva ? "crear" : "entrar", clave });
  await activa; // que una sincronización anterior no se cruce con el equipo nuevo
  // Equipo nuevo y cursor en cero: baja todo lo que haya en la nube y sube todo lo de aquí.
  await setMeta({ token, equipo: nuevoId(), desde: 0, avatarSubido: 0 });
  await encolarTodo();
  await activa;
  saltar.clear();
  await sincronizar();
  return estado === "guardado";
}

/** Cambia la clave desde este equipo, que ya está conectado. `cerrar` saca a los demás equipos. */
export async function cambiarClave(clave: string, cerrar: boolean) {
  const token = await meta<string>("token");
  if (!token) throw new ErrorNube("sin_sesion");
  await pedir("cuenta", { accion: "cambiar", clave, cerrar }, token);
}

let alRecibir = () => {};
async function empacar(p: Pendiente) {
  const v = p.borrado ? null : await uno(p.tipo, p.id);
  if (!v) return { tipo: p.tipo, id: p.id, en: p.en, borrado: true, datos: {} };
  // Algunos teléfonos pierden el tipo de la foto guardada; siempre se guardan como JPEG.
  const { photo, ...datos } = v as Item & { en?: number };
  return { tipo: p.tipo, id: p.id, en: p.en, borrado: false, datos, foto: photo ? await toUrl(/^image\/(jpeg|png|webp)$/.test(photo.type) ? photo : new Blob([photo], { type: "image/jpeg" })) : null };
}

/** Lo que este equipo sabe del avatar; medidas y cara van solo si cambiaron desde la última vez. */
async function empacarAvatar() {
  const a = await leerAvatar(), en = versionAvatar(a), base = { en, cara: !!a?.cara };
  if (!a || en === (await meta<number>("avatarSubido"))) return base;
  const { alto, peso, panza, piel, dentro, cara } = a;
  return { ...base, datos: { alto, peso, panza, piel, dentro: !!dentro }, foto: cara ? await toUrl(/^image\/(jpeg|png|webp)$/.test(cara.type) ? cara : new Blob([cara], { type: "image/png" })) : null };
}

/** Prendas que no se pueden subir (foto ilegible): se apartan para que no frenen a las demás. */
const saltar = new Set<string>();
const LOTE = 700_000;

async function vuelta(token: string) {
  let suelto = false;
  for (;;) {
    const cola = (await pendientes()).filter((p) => !saltar.has(p.clave)), lote: Pendiente[] = [], cambios = [];
    let peso = 0;
    for (const p of cola) {
      const c = await empacar(p).catch(() => null);
      if (!c) { saltar.add(p.clave); continue; }
      const n = JSON.stringify(c).length;
      if (lote.length && (suelto || peso + n > LOTE || lote.length >= 50)) break;
      lote.push(p); cambios.push(c); peso += n;
    }
    const desde = (await meta<number>("desde")) ?? 0;
    if (lote.length) { poner("guardando"); contar(cola.length > lote.length ? `Faltan ${cola.length}` : ""); }
    const avatar = await empacarAvatar();
    let r;
    try { r = await pedir("sync", { equipo: await meta<string>("equipo"), desde, cambios, avatar }, token); } catch (e) {
      // Si el servidor rechaza un grupo, se prueba de a una para apartar solo la que falla.
      if (!(e instanceof ErrorNube) || e.codigo !== "datos_invalidos" || !lote.length) throw e;
      if (lote.length === 1) saltar.add(lote[0].clave); else suelto = true;
      continue;
    }
    await subidos(lote);
    if (r.avatar) await recibirAvatar({ ...r.avatar.datos, cara: r.avatar.foto ? await toBlob(r.avatar.foto) : null, en: r.avatar.en });
    else if (r.avatar === null && "datos" in avatar) await setMeta({ avatarSubido: avatar.en });
    const llegan: Entrante[] = [];
    for (const c of r.cambios as { tipo: S; id: string; en: number; borrado: boolean; datos: object; foto: string | null; seq: number }[])
      llegan.push({ tipo: c.tipo, id: c.id, en: c.en, borrado: c.borrado, valor: c.borrado ? null : ({ ...c.datos, ...(c.foto && { photo: await toBlob(c.foto) }) } as Item | Outfit) });
    if (llegan.length) { await recibir(llegan, r.cambios[r.cambios.length - 1].seq); alRecibir(); }
    if (!r.mas && !(await pendientes()).some((p) => !saltar.has(p.clave))) return;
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
      do { otra = false; await vuelta(token); } while (otra);
      contar(saltar.size ? `${saltar.size === 1 ? "1 prenda no se pudo subir" : `${saltar.size} prendas no se pudieron subir`}: vuelve a ponerle la foto` : "");
      poner("guardado");
    } catch (e) {
      const c = e instanceof ErrorNube ? e.codigo : "";
      contar(c === "sin_sesion" ? "" : e instanceof ErrorNube ? (MENSAJES[c] ? e.message : `${e.message} (${c})`) : `Error en este equipo: ${e instanceof Error ? e.message : e}`);
      if (c === "sin_sesion") { await setMeta({ token: "" }); poner("desconectado"); }
      else poner(c === "red" || c === "lenta" ? "sin_internet" : c === "llena" ? "llena" : "falla");
    } finally {
      activa = null;
      // Si volvió internet o hubo un cambio justo mientras fallaba, no espera los 30 s.
      if (otra) { otra = false; setTimeout(sincronizar, 1000); }
    }
  })();
  return activa;
}

/** Sincroniza al abrir, tras cada cambio, al volver a la app, al recuperar internet y cada 30 s. */
export function iniciarNube(f: () => void) {
  alRecibir = f;
  const ir = () => { if (document.visibilityState === "visible") sincronizar(); };
  alCambiar(() => { saltar.clear(); sincronizar(); });
  ir();
  const t = setInterval(ir, 30_000);
  window.addEventListener("online", ir); document.addEventListener("visibilitychange", ir);
  return () => { clearInterval(t); alCambiar(() => {}); window.removeEventListener("online", ir); document.removeEventListener("visibilitychange", ir); };
}
