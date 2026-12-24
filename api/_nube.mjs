import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import pg from "pg";

const derive = promisify(scrypt);
/** Vercel puede agregar un prefijo al nombre (p. ej. STORAGE_DATABASE_URL): se busca por contenido. */
export function buscarUrl(env) {
  const esPg = (v) => /^postgres(ql)?:\/\//.test(v ?? "");
  for (const k of ["DATABASE_URL", "POSTGRES_URL"]) if (esPg(env[k])) return env[k];
  const otras = Object.keys(env).filter((k) => esPg(env[k])).sort();
  const k = otras.find((x) => !/UNPOOLED|NON_POOLING|PRISMA|NO_SSL/.test(x)) ?? otras[0];
  return k && env[k];
}
const URL_BASE = buscarUrl(process.env);
let pool, override, ready;

/** Solo para pruebas: usa otra base en vez de Postgres. */
export const usarBase = (b) => { override = b; ready = undefined; };

export class Falla extends Error { constructor(status, codigo) { super(codigo); this.status = status; } }

async function conn() {
  if (override) return { q: (t, p) => override.query(t, p), fin() {} };
  if (!URL_BASE) throw new Falla(503, "sin_base");
  pool ??= new pg.Pool({ connectionString: URL_BASE, max: 2, connectionTimeoutMillis: 8000, idleTimeoutMillis: 5000 }).on("error", () => {});
  let c;
  try { c = await pool.connect(); } catch (e) { console.error(e); throw new Falla(503, "base_no_responde"); }
  return { q: (t, p) => c.query(t, p), fin: (e) => c.release(e) };
}

const TABLAS = [
  `CREATE TABLE IF NOT EXISTS closet_cuenta (id int PRIMARY KEY CHECK (id = 1), sal text NOT NULL, clave text NOT NULL, fallos int NOT NULL DEFAULT 0, bloqueo timestamptz)`,
  `CREATE TABLE IF NOT EXISTS closet_sesiones (hash text PRIMARY KEY, creada timestamptz NOT NULL DEFAULT now())`,
  `CREATE SEQUENCE IF NOT EXISTS closet_seq`,
  `CREATE TABLE IF NOT EXISTS closet_datos (tipo text NOT NULL, id text NOT NULL, datos jsonb NOT NULL, foto text, en bigint NOT NULL, borrado boolean NOT NULL DEFAULT false, equipo text NOT NULL, seq bigint NOT NULL, PRIMARY KEY (tipo, id))`,
  `CREATE INDEX IF NOT EXISTS closet_datos_seq ON closet_datos (seq)`,
];

/** Ejecuta f en una transacción exclusiva: dos equipos nunca se pisan. */
export async function tx(f) {
  const c = await conn();
  let roto;
  try {
    await c.q("BEGIN");
    await c.q("SELECT pg_advisory_xact_lock(7340021)");
    if (!ready) for (const t of TABLAS) await c.q(t);
    const r = await f(c.q);
    await c.q("COMMIT");
    ready = true;
    return r;
  } catch (e) { await c.q("ROLLBACK").catch((x) => { roto = x; }); throw e; } finally { c.fin(roto); }
}

const hash = (t) => createHash("sha256").update(t).digest("hex");
export const cifrar = async (clave, sal) => (await derive(clave, sal, 64)).toString("hex");
export const iguales = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
export const nuevaSal = () => randomBytes(16).toString("hex");
export async function nuevaSesion(q) {
  const token = randomBytes(32).toString("base64url");
  await q("INSERT INTO closet_sesiones (hash) VALUES ($1)", [hash(token)]);
  return token;
}
export async function exigirSesion(q, req) {
  const t = /^Bearer (.+)$/.exec(req.headers.get("authorization") ?? "")?.[1];
  const r = t && (await q("SELECT 1 FROM closet_sesiones WHERE hash = $1", [hash(t)]));
  if (!r || !r.rows.length) throw new Falla(401, "sin_sesion");
}

const ORIGEN_PC = "http://localhost:4180";
const cabeceras = (req) => ({ "Cache-Control": "no-store", Vary: "Origin", ...(req.headers.get("origin") === ORIGEN_PC && { "Access-Control-Allow-Origin": ORIGEN_PC, "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "POST" }) });

export const OPTIONS = (req) => new Response(null, { status: 204, headers: cabeceras(req) });
export const ruta = (f) => async (req) => {
  try {
    let b;
    try { b = await req.json(); } catch { throw new Falla(400, "datos_invalidos"); }
    if (!b || typeof b !== "object") throw new Falla(400, "datos_invalidos");
    return Response.json(await f(req, b), { headers: cabeceras(req) });
  } catch (e) {
    if (!(e instanceof Falla)) console.error(e);
    return Response.json({ error: e instanceof Falla ? e.message : "error" }, { status: e instanceof Falla ? e.status : 500, headers: cabeceras(req) });
  }
};
