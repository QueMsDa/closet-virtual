import { cifrar, Falla, iguales, nuevaSal, nuevaSesion, OPTIONS, ruta, tx } from "./_nube.mjs";

export { OPTIONS };
export const POST = ruta(async (_req, { accion, clave }) => {
  if (accion === "estado") return { cuenta: await tx(async (q) => (await q("SELECT 1 FROM closet_cuenta")).rows.length > 0) };
  if (typeof clave !== "string" || clave.length < 8 || clave.length > 200) throw new Falla(400, "clave_corta");

  if (accion === "crear") return tx(async (q) => {
    if ((await q("SELECT 1 FROM closet_cuenta")).rows.length) throw new Falla(409, "ya_existe");
    const sal = nuevaSal();
    await q("INSERT INTO closet_cuenta (id, sal, clave) VALUES (1, $1, $2)", [sal, await cifrar(clave, sal)]);
    return { token: await nuevaSesion(q) };
  });

  if (accion === "entrar") {
    const r = await tx(async (q) => {
      const c = (await q("SELECT sal, clave, fallos, bloqueo > now() AS bloqueada FROM closet_cuenta")).rows[0];
      if (!c) throw new Falla(404, "sin_cuenta");
      if (c.bloqueada) throw new Falla(429, "espera");
      if (iguales(await cifrar(clave, c.sal), c.clave)) {
        await q("UPDATE closet_cuenta SET fallos = 0, bloqueo = NULL");
        return { token: await nuevaSesion(q) };
      }
      // Cada 5 fallos se bloquea 10 minutos. No se lanza aquí para que el conteo quede guardado.
      await q("UPDATE closet_cuenta SET fallos = fallos + 1, bloqueo = CASE WHEN (fallos + 1) % 5 = 0 THEN now() + interval '10 minutes' END");
      return null;
    });
    if (!r) throw new Falla(401, "clave_incorrecta");
    return r;
  }
  throw new Falla(400, "datos_invalidos");
});
