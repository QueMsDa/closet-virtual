import { exigirSesion, Falla, OPTIONS, ruta, tx } from "./_nube.mjs";

export { OPTIONS };
const corto = (x) => typeof x === "string" && x.length > 0 && x.length <= 80;
const valido = (c) => c && (c.tipo === "items" || c.tipo === "outfits") && corto(c.id) && Number.isSafeInteger(c.en) && typeof c.borrado === "boolean" &&
  c.datos && typeof c.datos === "object" && JSON.stringify(c.datos).length < 20_000 &&
  (c.foto == null || (typeof c.foto === "string" && c.foto.length < 3_000_000 && /^data:image\/(jpeg|png|webp);base64,/.test(c.foto)));

export const POST = ruta(async (req, { equipo, desde, cambios }) => {
  if (!corto(equipo) || !Number.isSafeInteger(desde) || !Array.isArray(cambios) || cambios.length > 100 || !cambios.every(valido)) throw new Falla(400, "datos_invalidos");
  return tx(async (q) => {
    await exigirSesion(q, req);
    // Gana el cambio más reciente. Borrar solo marca: la prenda y su foto siguen en la base.
    for (const c of cambios) await q(
      `INSERT INTO closet_datos AS d (tipo, id, datos, foto, en, borrado, equipo, seq) VALUES ($1, $2, $3::jsonb, $4, $5, $6, $7, nextval('closet_seq'))
       ON CONFLICT (tipo, id) DO UPDATE SET datos = CASE WHEN excluded.borrado THEN d.datos ELSE excluded.datos END, foto = COALESCE(excluded.foto, d.foto),
         en = excluded.en, borrado = excluded.borrado, equipo = excluded.equipo, seq = excluded.seq WHERE excluded.en >= d.en`,
      [c.tipo, c.id, JSON.stringify(c.datos), c.foto ?? null, c.en, c.borrado, equipo]);
    const { rows } = await q(
      `SELECT tipo, id, datos, CASE WHEN borrado THEN NULL ELSE foto END AS foto, en, borrado, seq FROM closet_datos WHERE seq > $1 AND equipo <> $2 ORDER BY seq LIMIT 40`, [desde, equipo]);
    // Vercel limita cada respuesta a 4,5 MB.
    const salen = []; let peso = 0;
    for (const r of rows) { peso += (r.foto?.length ?? 0) + 2000; if (salen.length && peso > 3_500_000) break; salen.push({ ...r, en: Number(r.en), seq: Number(r.seq) }); }
    return { cambios: salen, mas: salen.length < rows.length || rows.length === 40 };
  });
});
