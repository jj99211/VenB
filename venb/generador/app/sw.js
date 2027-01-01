// VenB móvil: la aplicación, las rutas guardadas y su mapa funcionan sin conexión.
// Arranque: siempre lo guardado primero (con mala cobertura no se queda esperando a la red). La aplicación se
// actualiza ENTERA y de una vez: cuando cambia sw.js (VERSION cambia con cada versión), el navegador instala la copia
// nueva completa, sin pasar por su memoria, y se usa a partir de la vez siguiente. Nunca se mezclan ficheros de dos versiones.
const VERSION = "venb-app-__VERSION__";
const APP = ["./", "index.html", "app.js", "tiempo.js", "planifica.js", "imprimir.js", "animado.js", "app.css", "leaflet.js", "leaflet.css", "manifest.json", "icono-180.png", "icono-192.png", "icono-512.png"];
// los ficheros del vídeo 3D (video3d*, 2,5 MB) no van en APP: se guardan la primera vez que se usa
const COMPARTIDO = "venb-compartido";
self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(APP.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("venb-app-") && k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// lo guardado de esta versión; si falta, la red (y se guarda)
function guardadoPrimero(e, req, clave) {
  return caches.open(VERSION).then(k => k.match(clave || req, { ignoreSearch: true }).then(g => g || fetch(req).then(r => {
    if (r.ok) { const c = r.clone(); e.waitUntil(k.put(clave || req, c)); }
    return r;
  })));
}
self.addEventListener("fetch", e => {
  const req = e.request;
  const url = new URL(req.url);
  const raiz = new URL("./", self.location.href).pathname;
  const propia = url.origin === self.location.origin && url.pathname.startsWith(raiz);
  // «Compartir» con VenB móvil (Android): el archivo de la ruta se deja aquí y la aplicación lo recoge
  if (req.method === "POST" && propia && url.pathname.endsWith("/compartir")) {
    e.respondWith((async () => {
      try {
        // un archivo de ruta (.venb.json) o, desde la 4.1, un track (.gpx): la aplicación mira cuál es
        const f = (await req.formData()).get("ruta");
        if (f) await (await caches.open(COMPARTIDO)).put("compartido.json", new Response(await f.text(),
          { headers: { "Content-Type": "text/plain", "X-Nombre": encodeURIComponent(f.name || "") } }));
      } catch (err) {}
      return Response.redirect(raiz + "?compartido=1", 303);
    })());
    return;
  }
  if (req.method !== "GET") return;
  if (url.hash === "#v3d") return;       // vídeo 3D (4.35): miles de imágenes del mapa, que no se guardan
  if (propia && url.pathname.endsWith("/video3d.html")) { e.respondWith(guardadoPrimero(e, req)); return; }
  if (req.mode === "navigate" && propia) { e.respondWith(guardadoPrimero(e, req, "index.html")); return; }
  if (propia && !url.pathname.endsWith("/rutas.json") && !url.pathname.endsWith(".php")) { e.respondWith(guardadoPrimero(e, req)); return; }
  // ortofoto (4.06): la red primero; se guardan las últimas MAX_ORTO para cortes breves y se borran las más antiguas
  if (url.hostname === "tms-pnoa-ma.idee.es") { e.respondWith(orto(e, req)); return; }
  // teselas del mapa: lo guardado primero (sin conexión), si no, la red
  if (/\.(png|jpe?g)$/.test(url.pathname)) e.respondWith(caches.match(req).then(r => r || fetch(req)));
});
const ORTO = "venb-orto", MAX_ORTO = 400;       // unas 400 teselas: ~10 MB
async function orto(e, req) {
  const c = await caches.open(ORTO);
  try {
    const r = await fetch(req);
    if (r.ok || r.type === "opaque") e.waitUntil(c.put(req, r.clone()).then(() => c.keys()).then(ks =>
      Promise.all(ks.slice(0, Math.max(0, ks.length - MAX_ORTO)).map(k => c.delete(k)))));
    return r;
  } catch (err) {
    return (await c.match(req)) || Response.error();
  }
}
