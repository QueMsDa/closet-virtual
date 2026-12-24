import test from "node:test";
import assert from "node:assert/strict";

// Prueba la nube, que vive en el repo del portafolio (carpeta hermana), con Postgres en memoria.
// Se omite si PGlite no está instalado.
const lite = await import(process.env.PGLITE ?? "@electric-sql/pglite").catch(() => null);
test("nube", { skip: !lite && "falta pglite" }, async (t) => {
  const { usarBase, LIMITE, cuenta: c1, sync: s1 } = await import("../../portafolio/lib/closet.ts"), cuenta = { POST: c1 }, sync = { POST: s1 };
  const db = new lite.PGlite(); usarBase(db);
  const pedir = async (m, b, token, origin) => { const r = await m.POST(new Request("http://x/", { method: "POST", body: typeof b === "string" ? b : JSON.stringify(b), headers: { ...(token && { authorization: `Bearer ${token}` }), ...(origin && { origin }) } })); return { s: r.status, d: await r.json(), h: r.headers }; };
  const foto = "data:image/jpeg;base64,AAAA", c = (id, en, x = {}) => ({ tipo: "items", id, en, borrado: false, datos: { name: id + en }, foto, ...x });
  let a, b;
  await t.test("cuenta: una sola, con clave, y sin datos si no hay sesión", async () => {
    assert.equal((await pedir(cuenta, { accion: "estado" })).d.cuenta, false);
    assert.equal((await pedir(cuenta, { accion: "crear", clave: "corta" })).s, 400);
    a = (await pedir(cuenta, { accion: "crear", clave: "clave-larga-1" })).d.token; assert.ok(a);
    assert.equal((await pedir(cuenta, { accion: "crear", clave: "otra-clave-2" })).s, 409);
    b = (await pedir(cuenta, { accion: "entrar", clave: "clave-larga-1" })).d.token; assert.ok(b && b !== a);
    for (const k of [undefined, "falso"]) assert.equal((await pedir(sync, { equipo: "z", desde: 0, cambios: [] }, k)).s, 401);
  });
  await t.test("lo de un equipo llega al otro, gana lo más nuevo y borrar no destruye", async () => {
    await pedir(sync, { equipo: "A", desde: 0, cambios: [c("p1", 10), c("p2", 10)] }, a);
    let r = (await pedir(sync, { equipo: "B", desde: 0, cambios: [c("p1", 5)] }, b)).d;
    assert.deepEqual(r.cambios.map((x) => [x.id, x.datos.name, x.foto]), [["p1", "p110", foto], ["p2", "p210", foto]]);
    r = (await pedir(sync, { equipo: "B", desde: r.cambios.at(-1).seq, cambios: [c("p1", 20, { borrado: true, datos: {}, foto: undefined })] }, b)).d; assert.equal(r.cambios.length, 0);
    r = (await pedir(sync, { equipo: "A", desde: 0, cambios: [] }, a)).d; assert.deepEqual(r.cambios.map((x) => [x.id, x.borrado]), [["p1", true]]);
    const f = (await db.query("SELECT foto, datos FROM closet_datos WHERE id='p1'")).rows[0]; assert.equal(f.foto, foto); assert.equal(f.datos.name, "p110");
  });
  await t.test("muchas prendas pesadas llegan completas en partes", async () => {
    const gorda = "data:image/jpeg;base64," + "A".repeat(900_000);
    for (let i = 0; i < 9; i += 3) await pedir(sync, { equipo: "A", desde: 0, cambios: [0, 1, 2].map((k) => c("g" + (i + k), 30, { foto: gorda })) }, a);
    let desde = 0, mas = true, n = 0, v = 0;
    while (mas) { const r = (await pedir(sync, { equipo: "C", desde, cambios: [] }, a)).d; assert.ok(JSON.stringify(r).length < 4_400_000); n += r.cambios.length; desde = r.cambios.at(-1)?.seq ?? desde; mas = r.mas; v++; }
    assert.equal(n, 11); assert.ok(v > 1);
  });
  await t.test("al llegar al límite no guarda lo nuevo, conserva lo anterior y deja borrar", async () => {
    const antes = LIMITE.filas, n = async () => Number((await db.query("SELECT count(*) AS n FROM closet_datos")).rows[0].n), hay = await n();
    LIMITE.filas = hay;
    const r = await pedir(sync, { equipo: "A", desde: 0, cambios: [c("extra", 40)] }, a); assert.equal(r.s, 507); assert.equal(r.d.error, "llena"); assert.equal(await n(), hay);
    LIMITE.filas = 1; assert.equal((await pedir(sync, { equipo: "A", desde: 0, cambios: [c("g1", 50, { borrado: true, datos: {}, foto: undefined })] }, a)).s, 200);
    LIMITE.filas = antes;
  });
  await t.test("cambiar la clave: solo desde un equipo conectado", async () => {
    const cambiar = (clave, token, x = {}) => pedir(cuenta, { accion: "cambiar", clave, ...x }, token);
    for (const k of [undefined, "falso"]) assert.equal((await cambiar("clave-nueva-3", k)).s, 401);
    assert.equal((await cambiar("corta", a)).s, 400);
    assert.equal((await cambiar("clave-nueva-3", a)).s, 200);
    assert.equal((await pedir(cuenta, { accion: "entrar", clave: "clave-larga-1" })).s, 401);
    const vacio = { equipo: "Q", desde: 0, cambios: [] };
    assert.equal((await pedir(sync, vacio, b)).s, 200);
    const n = (await pedir(cuenta, { accion: "entrar", clave: "clave-nueva-3" })).d.token; assert.ok(n);
    assert.equal((await cambiar("clave-larga-1", a, { cerrar: true })).s, 200);
    assert.equal((await pedir(sync, vacio, n)).s, 401); assert.equal((await pedir(sync, vacio, a)).s, 200);
  });
  await t.test("avatar: solo con sesión, gana lo último, la cara no se pierde y las versiones viejas no lo reciben", async () => {
    const datos = { alto: 170, peso: 80, panza: 2, piel: "#aa7755", dentro: false }, cara = "data:image/png;base64,CARA";
    const ir = async (equipo, avatar, token = a) => { const r = await pedir(sync, { equipo, desde: 0, cambios: [], avatar }, token); return r.s === 200 ? r.d.avatar : r.s; };
    assert.equal(await ir("A", { en: 0, cara: false }), null);
    assert.equal(await ir("A", { en: 2, cara: true, datos, foto: cara }), null);
    for (const k of [null, "falso"]) assert.equal(await ir("Z", { en: 0, cara: false }, k), 401);
    assert.deepEqual(await ir("B", { en: 0, cara: false }), { datos, foto: cara, en: 2 });
    assert.deepEqual(await ir("B", { en: 1, cara: false, datos: { ...datos, peso: 60 }, foto: null }), { datos, foto: cara, en: 2 });
    assert.deepEqual(await ir("B", { en: 9, cara: false, datos: { ...datos, peso: 78 }, foto: null }), { datos: { ...datos, peso: 78 }, foto: cara, en: 9 });
    assert.equal((await ir("A", { en: 2, cara: true })).datos.peso, 78);
    assert.equal(await ir("A", { en: 9, cara: true }), null);
    const viejo = (await pedir(sync, { equipo: "V", desde: 0, cambios: [] }, a)).d; assert.ok(!("avatar" in viejo)); assert.ok(viejo.cambios.every((x) => x.tipo !== "perfil"));
    for (const x of [null, { en: 1 }, { en: 99, cara: true, datos: { ...datos, piel: "red" } }, { en: 99, cara: true, datos: { ...datos, otro: 1 } }, { en: 99, cara: true, datos, foto: "javascript:1" }]) assert.equal(await ir("A", x), 400);
  });
  await t.test("rechaza datos inválidos y otros sitios", async () => {
    for (const x of ["no json", "null", { equipo: "A", desde: 0, cambios: [c("x", 1, { tipo: "closet_cuenta" })] }, { equipo: "A", desde: 0, cambios: [c("x", 1, { foto: "javascript:1" })] }]) assert.equal((await pedir(sync, x, a)).s, 400);
    assert.equal((await pedir(cuenta, { accion: "estado" }, null, "https://otro.com")).h.get("access-control-allow-origin"), null);
    assert.equal((await pedir(cuenta, { accion: "estado" }, null, "http://localhost:4180")).h.get("access-control-allow-origin"), "http://localhost:4180");
    assert.equal((await pedir(cuenta, { accion: "estado" }, null, "https://mi-closet.vercel.app")).h.get("access-control-allow-origin"), "https://mi-closet.vercel.app");
  });
  await t.test("bloquea tras 5 claves malas", async () => {
    for (let i = 0; i < 5; i++) assert.equal((await pedir(cuenta, { accion: "entrar", clave: "mala-mala-" + i })).s, 401);
    assert.equal((await pedir(cuenta, { accion: "entrar", clave: "clave-larga-1" })).s, 429);
  });
});
