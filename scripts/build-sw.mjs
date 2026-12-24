// Genera out/sw.js con la lista de todos los archivos, para que la app abra sin internet.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
const h = createHash("sha256");
const files = walk("out").sort()
  .filter((f) => !/sw\.js$|\.txt$|404|_not-found/.test(f))
  .map((f) => { h.update(f).update(readFileSync(f)); return "/" + relative("out", f).replaceAll("\\", "/"); })
  .map((f) => (f === "/index.html" ? "/" : f));

writeFileSync("out/sw.js", `const CACHE = "mi-closet-${h.digest("hex").slice(0, 12)}";
const FILES = ${JSON.stringify(files)};
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting())));
// Si había una versión anterior, recarga las ventanas abiertas para que la nueva se vea de inmediato.
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  const old = (await caches.keys()).filter((x) => x.startsWith("mi-closet-") && x !== CACHE);
  await Promise.all(old.map((x) => caches.delete(x)));
  await self.clients.claim();
  if (old.length) for (const c of await self.clients.matchAll({ type: "window" })) c.navigate(c.url).catch(() => {});
})()));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  const key = e.request.mode === "navigate" ? "/" : u.pathname;
  e.respondWith(caches.open(CACHE).then((c) => c.match(key)).then((r) => r || fetch(e.request)));
});
`);
console.log(`sw.js: ${files.length} archivos disponibles sin internet`);
