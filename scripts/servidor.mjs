// Abre Mi Closet en esta PC, sin internet. Solo responde a este equipo.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "out");
const PORT = Number(process.env.PORT ?? 4180);
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".ico": "image/x-icon", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".json": "application/json" };

createServer(async (q, r) => {
  try {
    const p = decodeURIComponent(new URL(q.url, "http://x").pathname);
    const f = normalize(join(ROOT, p === "/" ? "index.html" : p));
    if (!f.startsWith(ROOT + sep)) throw 0;
    const b = await readFile(f);
    r.writeHead(200, { "Content-Type": T[extname(f)] ?? "application/octet-stream", "Cache-Control": "no-cache" }).end(b);
  } catch { r.writeHead(404).end("No encontrado"); }
}).on("error", (e) => { console.error(e.code === "EADDRINUSE" ? "Mi Closet ya está abierto." : e.message); process.exit(e.code === "EADDRINUSE" ? 0 : 1); })
  .listen(PORT, "127.0.0.1", () => console.log(`Mi Closet: http://localhost:${PORT}`));
