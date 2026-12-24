import { enderezarArriba, enderezarPantalon } from "./tipo.ts";
import type { Category } from "./types";

/** Muñeco dibujado para ver la ropa puesta. Todo se guarda y se dibuja solo en este equipo. */
export interface Avatar { alto: number; peso: number; panza: number; cara: Blob | null; piel: string; /** Remera o camisa metida en el pantalón. */ dentro?: boolean }
export const AVATAR: Avatar = { alto: 170, peso: 80, panza: 2, cara: null, piel: "#c98f6b" };
export const PANZA = ["Sin panza", "Poca", "Media", "Mucha"];
export const ANCHO = 700, ALTO = 1050;
const CX = ANCHO / 2;
type Punto = [number, number];

export interface Recorte { img: HTMLCanvasElement; alfa: Uint8ClampedArray }
/** Corrección a mano de una prenda: 1 = como salió; `y` la sube o la baja. */
export interface Ajuste { ancho: number; largo: number; y: number; giro?: number }
export const SIN_AJUSTE: Ajuste = { ancho: 1, largo: 1, y: 0 };
export interface Capa { tipo: Category; r: Recorte; ajuste?: Ajuste }

/** Lugares del cuerpo del probador; en cada uno va una prenda. */
export const LUGARES: { nombre: string; tipos: Category[] }[] = [
  { nombre: "Abrigo", tipos: ["Buzos", "Abrigos"] }, { nombre: "Arriba", tipos: ["Remeras", "Camisas", "Vestidos"] }, { nombre: "Abajo", tipos: ["Pantalones", "Shorts"] }, { nombre: "Zapatos", tipos: ["Zapatos"] },
];

/** Medio ancho del cuerpo a cada altura del dibujo, según el índice de masa corporal y la panza. */
export function silueta({ alto, peso, panza }: Pick<Avatar, "alto" | "peso" | "panza">) {
  const k = Math.min(2.2, Math.max(-0.6, (peso / (alto / 100) ** 2 - 22) / 10));
  const p: [number, number][] = [[178, 38], [205, 88 + k * 8], [232, 112 + k * 14], [285, 99 + k * 19], [340, 91 + k * 25 + panza * 2], [410, 84 + k * 31 + panza * 5], [465, 88 + k * 28 + panza * 3], [515, 95 + k * 22], [1000, 95 + k * 22]];
  const medio = (y: number) => {
    if (y <= p[0][0]) return p[0][1];
    const i = p.findIndex(([v]) => v >= y);
    if (i < 0) return p[p.length - 1][1];
    const [a, va] = p[i - 1], [b, vb] = p[i], t = (y - a) / (b - a);
    return va + (vb - va) * (t * t * (3 - 2 * t));
  };
  return { medio, k };
}

const lienzo = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const mediana = (v: number[]) => [...v].sort((a, b) => a - b)[v.length >> 1] ?? 0;

/** Tramos llenos de una fila: [inicio, fin]. */
function tramos({ img, alfa }: Recorte, fila: number) {
  const w = img.width, y = Math.min(img.height - 1, Math.max(0, Math.round(fila))), t: [number, number][] = [];
  let a = -1;
  for (let x = 0; x <= w; x++) { const on = x < w && alfa[y * w + x] > 127; if (on && a < 0) a = x; else if (!on && a >= 0) { if (x - a > w * 0.03) t.push([a, x]); a = -1; } }
  return t;
}
/** Ancho y centro de la pieza central entre dos alturas (0 a 1), sin contar las mangas. */
function centro(r: Recorte, a: number, b: number, entero = false) {
  const w = r.img.width, anchos: number[] = [], ejes: number[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = tramos(r, (a + ((b - a) * i) / 12) * r.img.height);
    const m = entero ? t.length && [t[0][0], t[t.length - 1][1]] : t.find(([x0, x1]) => x0 <= w / 2 && x1 >= w / 2) ?? t.sort((p, q) => q[1] - q[0] - (p[1] - p[0]))[0];
    if (m) { anchos.push(m[1] - m[0]); ejes.push((m[0] + m[1]) / 2); }
  }
  return { ancho: mediana(anchos) || w, eje: mediana(ejes) || w / 2 };
}
/**
 * Ancho del torso de una prenda de arriba. Con las mangas pegadas al cuerpo la silueta es una sola pieza, mucho más
 * ancha que un torso: ahí se calcula por el largo, y lo que sobra a los lados son las mangas.
 */
function torso(r: Recorte) {
  const m = centro(r, 0.6, 0.85), { width: w, height: h } = r.img;
  let sueltas = 0;
  for (let i = 0; i <= 20; i++) if (tramos(r, h * (0.3 + i * 0.025)).length >= 3) sueltas++;
  return sueltas < 3 && m.ancho > h * 0.86 ? { ancho: h * 0.72, eje: (centro(r, 0.02, 0.12).eje + w / 2) / 2, junta: true } : { ...m, junta: false };
}
/** Dibuja la prenda fila por fila para que siga el ancho del cuerpo. */
function ajustar(r: Recorte, y0: number, y1: number, eje: number, escala: (y: number) => number) {
  const c = lienzo(ANCHO, ALTO), x = c.getContext("2d", { willReadFrequently: true })!, { width: w, height: h } = r.img;
  for (let y = Math.round(y0); y < y1; y++) {
    const s = escala(y), v = ((y - y0) / (y1 - y0)) * h;
    x.drawImage(r.img, 0, Math.min(h - 1, v), w, Math.min(h / (y1 - y0) + 0.5, h - Math.min(h - 1, v)), CX - eje * s, y, w * s, 1.4);
  }
  return c;
}

/** Lleva un tramo de una fila de la prenda a su lugar en el cuerpo. */
function tira(x: CanvasRenderingContext2D, r: Recorte, v: number, alto: number, a: number, b: number, da: number, db: number, y: number) {
  if (b - a < 1 || db - da < 0.5) return;
  const h = r.img.height, f = Math.min(h - 1, Math.max(0, v * h));
  x.drawImage(r.img, a, f, b - a, Math.min(alto * h + 0.5, h - f), da, y, db - da, 1.4);
}
/** Bordes de la prenda por altura (0 a 1), suavizados. Las puntas se ignoran: un ruedo curvo no debe estirarse. */
function bordes(r: Recorte, desde: number, hasta: number) {
  const n = 100, v: Punto[] = [];
  for (let i = 0; i <= n; i++) { const t = tramos(r, (r.img.height - 1) * Math.min(hasta, Math.max(desde, i / n))); v.push(t.length ? [t[0][0], t[t.length - 1][1]] : v[i - 1] ?? [0, r.img.width]); }
  const s = v.map((_, i) => { const w = v.slice(Math.max(0, i - 2), i + 3); return [0, 1].map((k) => w.reduce((q, p) => q + p[k], 0) / w.length) as Punto; });
  return (f: number): Punto => { const p = Math.min(n, Math.max(0, f * n)), i = Math.min(n - 1, Math.floor(p)), t = p - i; return [s[i][0] + (s[i + 1][0] - s[i][0]) * t, s[i][1] + (s[i + 1][1] - s[i][1]) * t]; };
}
const mezcla = (a: number, b: number, t: number) => { const u = Math.min(1, Math.max(0, t)); return a + (b - a) * u * u * (3 - 2 * u); };

/**
 * Prenda con las mangas pegadas al torso en la foto: el torso va al torso y cada manga a su brazo, por separado.
 * `corte` es la altura donde se mete en el pantalón.
 */
function calzarJunta(r: Recorte, y0: number, y1: number, cuerpo: (y: number) => number, hombro: number, k: number, corte: number) {
  const lim = bordes(r, 0.03, 0.85), [a, b] = lim(0.72), h = r.img.height;
  // Dónde acaba el torso y empieza la manga: en el hueco entre los dos, o en la proporción usual si no se ve.
  const huecos: Punto[] = [];
  for (let v = 0.7; v < 0.96; v += 0.02) { const t = tramos(r, v * h); if (t.length >= 3) huecos.push([(t[0][1] + t[1][0]) / 2, (t[t.length - 2][1] + t[t.length - 1][0]) / 2]); }
  const costura: Punto = huecos.length > 2 ? [mediana(huecos.map((q) => q[0])), mediana(huecos.map((q) => q[1]))] : [a + (b - a) * 0.12, b - (b - a) * 0.12], eje = (costura[0] + costura[1]) / 2;
  const brazo = (y: number) => hombro + (y - 226) * 0.2, grosor = (y: number) => 36 + k * 6 - Math.max(0, y - 240) * 0.035;
  const torso = lienzo(ANCHO, ALTO), mangas = lienzo(ANCHO, ALTO), t = torso.getContext("2d", { willReadFrequently: true })!, m = mangas.getContext("2d", { willReadFrequently: true })!, paso = 1 / (y1 - y0), natural = (2 * cuerpo(400)) / (costura[1] - costura[0]);
  for (let y = Math.round(y0); y < y1; y++) {
    const v = (y - y0) * paso, [l, d] = lim(v), f = 0.86 + 0.14 * Math.min(1, v / 0.4), sl = Math.max(l, eje + (costura[0] - eje) * f), sd = Math.min(d, eje + (costura[1] - eje) * f);
    // Del cuello al hombro la tela sigue la caída de los hombros; después, el brazo.
    const yb = y - y0 + 178, meta = yb < 250 ? mezcla(46, brazo(250) + grosor(250), ((yb - 178) / 72) ** 0.62) : brazo(yb) + grosor(yb);
    // El cuello conserva su tamaño; la tela pasa de a poco a seguir el contorno del cuerpo.
    const lados = ([[l, sl], [d, sd]] as const).map(([o, q]) => {
      const fuera = mezcla(Math.min(meta + 10, Math.abs(eje - o) * natural), meta, v / 0.16);
      // Junto al hombro casi no hay manga en la foto: su parte crece igual que en la prenda, sin estirarse.
      return { o, q, fuera, dentro: Math.max(Math.min(cuerpo(y), fuera), fuera - Math.abs(o - q) * natural * 1.25) };
    });
    const [li, ld] = lados;
    if (y < corte) { tira(t, r, v, paso, li.q > l ? sl : Math.max(0, l - 6), eje, CX - li.dentro, CX, y); tira(t, r, v, paso, eje, ld.q < d ? sd : Math.min(r.img.width, d + 6), CX, CX + ld.dentro, y); }
    for (const [n, { o, q, fuera, dentro }] of lados.entries()) {
      const orilla = Math.min(r.img.width * 0.016, Math.abs(o - q) * 0.3); // la primera orilla se deja fuera: ahí quedan los hilos y restos del fondo
      if (Math.abs(o - q) < 1) continue;
      const borde = Math.max(yb < 330 ? 0 : brazo(yb) - grosor(yb), dentro - 14);
      if (n) tira(m, r, v, paso, q, o - orilla, CX + borde, CX + fuera, y); else tira(m, r, v, paso, o + orilla, q, CX - fuera, CX - borde, y);
    }
  }
  redondear(torso, 0.34); redondear(mangas, 0.5);
  sombra(m, true); m.drawImage(torso, 0, 0); sombra(m, false);
  const fin = y1 - 8;
  return { c: mangas, puños: ([-1, 1] as const).map((s) => ({ p: [CX + s * brazo(fin - y0 + 178), fin] as Punto, largo: Math.hypot(brazo(fin) - hombro, fin - 226) })) };
}

/** Pantalón o short: la cintura va a la cintura, el tiro al tiro y cada pierna a su pierna. */
function calzarPiernas(r: Recorte, y0: number, y1: number, medio: (y: number) => number, k: number, j: Ajuste, largo: boolean) {
  const lim = bordes(r, 0.03, 0.96), n = 100, h = r.img.height, hueco: (Punto | null)[] = [], cadera = medio(515);
  for (let i = 0; i <= n; i++) {
    const [a, b] = lim(i / n), t = tramos(r, (h - 1) * Math.min(0.96, i / n)); let m: Punto | null = null;
    for (let q = 1; q < t.length; q++) { const g: Punto = [t[q - 1][1], t[q][0]], c = (g[0] + g[1]) / 2; if (c > a + (b - a) * 0.28 && c < b - (b - a) * 0.28 && (!m || g[1] - g[0] > m[1] - m[0])) m = g; }
    hueco.push(m);
  }
  // El tiro: desde ahí hacia abajo casi siempre hay hueco. Si las piernas se tocan en la foto, se usa la altura usual.
  let tiro = n; for (let i = n, falta = 0; i > 12 && falta < 5; i--) { if (hueco[i]) { tiro = i; falta = 0; } else falta++; }
  const visto = tiro < n - 4, usual = largo ? 0.34 : 0.62, vt = visto && tiro / n < usual + 0.18 ? tiro / n : usual;
  const medioEn = (v: number) => { const [a, b] = lim(v); return (a + b) / 2; }, primero = visto ? hueco[tiro]! : null;
  const entre = (v: number): Punto => {
    const g = hueco[Math.min(n, Math.round(v * n))]; if (g) return g;
    const c = primero && v < tiro / n ? medioEn(vt) + ((primero[0] + primero[1]) / 2 - medioEn(vt)) * ((v - vt) / Math.max(0.01, tiro / n - vt)) : medioEn(v); return [c, c];
  };
  const yt = Math.min(y1 - 60, y0 + 172), [ta, tb] = lim(vt), s = (2 * medio(515) * 1.08) / (tb - ta);
  const fin = largo ? y1 : Math.min(y1 + 40, Math.max(y1 - 40, yt + (1 - vt) * h * s));
  const centroP = (y: number) => mezcla(cadera * 0.53, cadera * 0.6, (y - 545) / 400), pierna = (y: number) => (y < 745 ? mezcla(cadera * 0.47, 36 + k * 8, (y - 560) / 185) : mezcla(36 + k * 8, 22 + k * 3, (y - 745) / 220));
  const c = lienzo(ANCHO, ALTO), x = c.getContext("2d", { willReadFrequently: true })!;
  for (let y = Math.round(y0); y < fin; y++) {
    const arriba = y < yt, v = arriba ? ((y - y0) / (yt - y0)) * (vt - 0.015) : vt + ((y - yt) / (fin - yt)) * (1 - vt), alto = arriba ? vt / (yt - y0) : (1 - vt) / (fin - yt), [a, b] = lim(v), cad = Math.max(medio(y), y > 515 ? cadera : 0) * 1.07 * j.ancho;
    if (arriba) { tira(x, r, v, alto, Math.max(0, a - 4), Math.min(r.img.width, b + 4), CX - cad - 2, CX + cad + 2, y); continue; }
    const [g0, g1] = entre(v), u = (y - yt) / 110;
    for (const l of [-1, 1] as const) {
      const [p, q] = l < 0 ? [a, g0] : [g1, b], piel = pierna(y), mw = Math.min(piel * 1.75, Math.max(piel * 1.14, ((q - p) * s) / 2)) * j.ancho, cx = centroP(y);
      const fuera = mezcla(cad, cx + mw, u), dentro = Math.max(-1, mezcla(-1, cx - mw, (y - yt) / 60));
      if (l < 0) tira(x, r, v, alto, Math.max(0, p - 4), q, CX - fuera - 2, CX - dentro, y); else tira(x, r, v, alto, p, Math.min(r.img.width, q + 4), CX + dentro, CX + fuera + 2, y);
    }
  }
  // La luz pasa de a poco de la cadera entera a cada pierna, sin marcar una línea en el tiro.
  const luz = (y: number, l: 1 | -1): Punto => {
    const u = (y - yt + 50) / 170, cad = Math.max(medio(y), y > 515 ? cadera : 0) * 1.07 * j.ancho, g = pierna(y) * 1.3 * j.ancho, p: Punto = [mezcla(-cad, centroP(y) - g, u), mezcla(cad, centroP(y) + g, u)];
    return l > 0 ? [CX + p[0], CX + p[1]] : [CX - p[1], CX - p[0]];
  };
  return { c: redondear(c, 0.42, luz), fin, pie: centroP(955) };
}

const derechas = new WeakMap<Recorte, Map<number, Recorte>>(), automatico = new WeakMap<Recorte, number>();
/** La prenda con la cintura o los hombros arriba. `extra` son los cuartos de vuelta que pidió la persona. */
export function enderezar(r: Recorte, tipo: Category, extra = 0): Recorte {
  let auto = 0;
  const piernas = tipo === "Pantalones" || tipo === "Shorts";
  if (piernas || (tipo !== "Vestidos" && ARRIBA[tipo])) {
    auto = automatico.get(r) ?? -1;
    if (auto < 0) {
      const { width: w, height: h } = r.img, k = Math.max(w, h) / 120, a = Math.max(1, Math.round(w / k)), b = Math.max(1, Math.round(h / k)), f = new Float32Array(a * b);
      for (let y = 0; y < b; y++) for (let x = 0; x < a; x++) f[y * a + x] = r.alfa[Math.min(h - 1, Math.floor((y + 0.5) * k)) * w + Math.min(w - 1, Math.floor((x + 0.5) * k))] / 255;
      const v = { f, w: a, h: b }; auto = piernas ? enderezarPantalon(v, tipo === "Shorts").giro : enderezarArriba(v); automatico.set(r, auto);
    }
  }
  const n = (auto + extra) % 4;
  if (!n) return r;
  const ya = derechas.get(r) ?? new Map<number, Recorte>(); derechas.set(r, ya);
  if (!ya.has(n)) {
    const { width: w, height: h } = r.img, c = lienzo(n % 2 ? h : w, n % 2 ? w : h), x = c.getContext("2d", { willReadFrequently: true })!;
    x.translate(c.width / 2, c.height / 2); x.rotate((n * Math.PI) / 2); x.drawImage(r.img, -w / 2, -h / 2);
    const d = x.getImageData(0, 0, c.width, c.height).data, alfa = new Uint8ClampedArray(c.width * c.height);
    for (let i = 0; i < alfa.length; i++) alfa[i] = d[i * 4 + 3];
    ya.set(n, { img: c, alfa });
  }
  return ya.get(n)!;
}

/** Curva la tela hacia abajo en el centro, como cae sobre un cuerpo redondo. */
function curvar(c: HTMLCanvasElement, y0: number, medio: number, cuanto: number) {
  const s = lienzo(ANCHO, ALTO), x = s.getContext("2d", { willReadFrequently: true })!, h = ALTO - y0;
  for (let i = 0; i < ANCHO; i += 2) { const u = Math.min(1, Math.abs(i + 1 - CX) / medio); x.drawImage(c, i, y0, 2, h, i, y0, 2, h * (1 + cuanto * (1 - u * u))); }
  return s;
}
/** Da volumen: cada pieza (torso, manga o pierna) se aclara al centro y se oscurece hacia sus bordes. */
function redondear(c: HTMLCanvasElement, fuerza: number, limites?: (y: number, lado: 1 | -1) => Punto) {
  const x = c.getContext("2d", { willReadFrequently: true })!, d = x.getImageData(0, 0, ANCHO, ALTO), p = d.data;
  let antes: number[][] = [], ini = -1;
  for (let y = 0; y < ALTO; y++) {
    const t: number[][] = [];
    for (let i = 0, a = -1; i <= ANCHO; i++) { const on = i < ANCHO && p[(y * ANCHO + i) * 4 + 3] > 100; if (on && a < 0) a = i; else if (!on && a >= 0) { t.push([a, i, a, i]); a = -1; } }
    if (ini < 0 && t.length) ini = y;
    const paso = y - ini < 45 ? 0.3 : 0.05; // al comienzo la prenda se abre de golpe
    for (const q of t) {
      // Bordes suavizados con la fila anterior: el sombreado no salta donde se juntan manga y torso.
      const v = antes.reduce<number[] | null>((m, e) => (e[0] < q[1] && e[1] > q[0] && (!m || e[1] - e[0] > m[1] - m[0]) ? e : m), null);
      if (v) { q[2] = v[2] + (q[0] - v[2]) * paso; q[3] = v[3] + (q[1] - v[3]) * paso; }
      let m = (q[2] + q[3]) / 2, r = Math.max(4, (q[3] - q[2]) / 2);
      for (let i = q[0]; i < q[1]; i++) {
        if (limites && (i === q[0] || i === CX)) { const [a, b] = limites(y, i < CX ? -1 : 1); m = (a + b) / 2; r = Math.max(4, (b - a) / 2); }
        const u = Math.min(1, Math.abs(i - m) / r), z = 1 - fuerza * u ** 3, l = 9 * fuerza * (1 - u) * (i < m ? 1 : 0.4), k = (y * ANCHO + i) * 4;
        p[k] = p[k] * z + l; p[k + 1] = p[k + 1] * z + l; p[k + 2] = p[k + 2] * z + l;
      }
    }
    antes = t;
  }
  x.putImageData(d, 0, 0);
  return c;
}

/** Dónde termina la manga a cada lado; null si no tiene. */
function puño(c: HTMLCanvasElement, lado: 1 | -1, hombro: Punto, borde: (y: number) => number): { p: Punto; largo: number } | null {
  const px = c.getContext("2d")!.getImageData(0, 0, ANCHO, ALTO).data, v: [number, number, number][] = [];
  let max = 0;
  for (let y = 180; y < 760; y += 3) for (let x = lado > 0 ? CX : 0; x < (lado > 0 ? ANCHO : CX); x += 3) {
    if (px[(y * ANCHO + x) * 4 + 3] < 128 || Math.abs(x - CX) < borde(y) + 8) continue;
    const d = Math.hypot(x - hombro[0], y - hombro[1]); max = Math.max(max, d); v.push([x, y, d]);
  }
  if (max < 45 || v.length < 12) return null;
  const f = v.filter(([, , d]) => d > max * 0.88), n = f.length;
  return { p: [f.reduce((s, q) => s + q[0], 0) / n, f.reduce((s, q) => s + q[1], 0) / n], largo: max };
}

/** Aclara (f > 0) u oscurece (f < 0) un color. */
export function tono(hex: string, f: number) {
  return "#" + [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16); return Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)).toString(16).padStart(2, "0"); }).join("");
}
/** Con `piel`, el miembro se ve redondo: luz al centro y sombra en los bordes. */
function miembro(x: CanvasRenderingContext2D, a: Punto, b: Punto, ra: number, rb: number, piel?: string) {
  const d = Math.atan2(b[1] - a[1], b[0] - a[0]);
  if (piel) {
    const r = Math.max(ra, rb), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, g = x.createLinearGradient(mx + Math.sin(d) * r, my - Math.cos(d) * r, mx - Math.sin(d) * r, my + Math.cos(d) * r);
    g.addColorStop(0, tono(piel, -0.2)); g.addColorStop(0.45, tono(piel, 0.08)); g.addColorStop(1, tono(piel, -0.2)); x.fillStyle = g;
  }
  x.beginPath(); x.arc(a[0], a[1], ra, d + Math.PI / 2, d - Math.PI / 2); x.arc(b[0], b[1], rb, d - Math.PI / 2, d + Math.PI / 2); x.closePath(); x.fill();
}
/** Manga o pierna de tela: redonda donde nace y recta en el borde. */
function funda(x: CanvasRenderingContext2D, a: Punto, b: Punto, ra: number, rb: number) {
  const d = Math.atan2(b[1] - a[1], b[0] - a[0]), s = Math.sin(d), c = Math.cos(d);
  x.beginPath(); x.arc(a[0], a[1], ra, d + Math.PI / 2, d - Math.PI / 2); x.lineTo(b[0] + s * rb, b[1] - c * rb); x.lineTo(b[0] - s * rb, b[1] + c * rb); x.closePath(); x.fill();
}
function tronco(x: CanvasRenderingContext2D, medio: (y: number) => number, y0: number, y1: number, extra = 0) {
  x.beginPath();
  for (let y = y0; y <= y1; y += 4) x.lineTo(CX + medio(y) + extra, y);
  for (let y = y1; y >= y0; y -= 4) x.lineTo(CX - medio(y) - extra, y);
  x.closePath(); x.fill();
}
/**
 * En una foto extendida las mangas quedan abiertas; aquí se giran desde el hombro para que caigan.
 * El tronco se dibuja encima, así la unión no se nota.
 */
function bajarMangas(c: HTMLCanvasElement, cuerpo: (y: number) => number, y0: number) {
  const sale = lienzo(ANCHO, ALTO), x = sale.getContext("2d", { willReadFrequently: true })!, bx = cuerpo(290) - 12, px = c.getContext("2d")!.getImageData(0, 0, ANCHO, ALTO).data;
  // El giro parte del borde de arriba del hombro, para que no quede una punta ni un hueco.
  const tope = (l: number) => { const q = Math.round(CX + l * bx); let y = 0; while (y < 400 && px[(y * ANCHO + q) * 4 + 3] < 128) y++; return y < 400 ? y + 3 : y0 + 46; };
  const lado = (l: 1 | -1, dentro: number, giro: number) => { const p = new Path2D(); p.moveTo(CX + l * bx, 0); p.lineTo(CX + l * bx, tope(l)); p.lineTo(CX + l * (bx - dentro), tope(l) + dentro * Math.tan(giro) + 3); p.lineTo(CX + l * (bx - dentro), 285); for (let y = 290; y <= ALTO; y += 10) p.lineTo(CX + l * (cuerpo(y) + 5 - dentro / 3), y); p.lineTo(l > 0 ? ANCHO : 0, ALTO); p.lineTo(l > 0 ? ANCHO : 0, 0); p.closePath(); return p; };
  const giros = ([-1, 1] as const).map((l) => {
    const py = tope(l), h: Punto = [CX + l * bx, py], p = puño(c, l, h, cuerpo);
    return { l, py, giro: p ? Math.min(1.1, Math.max(0, Math.atan2(Math.abs(p.p[0] - h[0]), p.p[1] - h[1]) - (p.largo > 230 ? 0.24 : 0.36))) : 0 };
  });
  if (giros.every((g) => g.giro < 0.05)) return c;
  for (const { l, py, giro } of giros) { x.save(); x.translate(CX + l * bx, py); x.rotate(l * giro); x.translate(-CX - l * bx, -py); x.clip(lado(l, 34, giro)); x.drawImage(c, 0, 0); x.restore(); }
  const t = lienzo(ANCHO, ALTO), y = t.getContext("2d")!;
  y.drawImage(c, 0, 0); y.globalCompositeOperation = "destination-out";
  for (const { l } of giros) y.fill(lado(l, 0, 0));
  x.drawImage(t, 0, 0);
  // Rellena con la misma tela los huequitos que quedan en la axila al girar la manga.
  x.globalCompositeOperation = "destination-over";
  for (const { l } of giros) { x.save(); x.beginPath(); x.rect(CX + (l > 0 ? bx - 14 : -bx - 20), y0 + 60, 34, 95); x.clip(); x.drawImage(c, l * 16, 0); x.restore(); }
  return sale;
}

/** Luz y sombra de la panza sobre lo que ya está dibujado en la capa. */
function volumen(x: CanvasRenderingContext2D, medio: (y: number) => number, fuerza: number) {
  x.save(); x.globalCompositeOperation = "source-atop";
  const r = medio(410) * 1.12, luz = x.createRadialGradient(CX - r * 0.2, 385, 0, CX, 400, r);
  luz.addColorStop(0, `rgba(255,255,255,${0.17 * fuerza})`); luz.addColorStop(0.5, `rgba(255,255,255,${0.06 * fuerza})`); luz.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = luz; x.fillRect(CX - r, 400 - r, r * 2, r * 2);
  // Bajo la panza, una sombra ancha y difusa.
  x.translate(CX, 478); x.scale(1, 0.24);
  const bajo = x.createRadialGradient(0, 0, 0, 0, 0, r * 0.85); bajo.addColorStop(0, `rgba(0,0,0,${0.24 * fuerza})`); bajo.addColorStop(0.5, `rgba(0,0,0,${0.13 * fuerza})`); bajo.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = bajo; x.fillRect(-r, -r, r * 2, r * 2);
  x.restore();
}

/** Sombra suave que la ropa deja sobre lo que tiene debajo. */
function sombra(x: CanvasRenderingContext2D, on: boolean) { x.shadowColor = on ? "rgba(0,0,0,.3)" : "transparent"; x.shadowBlur = on ? 9 : 0; x.shadowOffsetY = on ? 4 : 0; }
function mano(x: CanvasRenderingContext2D, m: Punto, d: number, l: 1 | -1, piel: string) {
  x.save(); x.translate(m[0], m[1]); x.rotate(d); x.scale(1, l);
  x.fillStyle = tono(piel, -0.04); x.strokeStyle = tono(piel, -0.28); x.lineWidth = 1.6; x.lineCap = "round";
  // Con la palma hacia el cuerpo, el pulgar queda del lado de adentro.
  x.beginPath(); x.ellipse(14, 13, 15, 6, 0.55, 0, 7); x.fill();
  x.beginPath(); x.moveTo(-6, -14); x.bezierCurveTo(12, -20, 34, -17, 45, -8); x.bezierCurveTo(49, 0, 46, 10, 36, 12); x.bezierCurveTo(20, 17, 6, 16, -6, 14); x.closePath(); x.fill();
  for (const y of [-7, 0, 6]) { x.beginPath(); x.moveTo(27, y); x.lineTo(43, y * 0.9); x.stroke(); }
  x.restore();
}
function pie(x: CanvasRenderingContext2D, cx: number, l: number, piel: string) {
  const g = x.createLinearGradient(0, 960, 0, 1012); g.addColorStop(0, tono(piel, -0.12)); g.addColorStop(1, tono(piel, 0.05));
  x.fillStyle = g; x.beginPath(); const t = cx - l * 5; x.moveTo(t - 16, 950); x.bezierCurveTo(t - 20, 985, cx - 32, 996, cx - 28, 1006); x.lineTo(cx + 28, 1006); x.bezierCurveTo(cx + 32, 996, t + 20, 985, t + 16, 950); x.closePath(); x.fill();
  // El dedo gordo va hacia adentro.
  [10, 7.5, 7, 6.5, 5.5].reduce((p, r) => { x.fillStyle = tono(piel, 0.04); x.beginPath(); x.arc(cx + l * (p + r), 1005, r, 0, 7); x.fill(); x.fillStyle = tono(piel, 0.35); x.beginPath(); x.ellipse(cx + l * (p + r), 1006, r * 0.5, r * 0.4, 0, 0, 7); x.fill(); return p + r * 1.72; }, -31);
}

const ARRIBA: Partial<Record<Category, { holgura: number; min: number; max: number }>> = {
  Remeras: { holgura: 1.09, min: 325, max: 368 }, Camisas: { holgura: 1.11, min: 340, max: 385 }, Buzos: { holgura: 1.17, min: 335, max: 380 }, Abrigos: { holgura: 1.21, min: 350, max: 560 }, Vestidos: { holgura: 1.1, min: 480, max: 700 },
};
const ORDEN: Category[] = ["Zapatos", "Shorts", "Pantalones", "Vestidos", "Remeras", "Camisas", "Buzos", "Abrigos"];
export const sePrueba = (c: Category) => ORDEN.includes(c);

export function dibujar(destino: HTMLCanvasElement, a: Avatar, cara: CanvasImageSource | null, capas: Capa[]) {
  destino.width = ANCHO; destino.height = ALTO;
  const x = destino.getContext("2d")!, { medio, k } = silueta(a), fuerza = Math.min(1, 0.15 + a.panza * 0.25 + Math.max(0, k) * 0.2);
  const orden = capas.filter((c) => sePrueba(c.tipo)).map((c) => ({ ...c, r: enderezar(c.r, c.tipo, c.ajuste?.giro) })).sort((p, q) => ORDEN.indexOf(p.tipo) - ORDEN.indexOf(q.tipo));
  const tops = orden.filter((c) => ARRIBA[c.tipo]), bajo = orden.find((c) => c.tipo === "Pantalones" || c.tipo === "Shorts"), zapatos = orden.find((c) => c.tipo === "Zapatos");

  // Ropa de arriba, ya con la forma del cuerpo.
  const arriba = tops.map(({ tipo, r, ajuste: j = SIN_AJUSTE }, n) => {
    const o = ARRIBA[tipo]!, m = torso(r), dentro = !!a.dentro && !!bajo && (tipo === "Remeras" || tipo === "Camisas");
    // Metida en el pantalón, la tela se recoge hacia la cintura.
    const cuerpo = (y: number) => (dentro && !m.junta && y > 405 ? medio(Math.min(515, y)) * (1.05 + (o.holgura * j.ancho - 1.05) * Math.max(0, 1 - (y - 405) / 45)) : suelto(y)), suelto = (y: number) => (y > 410 ? Math.max(medio(410) * 0.97, medio(Math.min(515, y))) : medio(Math.max(290, y))) * o.holgura * j.ancho, ancho = (y: number) => (2 * cuerpo(y)) / m.ancho;
    const alto = Math.min(o.max, Math.max(o.min, (r.img.height * ancho(400)) / j.ancho)) * j.largo, y0 = 178 + j.y;
    if (m.junta) {
      const q = calzarJunta(r, y0, Math.min(ALTO, y0 + Math.min(alto, (tipo === "Abrigos" ? 440 : 385) * j.largo)), (y) => medio(Math.min(515, Math.max(290, y))) * (o.holgura - 0.03) * j.ancho, medio(232) - 20, k, dentro ? 460 + (bajo.ajuste?.y ?? 0) : ALTO);
      return { c: q.c, borde: cuerpo, dentro, puños: q.puños };
    }
    const c = redondear(bajarMangas(curvar(ajustar(r, y0, Math.min(ALTO, y0 + alto), m.eje, ancho), y0, cuerpo(410), 0.03 + 0.012 * a.panza), cuerpo, y0), 0.3);
    if (n < tops.length - 1) { // lo de abajo no asoma por las mangas de lo de encima
      const t = c.getContext("2d")!; t.globalCompositeOperation = "destination-in"; tronco(t, medio, 160, y0 + alto + 6, 6);
    }
    if (dentro) { // lo que va metido no asoma por los lados del pantalón
      const t = c.getContext("2d")!, w = cuerpo(480) + 12; t.globalCompositeOperation = "destination-out"; t.fillStyle = "#000"; t.fillRect(CX - w, 446 + (bajo.ajuste?.y ?? 0) + 14, w * 2, ALTO); t.globalCompositeOperation = "source-over";
    }
    return { c, borde: cuerpo, dentro, puños: null };
  });

  // Pantalón: las piernas del muñeco siguen a las de la prenda.
  const cadera = medio(515);
  let tobillo = cadera * 0.6, pies: Punto = [-tobillo, tobillo], piel0 = 545, abajo: HTMLCanvasElement | null = null;
  if (bajo) {
    const largo = bajo.tipo === "Pantalones", j = bajo.ajuste ?? SIN_AJUSTE, y0 = 446 + j.y, y1 = Math.min(ALTO, y0 + (largo ? 522 : 259) * j.largo);
    const p = calzarPiernas(bajo.r, y0, y1, medio, k, j, largo);
    abajo = p.c; tobillo = p.pie; pies = [-tobillo, tobillo];
    piel0 = p.fin - (largo ? 34 : 60); // bajo la prenda no se dibuja la pierna: así no asoma por los costados
  }

  // Brazos: apuntan hacia donde va la manga más larga.
  const brazos = ([-1, 1] as const).map((lado) => {
    const h: Punto = [CX + lado * (medio(232) - 22), 226];
    const p = arriba.map((q) => (q.puños ? q.puños[lado < 0 ? 0 : 1] : puño(q.c, lado, h, q.borde))).filter((q) => !!q).sort((q, r) => r.largo - q.largo)[0];
    const largo = Math.max(292, p?.largo ?? 0), ang = p ? Math.max(0.16, Math.atan2(Math.abs(p.p[0] - h[0]), p.p[1] - h[1])) : 0.24 + Math.max(0, k) * 0.06;
    const ir = (d: Punto, a: number, l: number): Punto => [d[0] + lado * Math.sin(a) * l, d[1] + Math.cos(a) * l];
    if (p && p.largo > 250) return { h, c: [(h[0] + p.p[0]) / 2, (h[1] + p.p[1]) / 2] as Punto, m: p.p, tapado: true, larga: true };
    // Manga corta muy abierta: el brazo sale por la manga y el antebrazo cae.
    const c = ir(h, p ? ang - 0.09 : ang, p ? p.largo * 0.78 : largo * 0.46);
    return { h, c, m: ir(c, Math.min(ang, 0.22), p ? Math.max(130, 292 - p.largo * 0.78) : largo * 0.5), tapado: !!p, larga: false };
  });

  x.clearRect(0, 0, ANCHO, ALTO);
  x.fillStyle = "rgba(0,0,0,.13)"; x.beginPath(); x.ellipse(CX, 1012, 190, 17, 0, 0, 7); x.fill();
  x.fillStyle = a.piel;
  for (const l of [-1, 1]) {
    const t = pies[l < 0 ? 0 : 1], rodilla: Punto = [CX + (l * cadera * 0.5 + t) / 2, 745];
    x.save(); x.beginPath(); x.rect(0, bajo ? piel0 : 0, ANCHO, ALTO); x.clip();
    miembro(x, [CX + l * cadera * 0.5, 545], rodilla, cadera * 0.47, 33 + k * 8, a.piel);
    miembro(x, rodilla, [CX + t, 965], 33 + k * 8, 19 + k * 3, a.piel);
    x.restore();
    if (!zapatos) pie(x, CX + t + l * 5, l, a.piel);
  }
  for (const { h, c, m, tapado, larga } of brazos) { if (larga) continue; if (!tapado) miembro(x, h, c, 29 + k * 6, 23 + k * 5, a.piel); miembro(x, c, m, (tapado ? 20 : 23) + k * 5, 15 + k * 2, a.piel); }
  const cuello = x.createLinearGradient(0, 150, 0, 205); cuello.addColorStop(0, tono(a.piel, -0.38)); cuello.addColorStop(1, a.piel);
  x.fillStyle = cuello; x.beginPath(); x.moveTo(CX - 33, 130); x.lineTo(CX + 33, 130); const vestido = brazos.every((b) => b.tapado), ala = vestido ? 40 : 62;
  x.quadraticCurveTo(CX + 33, 182, CX + ala, 198); x.lineTo(CX - ala, 198); x.quadraticCurveTo(CX - 33, 182, CX - 33, 130); x.fill();
  // Con mangas, solo se ve piel en el escote.
  if (vestido) { x.beginPath(); x.moveTo(CX - 40, 196); x.lineTo(CX + 40, 196); x.lineTo(CX + 26, 262); x.lineTo(CX - 26, 262); x.fill(); } else tronco(x, medio, 186, 540);

  // Ropa base gris, para lo que no se haya elegido.
  if (!bajo) { x.fillStyle = "#6d7278"; const c = lienzo(ANCHO, ALTO), t = c.getContext("2d", { willReadFrequently: true })!; t.fillStyle = x.fillStyle; for (const l of [-1, 1]) funda(t, [CX + l * cadera * 0.5, 540], [CX + l * (cadera * 0.5 + tobillo) / 2, 715], cadera * 0.51, 45 + k * 9); tronco(t, medio, 455, 560, 2); redondear(c, 0.3); x.drawImage(c, 0, 0); }
  if (!tops.length) {
    const c = lienzo(ANCHO, ALTO), t = c.getContext("2d")!; t.fillStyle = "#b9bdc1"; tronco(t, medio, 196, 505, 3);
    for (const { h, c: m } of brazos) { const q = 0.74; t.beginPath(); t.moveTo(CX, 186); t.lineTo(h[0], h[1] - 33 - k * 6); t.lineTo(h[0], 300); t.lineTo(CX, 300); t.fill(); funda(t, h, [h[0] + (m[0] - h[0]) * q, h[1] + (m[1] - h[1]) * q], 33 + k * 6, 34 + k * 6); }
    redondear(c, 0.3);
    t.globalCompositeOperation = "destination-out"; t.beginPath(); t.ellipse(CX, 190, 37, 24, 0, 0, 7); t.fill(); t.globalCompositeOperation = "source-over";
    volumen(t, medio, fuerza); x.drawImage(c, 0, 0);
  }

  if (zapatos) {
    const { ancho: ja, y: jy } = zapatos.ajuste ?? SIN_AJUSTE, { width: w, height: h } = zapatos.r.img, mitad = tramos(zapatos.r, h * 0.5), par = mitad.length === 2 && tramos(zapatos.r, h * 0.8).length === 2;
    if (par) { // cada zapato en su pie
      const corte = (mitad[0][1] + mitad[1][0]) / 2, s = Math.min(92 / Math.max(corte, w - corte), 150 / h) * ja;
      for (const [l, x0, x1] of [[-1, 0, corte], [1, corte, w]]) x.drawImage(zapatos.r.img, x0, 0, x1 - x0, h, CX + pies[l < 0 ? 0 : 1] + l * 4 - ((x1 - x0) * s) / 2, 1016 + jy - h * s, (x1 - x0) * s, h * s);
    } else { const s = Math.min((tobillo * 2 + 130) / w, 130 / h) * ja; x.drawImage(zapatos.r.img, CX - (w * s) / 2, 1016 + jy - h * s, w * s, h * s); }
  }
  const poner = (v: typeof arriba) => { if (!v.length) return; const c = lienzo(ANCHO, ALTO), t = c.getContext("2d")!; for (const q of v) t.drawImage(q.c, 0, 0); volumen(t, medio, fuerza); x.drawImage(c, 0, 0); };
  sombra(x, true);
  poner(arriba.filter((q) => q.dentro));
  if (abajo) x.drawImage(abajo, 0, 0);
  poner(arriba.filter((q) => !q.dentro));
  sombra(x, false);

  for (const { c, m } of brazos) { mano(x, m, Math.atan2(m[1] - c[1], m[0] - c[0]), m[0] > CX ? 1 : -1, a.piel); }
  if (cara) x.drawImage(cara, CX - 56, 23, 112, 149);
  else {
    x.fillStyle = a.piel; x.beginPath(); x.ellipse(CX, 97, 49, 66, 0, 0, 7); x.fill();
    x.fillStyle = "#2b211c"; x.beginPath(); x.ellipse(CX, 60, 58, 48, 0, Math.PI, 0); x.quadraticCurveTo(CX + 20, 38, CX - 58, 60); x.fill();
    for (const l of [-1, 1]) { x.beginPath(); x.arc(CX + l * 20, 88, 4.5, 0, 7); x.fill(); }
    x.strokeStyle = "#2b211c"; x.lineWidth = 3; x.lineCap = "round"; x.beginPath(); x.arc(CX, 108, 17, 0.35, Math.PI - 0.35); x.stroke();
  }
}

/** Dónde está la cabeza en un retrato sin fondo: desde el pelo hasta donde se angosta el cuello. */
export function ubicarCabeza(alfa: Uint8ClampedArray, w: number, h: number) {
  const fila = (y: number) => { let a = -1, b = -1; for (let x = 0; x < w; x++) if (alfa[y * w + x] > 127) { if (a < 0) a = x; b = x; } return a < 0 ? null : [a, b]; };
  let y0 = 0; while (y0 < h - 1 && !fila(y0)) y0++;
  let max = 0, x = w / 2, fin = 0;
  for (let y = y0; y < h; y++) {
    const f = fila(y); if (!f) break;
    const n = f[1] - f[0];
    if (n > max) { if (max > w * 0.08 && fin) break; max = n; x = (f[0] + f[1]) / 2; } else if (n < max * 0.78 && !fin) fin = y;
    if (y - y0 > max * 2.2 && max > w * 0.08) break;
  }
  const alto = Math.min(fin ? max * 1.42 : h * 0.45, h - y0);
  return { x, y: y0 + alto / 2, alto: Math.max(alto, h * 0.08) };
}
