// Genera out/sw.js con la lista de todos los archivos, para que la app abra sin internet.
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

// Solo en la PC: la cara del avatar está en privado/, que no se sube a GitHub ni a la web.
if (existsSync("privado/mi-cara.png")) copyFileSync("privado/mi-cara.png", "out/mi-cara.png");

const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
// El detector (unos 8 MB) no se baja al instalar: se guarda la primera vez que se usa.
const det = createHash("sha256");
for (const f of walk("out/detector").sort()) det.update(readFileSync(f));
const h = createHash("sha256");
const files = walk("out").sort()
  .filter((f) => !/[\\/]detector[\\/]|sw\.js$|\.txt$|404|_not-found/.test(f))
  .map((f) => { h.update(f).update(readFileSync(f)); return "/" + relative("out", f).replaceAll("\\", "/"); })
  .map((f) => (f === "/index.html" ? "/" : f));

writeFileSync("out/sw.js", `const CACHE = "mi-closet-${h.digest("hex").slice(0, 12)}";
const DETECTOR = "detector-${det.digest("hex").slice(0, 12)}";
const FILES = ${JSON.stringify(files)};
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting())));
// Si había una versión anterior, recarga las ventanas abiertas para que la nueva se vea de inmediato.
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  const old = (await caches.keys()).filter((x) => x.startsWith("mi-closet-") && x !== CACHE);
  await Promise.all(old.map((x) => caches.delete(x)));
  await Promise.all((await caches.keys()).filter((x) => x.startsWith("detector-") && x !== DETECTOR).map((x) => caches.delete(x)));
  await self.clients.claim();
  if (old.length) for (const c of await self.clients.matchAll({ type: "window" })) c.navigate(c.url).catch(() => {});
})()));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  if (u.pathname.startsWith("/detector/")) return e.respondWith((async () => {
    const c = await caches.open(DETECTOR), ya = await c.match(u.pathname);
    if (ya) return ya;
    const r = await fetch(e.request);
    if (r.ok) await c.put(u.pathname, r.clone()).catch(() => {});
    return r;
  })());
  const key = e.request.mode === "navigate" ? "/" : u.pathname;
  e.respondWith(caches.open(CACHE).then((c) => c.match(key)).then((r) => r || fetch(e.request)));
});
`);
console.log(`sw.js: ${files.length} archivos disponibles sin internet`);
