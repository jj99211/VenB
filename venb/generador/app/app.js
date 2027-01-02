// VenB móvil: rutas de VenB guardadas en el móvil (datos y mapa a lo largo del track) y «Dónde estoy» a demanda.
// Todo se calcula en el móvil: la posición no se envía a ningún sitio.
// Las rutas llegan de cuatro formas: de esta misma web (?ruta=<carpeta>), de la página de la ruta en cualquier web, que
// abre la aplicación con ?recibir=1 y le pasa la ruta con postMessage (desde la 4.02), de un archivo .venb.json (botón
// «Añadir una ruta» o «Compartir» en Android) o, en páginas anteriores a la 4.02, de la web de un promotor
// (?url=<…/ruta.json>, que se lee con el movil.php de su carpeta; ver leerDeOtraWeb).
// VenB © José A. Jiménez (https://www.vivirenbici.es). Licencia CC BY-NC-SA 4.0.
"use strict";
const $ = id => document.getElementById(id);
const esc = t => String(t ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const RUTAS_URL = new URL("../", location.href).href;        // las rutas de esta web están junto a la carpeta de la app
const DIR_APP = new URL("./", location.href).href.replace(/^https?:\/\/vivirenbici\.es\//, "https://www.vivirenbici.es/");
const CACHE_DATOS = "venb-rutas-datos";
const cacheTeselas = id => "venb-teselas-" + id;
const META = "venb-en-ruta";             // nombre antiguo de la app: no cambiarlo, se perderían las rutas guardadas
const TOLERANCIA = 5;                 // min: llegar tarde a un cierre cuenta a partir de aquí (como en VenB)
const DIAS_LIMPIEZA = 30;             // rutas con salida pasada hace más: se propone borrarlas
const MAX_TESELAS = 1500;          // niveles de más detalle (15–17) solo mientras el total no pase de aquí (unos 25 MB)
const SEGUIR_MS = 10000;              // «Seguirme»: una posición cada 10 s como mucho
const ICONOS = { cafe: "☕", desayuno: "☕", comida: "🍽", cena: "🍽", dormir: "🛏", agua: "🚰", salida: "🚩", llegada: "🏁",
  cruce: "🔀", peligro: "⚠", interes: "⭐", poblacion: "🏘", panoramica: "🏞", puerto: "⛰", otra: "✳", meta: "🏁" };
const CAPAS = {
  ign_mtn: { url: "https://tms-mapa-raster.ign.es/1.0.0/mapa-raster/{z}/{x}/{y}.jpeg", tms: true, max: 17, atrib: "© <a href='https://www.ign.es' target='_blank' rel='noopener'>IGN España</a> (CC BY 4.0)" },
  topo: { url: "https://a.tile.opentopomap.org/{z}/{x}/{y}.png", tms: false, max: 17, atrib: "© <a href='https://www.openstreetmap.org/copyright' target='_blank' rel='noopener'>OpenStreetMap</a>, <a href='https://opentopomap.org' target='_blank' rel='noopener'>OpenTopoMap</a> (CC BY-SA)" },
};
// ortofoto (4.06): solo con cobertura, en directo y solo lo que se ve; no se guarda con la ruta (pesaría decenas de MB).
// sw.js guarda las últimas teselas vistas (MAX_ORTO) para cortes breves y borra las más antiguas. PNOA: solo España.
const ORTO = { url: "https://tms-pnoa-ma.idee.es/1.0.0/pnoa-ma/{z}/{x}/{y}.jpeg", tms: true, max: 19, atrib: "Ortofoto PNOA © <a href='https://www.ign.es' target='_blank' rel='noopener'>IGN España</a> (CC BY 4.0)" };
const FONDO = "venb-fondo";            // "orto" o "mapa": lo último que eligió el usuario
// iPadOS se presenta como un Mac: se reconoce por la pantalla táctil
const ANDROID = /Android/i.test(navigator.userAgent),
  IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

// ---------- utilidades
function meta() { try { return JSON.parse(localStorage.getItem(META)) || { rutas: {} }; } catch (e) { return { rutas: {} }; } }
function guardarMeta(m) { localStorage.setItem(META, JSON.stringify(m)); }
const mb = b => (b / 1048576).toFixed(b < 10485760 ? 1 : 0).replace(".", ",") + " MB";
const hhmm = d => d.toTimeString().slice(0, 5);
const fechaTxt = d => `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()} ${hhmm(d)}`;
function dur(min, signo) {
  const neg = min < 0; min = Math.round(Math.abs(min));
  return (neg ? "−" : signo ? "+" : "") + Math.floor(min / 60) + ":" + String(min % 60).padStart(2, "0");
}
const kmTxt = k => (+k || 0).toFixed(k < 100 ? 1 : 0).replace(".", ",");
const mTxt = m => Math.round(m).toLocaleString("es");
function hash(t) { let h = 5381; for (let i = 0; i < t.length; i++) h = (h * 33 + t.charCodeAt(i)) >>> 0; return h.toString(36); }
const slug = t => String(t || "ruta").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "ruta";
const urlDatos = id => RUTAS_URL + encodeURIComponent(id) + "/ruta.json";     // rutas de esta web
const claveDatos = (id, r) => (r && r.datos) || urlDatos(id);                   // dónde están guardados sus datos
function aLocal(d) { const z = n => String(n).padStart(2, "0"); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`; }
function avisar(el, html, clase) { el.className = "aviso" + (clase ? " " + clase : ""); el.innerHTML = html; el.hidden = !html; }

// ---------- ¿puede funcionar aquí? (https, service worker y caché del navegador)
const SEGURA = window.isSecureContext && "caches" in window;
if (location.hostname === "vivirenbici.es" && !Object.keys(meta().rutas).length) location.replace(DIR_APP + location.search);
if (SEGURA && "serviceWorker" in navigator) {
  // versión nueva (desde la 4.06): el service worker nuevo se instala solo y toma el control; esta página sigue siendo la
  // anterior hasta recargarla: se avisa y un toque la recarga (no hace falta cerrar la aplicación ni borrar nada)
  let habia = !!navigator.serviceWorker.controller;      // la primera instalación no es una versión nueva
  navigator.serviceWorker.register("sw.js").catch(() => {});
  navigator.serviceWorker.addEventListener("controllerchange", () => { estadoApp(); if (habia) $("nueva-version").hidden = false; habia = true; });
  document.addEventListener("visibilitychange", () => {      // al volver a la aplicación, ¿hay versión nueva?
    if (document.visibilityState === "visible" && navigator.onLine)
      navigator.serviceWorker.getRegistration().then(r => r && r.update()).catch(() => {});
  });
}
if (!$("nueva-version")) {      // index.html de otra versión (no debería pasar: sw.js cambia la aplicación entera)
  const b = document.createElement("button"); b.type = "button"; b.id = "nueva-version"; b.hidden = true;
  b.innerHTML = "Hay una versión nueva de VenB móvil: <b>toca para usarla</b>"; document.body.appendChild(b);
}
$("nueva-version").onclick = () => location.reload();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
$("dir-app").textContent = DIR_APP;
$("version-app").textContent = (typeof VERSION_APP === "string" ? VERSION_APP.split("-")[0] : "");
$("version-cab").textContent = $("version-app").textContent;
$("version-pie").textContent = $("version-app").textContent ? "versión " + $("version-app").textContent : "";
if (!ANDROID) $("anadir-android").hidden = true;

async function estadoApp() {
  const el = $("estado-app");
  if (!SEGURA) {
    avisar(el, `<b>Esta dirección no sirve para usar la aplicación en ruta</b>: no es segura (https), así que no puede guardar las rutas ni saber dónde estás. Ábrela desde <span class="dir">${esc(DIR_APP)}</span>.`, "mal");
    return;
  }
  const rutas = Object.keys(meta().rutas).length;
  let lista = false;
  try { lista = !!navigator.serviceWorker && !!navigator.serviceWorker.controller && !!(await caches.match("index.html", { ignoreSearch: true })); } catch (e) {}
  if (lista && rutas) avisar(el, "✓ Lista para usarse <b>sin cobertura</b> con las rutas guardadas.", "bien");
  else if (!lista) avisar(el, "Preparando la aplicación para usarla sin cobertura… Si este aviso no desaparece, cierra la aplicación y vuelve a abrirla con conexión.", "");
  else el.hidden = true;
}

// ---------- instalar
let aviso_instalar = null;
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); aviso_instalar = e; $("instalar").hidden = false; });
$("instalar").onclick = async () => {
  if (!aviso_instalar) { (IOS ? comoIOS : comoOtros)(); return; }
  const a = aviso_instalar; aviso_instalar = null; a.prompt();
  const r = await a.userChoice; if (r && r.outcome === "accepted") $("instalar").hidden = true;
};
window.addEventListener("appinstalled", () => { $("instalar").hidden = true; });
// Android y otros (4.15): el botón se ve siempre que no esté instalada; si el navegador no
// ofrece instalarla (Vivaldi, Firefox, Samsung, dentro de WhatsApp o Gmail…), explica los pasos. Como instalar.js de HeyOdin y DragonFly.
function comoOtros() {
  const ua = navigator.userAgent, dir = `<span class="dir">${esc(DIR_APP)}</span>`;
  let h;
  if (/FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Line\/|GSA\/|Twitter|LinkedInApp|; wv\)/.test(ua))
    h = `<p>Estás viendo la página dentro de otra aplicación, y desde ahí no se puede instalar. Pulsa el menú <span class="tecla">⋮</span> y elige <b>Abrir en Chrome</b> (o «Abrir en el navegador»); después pulsa allí <b>Instalar</b>.</p><p class="suave">O abre esta dirección en Chrome: ${dir}</p>`;
  else if (/SamsungBrowser/.test(ua))
    h = `<ol class="pasos"><li>Pulsa el menú <span class="tecla">≡</span> (abajo a la derecha).</li><li>Elige <b>Añadir página a</b> → <b>Pantalla de inicio</b> (o <b>Instalar</b>, si aparece).</li><li>Confirma con <b>Añadir</b>.</li></ol>`;
  else if (/Android/.test(ua))
    h = `<ol class="pasos"><li>Pulsa el menú <span class="tecla">⋮</span> del navegador.</li><li>Elige <b>Instalar aplicación</b> o <b>Añadir a pantalla de inicio</b> (y después <b>Instalar</b>, si te lo pregunta).</li><li>Confirma. En la pantalla de inicio aparecerá el icono de VenB móvil <img src="icono-180.png" alt="" class="icono-muestra">.</li></ol>`
      + `<p class="suave">En Chrome suele bastar con pulsar <b>Instalar</b>. En otros navegadores (Vivaldi, Firefox, Opera, Brave…) la opción tiene nombres parecidos; si no la encuentras, abre esta dirección en <b>Chrome</b>: ${dir}</p>`;
  else
    h = `<p>En el ordenador, con <b>Chrome</b> o <b>Edge</b>: pulsa el icono de instalar de la barra de direcciones, o el menú <span class="tecla">⋮</span> → <b>Instalar VenB móvil</b>. Firefox y Safari de escritorio no instalan este tipo de aplicaciones.</p><p class="suave">VenB móvil está pensada para el móvil: abre en él esta dirección: ${dir}</p>`;
  $("and-pasos").innerHTML = h; $("and-dlg").showModal();
}
if (!IOS && !matchMedia("(display-mode: standalone)").matches && !navigator.standalone) $("instalar").hidden = false;
// iPhone y iPad (4.15): sin «Instalar» del navegador; el botón explica cómo añadirla a la pantalla de inicio según el navegador
function pasosIOS() {
  const ua = navigator.userAgent, ipad = !/iPhone|iPod/.test(ua);
  const ver = +((ua.match(/OS (\d+)_/) || ua.match(/Version\/(\d+)/) || [])[1] || 0);
  const quien = ipad ? "el iPad" : "el iPhone";
  if (/FBAN|FBAV|Instagram|WhatsApp|Line\/|GSA\//.test(ua))
    return `<p>Estás viendo la página dentro de otra aplicación, y desde ahí no se puede instalar. Pulsa <b>···</b> o <b>Compartir</b> y elige <b>Abrir en Safari</b>; después sigue estos pasos allí.</p>`;
  if (/CriOS|FxiOS|EdgiOS/.test(ua))
    return `<ol class="pasos"><li>Pulsa el botón <b>Compartir</b> <span class="tecla">⬆︎</span> (junto a la dirección, arriba a la derecha${/FxiOS/.test(ua) ? "; en Firefox, en el menú ☰" : ""}).</li>`
      + `<li>Desliza hacia abajo y elige <b>Añadir a pantalla de inicio</b> (si no está, pulsa <b>Más</b> o <b>Editar acciones</b>).</li>`
      + `<li>Pulsa <b>Añadir</b>. En la pantalla de inicio de ${quien} aparecerá el icono de VenB móvil.</li></ol>`
      + `<p class="suave">Si no aparece la opción, abre esta misma dirección en <b>Safari</b>: <span class="dir">${esc(DIR_APP)}</span></p>`;
  const nuevo = ver >= 26 || ver === 0;
  return `<ol class="pasos">`
    + (nuevo ? `<li>En Safari, pulsa <b>···</b> (abajo a la derecha, junto a la dirección) y después <b>Compartir</b> <span class="tecla">⬆︎</span>.</li>`
             : `<li>En Safari, pulsa el botón <b>Compartir</b> <span class="tecla">⬆︎</span> (el cuadrado con una flecha, abajo en el centro${ipad ? "; en el iPad, arriba a la derecha" : ""}).</li>`)
    + `<li>Desliza hacia abajo y elige <b>Añadir a pantalla de inicio</b>${nuevo ? " (si no lo ves, pulsa <b>Ver más</b>)" : ""}.</li>`
    + (nuevo ? `<li>Deja activado <b>Abrir como app web</b>: así se abre sola, a pantalla completa y sin la barra del navegador.</li>` : "")
    + `<li>Pulsa <b>Añadir</b>. En la pantalla de inicio de ${quien} aparecerá el icono de VenB móvil <img src="icono-180.png" alt="" class="icono-muestra">.</li></ol>`;
}
function comoIOS() { $("ios-pasos").innerHTML = pasosIOS(); $("ios-dlg").showModal(); }
if (IOS && !navigator.standalone && !matchMedia("(display-mode: standalone)").matches) {
  $("ios").hidden = false; $("ios-como").onclick = comoIOS;
  $("instalar").hidden = false; $("instalar").onclick = comoIOS;
}
$("ver-acerca").onclick = e => { e.preventDefault(); $("acerca").showModal(); };

// ---------- lista de rutas
// de dónde es una ruta sin promotor: su web (si no es esta) o «archivo»
function origen(id, r) {
  if (r.web) return " · " + esc(r.web);
  if (id.startsWith("f-")) return " · archivo";
  if (id.startsWith("m-")) return " · creada en el móvil";
  try { const h = new URL(r.datos || "", location.href).hostname; return h && h !== location.hostname ? " · " + esc(h.replace(/^www\./, "")) : ""; } catch (e) { return ""; }
}

// ---------- miniatura animada de cada ruta (4.34), en todas las listas: la dibuja el móvil (animado.js) con los datos de la
// ruta y unas pocas imágenes del mapa; sustituye a los vídeos que se guardaban con ella (4.32). Se prepara al verse por
// primera vez y solo se mueve la que está a la vista. El fondo de las guardadas queda en el móvil: sirve sin cobertura.
const claveMini = id => new URL("mini/" + encodeURIComponent(id) + ".jpg", DIR_APP).href;
const minis = new Map();             // ya preparadas en esta sesión: la lista se repinta a menudo
const vigiaMini = "IntersectionObserver" in window ? new IntersectionObserver(es => es.forEach(e => verMini(e.target, e.isIntersecting))) : null;
// clave: distinta si la ruta cambia; leer: sus datos; id: solo en las guardadas
function ponerMini(cv, clave, leer, id) {
  cv.venb = { clave, leer, id, visible: false };
  if (vigiaMini) vigiaMini.observe(cv); else verMini(cv, true);
}
async function verMini(cv, visible) {
  const v = cv.venb; v.visible = visible;
  if (!visible || v.cargando) return;
  if (!minis.has(v.clave)) {
    v.cargando = true;
    const p = await prepararMini(v).catch(() => null);
    v.cargando = false;
    if (!p) { cv.remove(); return; }         // sin datos, no sale nada en su lugar
    minis.set(v.clave, p);
  }
  if (v.visible && cv.isConnected) VenBAnimado.mover(cv, minis.get(v.clave), () => v.visible);
}
async function prepararMini(v) {
  const d = await v.leer();
  if (!rutaValida(d)) return null;
  if (!v.id) return (await VenBAnimado.preparar(d, fondoRuta(d))).mini;
  let c = null, g = null;
  try { c = await caches.open(CACHE_DATOS); const r = await c.match(claveMini(v.id)); if (r) g = await r.blob(); } catch (e) {}
  const fondo = fondoRuta(d);
  try { if (!g) fondo.cache = await caches.open(cacheTeselas(v.id)); } catch (e) {}
  const { mini, faltan } = await VenBAnimado.preparar(d, fondo, g);
  if (!g && !faltan && c && meta().rutas[v.id]) try {
    const b = await new Promise(ok => mini.base.toBlob(ok, "image/jpeg", .85));
    if (b) await c.put(claveMini(v.id), new Response(b, { headers: { "Content-Type": "image/jpeg" } }));
  } catch (e) {}
  return mini;
}
const datosGuardados = async id => (await (await caches.open(CACHE_DATOS)).match(claveDatos(id, meta().rutas[id]))).json();
const datosDeWeb = async (...urls) => { for (const u of urls) { const r = await fetch(u); if (r.ok) return r.json(); } return null; };
const MINI = `<canvas class="mini" width="1" height="1" aria-hidden="true"></canvas>`;
// los vídeos que guardaban la 4.32 y la 4.33 se borran del móvil
(() => {
  const m = meta(); let hay = false;
  for (const r of Object.values(m.rutas)) if (r.video) { r.bytes = Math.max(0, (r.bytes || 0) - r.video); delete r.video; hay = true; }
  if (hay) guardarMeta(m);
  if (localStorage.getItem("venb-sin-videos") || !window.caches) return;
  caches.open(CACHE_DATOS).then(async c => {
    for (const q of await c.keys()) if (q.url.startsWith(new URL("video/", DIR_APP).href)) await c.delete(q);
    localStorage.setItem("venb-sin-videos", "1");
  }).catch(() => {});
})();

// el logotipo del promotor, con enlace a su web (4.34); sin web conocida, solo el logotipo. donde: la web de la que vino la ruta
function webPromotor(web, donde) {
  let w = String(web || donde || "").trim();
  if (w && !/^[a-z][a-z0-9+.-]*:/i.test(w)) w = "https://" + w;
  try { const u = new URL(w); return /^https?:$/.test(u.protocol) && u.hostname.includes(".") ? u.href : ""; } catch (e) { return ""; }
}
function logoPromotor(logo, nombre, web) {
  if (!logo) return "";
  const img = `<img class="promotor" src="${esc(logo)}" alt="${esc(nombre || "")}">`;
  return web ? `<a class="promotor-web" href="${esc(web)}" target="_blank" rel="noopener" title="Abrir ${esc(new URL(web).hostname.replace(/^www\./, ""))}">${img}</a>` : img;
}

async function pintarLista() {
  const m = meta(), ids = Object.keys(m.rutas).sort((a, b) => (m.rutas[b].guardada || 0) - (m.rutas[a].guardada || 0));
  const ul = $("mis-rutas");
  ul.innerHTML = "";
  const viejas = [];
  for (const id of ids) {
    const r = m.rutas[id];
    const li = document.createElement("li");
    const botones = `<button type="button" class="boton principal abrir">Abrir</button><button type="button" class="boton discreto borrar">Borrar</button>`;
    li.className = "propuesta";          // la misma fila que eventos y propuestas
    li.innerHTML = (r.promotor ? logoPromotor(r.promotor.logo, r.promotor.nombre, webPromotor(r.promotor.web, r.web)) : "")
      + `<div class="info"><b>${esc(r.nombre)}</b><span class="suave">${kmTxt(r.km)} km · +${mTxt(r.desnivel || 0)} m · ${mb(r.bytes || 0)}`
      + (r.promotor && r.promotor.nombre ? ` · ${esc(r.promotor.nombre)}` : origen(id, r)) + `</span><span class="en-movil">✓ En el móvil</span>`
      + (r.faltan ? `<span class="falta">Faltan ${r.faltan} imágenes del mapa. <button type="button" class="enlace completar">Completar ahora</button></span>` : "")
      + `<span class="acciones-fila">${botones}</span></div>${MINI}`;
    const abrir = li.querySelector(".abrir"), borrar = li.querySelector(".borrar");
    abrir.onclick = () => abrirRuta(id);
    const comp = li.querySelector(".completar");
    if (comp) comp.onclick = () => completar(id);
    borrar.onclick = async () => { if (confirm(`¿Borrar «${r.nombre}» del móvil (datos y mapa, ${mb(r.bytes || 0)})?`)) { await borrarRuta(id); pintarLista(); } };
    ul.appendChild(li);
    ponerMini(li.querySelector(".mini"), id + "|" + r.guardada, () => datosGuardados(id), id);
    if (r.salida && Date.now() - new Date(r.salida) > DIAS_LIMPIEZA * 864e5) viejas.push(id);
  }
  ponerCuenta("mis", ids.length);
  $("sin-rutas").hidden = ids.length > 0;
  $("borrar-todo").hidden = ids.length === 0;
  $("ver-todas-caja").hidden = ids.length === 0;
  if (navigator.storage && navigator.storage.estimate) {
    try {
      const e = await navigator.storage.estimate();
      $("espacio").textContent = ids.length ? `Ocupa ${mb(e.usage || 0)} en el móvil` + (e.quota ? ` (hay sitio para ${mb(e.quota)})` : "") + "." : "";
    } catch (e) {}
  }
  const av = $("aviso");
  if (viejas.length) {
    avisar(av, `${viejas.length === 1 ? "Una ruta" : viejas.length + " rutas"} con la salida hace más de ${DIAS_LIMPIEZA} días: `
      + viejas.map(id => `<b>${esc(m.rutas[id].nombre)}</b>`).join(", ") + `. <button type="button" class="boton discreto" id="limpiar">Borrarlas</button>`);
    $("limpiar").onclick = async () => { for (const id of viejas) await borrarRuta(id); av.hidden = true; pintarLista(); };
  } else av.hidden = true;
  estadoApp();
  pintarPropuestas(m);
  pintarPublicadas(m);
}

// 4.21: número de rutas en la cabecera de cada panel; el de propuestas suma las genéricas y las recomendadas
function ponerCuenta(g, n) { $("cuenta-" + g).textContent = n ? `(${n})` : ""; }
function panelPropuestas() {
  const n = $("propuestas").children.length + $("publicadas").children.length;
  $("panel-propuestas").hidden = !n; ponerCuenta("propuestas", n);
}

async function pintarPublicadas(m) {
  let lista = [];
  try { lista = await (await fetch(RUTAS_URL + "rutas.json", { cache: "no-cache" })).json(); } catch (e) { return; }
  const nuevas = (Array.isArray(lista) ? lista : []).filter(r => r && r.carpeta && !m.rutas[r.carpeta]);
  $("titulo-publicadas").hidden = !nuevas.length;
  const ul = $("publicadas");
  ul.innerHTML = "";
  for (const r of nuevas) {
    const li = document.createElement("li");
    li.className = "propuesta";
    li.innerHTML = `<div class="info"><b>${esc(r.nombre)}</b><span class="suave">${kmTxt(+r.km || 0)} km · +${mTxt(+r.desnivel || 0)} m</span>`
      + `<span class="acciones-fila"><button type="button" class="boton principal">Guardar</button></span></div>${MINI}`;
    li.querySelector("button").onclick = () => proponerGuardar({ id: r.carpeta, url: urlDatos(r.carpeta) });
    ul.appendChild(li);
    ponerMini(li.querySelector(".mini"), "p|" + r.carpeta + "|" + r.fecha, () => datosDeWeb(urlDatos(r.carpeta)));
  }
  panelPropuestas();
}

$("borrar-todo").onclick = async () => {
  if (!confirm("¿Borrar todas las rutas guardadas en el móvil, con sus mapas?")) return;
  for (const id of Object.keys(meta().rutas)) await borrarRuta(id);
  try { await caches.delete("venb-orto"); } catch (e) {}          // las últimas teselas de ortofoto vistas
  pintarLista();
};

async function borrarRuta(id) {
  const m = meta(), r = m.rutas[id];
  try {
    await caches.delete(cacheTeselas(id));
    await (await caches.open(CACHE_DATOS)).delete(claveDatos(id, r));
    await (await caches.open(CACHE_DATOS)).delete(claveMini(id));
  } catch (e) {}
  delete m.rutas[id]; guardarMeta(m);
  try { guardarTiempo(id, null); } catch (e) {}
}

// ---------- añadir una ruta desde un archivo
$("anadir").onclick = () => $("anadir-dlg").showModal();
$("fichero").onchange = async e => {
  const f = e.target.files && e.target.files[0];
  e.target.value = "";
  if (!f) return;
  $("anadir-dlg").close();
  let texto = "";
  try { texto = await f.text(); } catch (err) {}
  desdeTexto(texto, f.name);
};
function rutaValida(D) {
  return D && typeof D === "object" && Array.isArray(D.trazo) && D.trazo.length > 1 && Array.isArray(D.puntos) && D.puntos.length > 1
    && Array.isArray(D.track) && D.track.length > 1 && +D.total_km > 0 && D.velocidades;
}
function desdeTexto(texto, nombre) {
  if (/^\s*</.test(texto)) { usarGPX(texto, nombre || "track.gpx"); return; }      // un track (4.1)
  let D = null;
  try { D = JSON.parse(texto); } catch (e) {}
  if (!rutaValida(D)) {
    alert(`«${nombre || "El archivo"}» no es un archivo de ruta de VenB ni un track GPX. Busca el que termina en «.venb.json» (VenB lo crea con «Llevar al móvil») o, para un track, usa «Cargar tu propio track».`);
    return;
  }
  const id = "f-" + slug(D.nombre) + "-" + hash(D.nombre + "|" + D.total_km + "|" + JSON.stringify(D.trazo[0]) + JSON.stringify(D.trazo[D.trazo.length - 1]));
  proponerGuardar({ id, D, clave: new URL("archivo/" + id + ".json", location.href).href });
}

// ---------- guardar una ruta: sus datos y el mapa a lo largo del track
function lon2x(lon, z) { return Math.floor((lon + 180) / 360 * 2 ** z); }
function lat2y(lat, z) { const r = lat * Math.PI / 180; return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** z); }
// imágenes del mapa a lo largo del track: siempre los niveles generales y, mientras quepan, los de más detalle (rutas cortas: hasta el 17)
function teselas(D) {
  const capa = CAPAS[D.base] ? D.base : "topo", c = CAPAS[capa];
  const base = D.total_km > 400 ? [10, 11, 12, 13] : [11, 12, 13, 14], extra = [15, 16, 17].filter(z => z > base[base.length - 1]);
  let urls = [], zmax = base[0];
  for (const z of base.concat(extra)) {
    const set = new Set();
    for (const t of D.trazo) {
      const x = lon2x(t[1], z), y = lat2y(t[0], z);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) set.add((x + dx) + "/" + (y + dy));
    }
    const lista = [...set].map(k => { const [x, y] = k.split("/").map(Number);
      return c.url.replace("{z}", z).replace("{x}", x).replace("{y}", c.tms ? (2 ** z - 1 - y) : y); });
    if (z > base[base.length - 1] && urls.length + lista.length > MAX_TESELAS) break;
    urls = urls.concat(lista); zmax = z;
  }
  return { urls, zmax };
}

// ruta.json de otra web: el navegador solo deja leerlo si esa web lo permite. Lo da el movil.php que acompaña a la ruta
// (4.34); si no está o no va, ruta.json directamente (rutas publicadas antes, con .htaccess u otra solución de esa web)
async function leerDeOtraWeb(url) {
  if (/\/ruta\.json$/i.test(new URL(url).pathname)) try {
    const r = await fetch(new URL("movil.php", url).href, { cache: "no-cache" });
    if (r.ok && rutaValida(await r.clone().json())) return r;
  } catch (e) {}
  return fetch(url, { cache: "no-cache" });
}
// fuente: {id, url} (de una web) o {id, D, clave} (de un archivo)
async function proponerGuardar(fuente) {
  const dlg = $("guardar");
  if (!SEGURA) { estadoApp(); alert("Esta dirección no es segura (https): no se pueden guardar rutas. Abre la aplicación desde " + DIR_APP); return; }
  $("guardar-titulo").textContent = "Guardar la ruta en el móvil";
  $("guardar-texto").textContent = "Buscando la ruta…";
  $("guardar-estado").textContent = ""; $("guardar-barra").hidden = true;
  $("guardar-si").disabled = true; $("guardar-si").hidden = false;
  $("guardar-no").textContent = "Ahora no";
  $("guardar-no").onclick = () => dlg.close();
  dlg.showModal();
  let D = fuente.D;
  if (!D) {
    try {
      let r = new URL(fuente.url).origin !== location.origin ? await leerDeOtraWeb(fuente.url) : await fetch(fuente.url, { cache: "no-cache" });
      // una ruta de la carpeta de propuestas abierta con «Llevar en el móvil» de su página (?ruta=carpeta)
      if (r.status === 404 && fuente.otra) { r = await fetch(fuente.otra, { cache: "no-cache" }); if (r.ok) fuente.url = fuente.otra; }
      if (!r.ok) throw { http: r.status };
      D = await r.json();
      if (!rutaValida(D)) throw { formato: true };
      if (fuente.alLeer) Object.assign(fuente, fuente.alLeer(D));
    } catch (e) {
      const ajena = new URL(fuente.url).origin !== location.origin, dominio = new URL(fuente.url).hostname.replace(/^www\./, "");
      let t;
      if (!navigator.onLine) t = "No hay conexión. Guarda la ruta cuando tengas cobertura (mejor con wifi).";
      else if (e && e.http === 404) t = "La ruta ya no está publicada en esa dirección.";
      else if (e && (e.http || e.formato)) t = "La web ha respondido, pero no con una ruta de VenB. Inténtalo más tarde.";
      else if (ajena) t = `La web <b>${esc(dominio)}</b> no deja que esta aplicación lea la ruta. Vuelve a la página de la ruta, pulsa «Llevar en el móvil» y después <b>«Descargar el archivo de la ruta»</b>; luego, aquí, <b>«＋ Añadir una ruta»</b> y elige ese archivo.`;
      else t = "No se ha podido descargar la ruta. Comprueba la conexión e inténtalo de nuevo.";
      $("guardar-texto").innerHTML = t;
      $("guardar-si").hidden = true; $("guardar-no").textContent = "Cerrar";
      return;
    }
  }
  const ya = meta().rutas[fuente.id];
  const n = teselas(D).urls.length;
  $("guardar-titulo").textContent = D.nombre;
  $("guardar-texto").innerHTML = (ya ? "<b>Ya tienes esta ruta en el móvil:</b> se actualizará, aprovechando el mapa ya guardado. " : "")
    + `Se guardan los datos de la ruta y el mapa a lo largo del track (unas ${n} imágenes, alrededor de ${mb(n * 20000)}) para usarla sin cobertura. Mejor con wifi.`;
  $("guardar-si").disabled = false;
  $("guardar-si").onclick = async () => {
    $("guardar-si").disabled = true; $("guardar-si").hidden = true; $("guardar-no").disabled = true;
    const primera = !Object.keys(meta().rutas).length;
    try {
      // la misma ruta otra vez: se conservan las imágenes del mapa ya guardadas y solo se piden las que faltan
      const fallos = await guardar(fuente, D);
      dlg.close();
      await pintarLista();
      despuesDeGuardar(fuente.id, primera, fallos);
    } catch (e) { $("guardar-estado").textContent = "No se ha podido guardar: " + (e.message || e); $("guardar-si").disabled = false; $("guardar-si").hidden = false; }
    $("guardar-no").disabled = false;
  };
}

// descargar las imágenes del mapa que faltaron al guardar (mala cobertura), con los datos ya guardados
async function completar(id) {
  const r = meta().rutas[id];
  let D = null;
  try { D = await (await (await caches.open(CACHE_DATOS)).match(claveDatos(id, r))).json(); } catch (e) {}
  if (!D) { alert("Los datos de esta ruta ya no están en el móvil: bórrala y guárdala de nuevo."); return; }
  if (!navigator.onLine) { alert("No hay conexión. Inténtalo con cobertura (mejor con wifi)."); return; }
  const dlg = $("guardar");
  $("guardar-titulo").textContent = D.nombre;
  $("guardar-texto").textContent = "Descargando las imágenes del mapa que faltan…";
  $("guardar-estado").textContent = ""; $("guardar-si").hidden = true;
  $("guardar-no").textContent = "Cerrar"; $("guardar-no").disabled = true; $("guardar-no").onclick = () => dlg.close();
  dlg.showModal();
  let fallos = 0;
  try { fallos = await guardar({ id, clave: r.datos }, D); } catch (e) { fallos = -1; }
  $("guardar-barra").hidden = true; $("guardar-no").disabled = false;
  $("guardar-texto").textContent = fallos < 0 ? "No se ha podido completar." : fallos ? `Siguen faltando ${fallos} imágenes: inténtalo más tarde con mejor conexión.` : "✓ Mapa completo.";
  $("guardar-estado").textContent = "";
  pintarLista();
}

async function guardar(fuente, D) {
  const id = fuente.id, clave = fuente.clave || fuente.url;
  await (await caches.open(CACHE_DATOS)).put(clave, new Response(JSON.stringify(D), { headers: { "Content-Type": "application/json" } }));
  // la infografía y la ficha de club (4.19) de VenB de escritorio (PDF junto a ruta.json), para verlas también sin conexión (4.10)
  for (const pdf of [D.infografia, D.ficha_club]) {
    if (!pdf || !/^https?:/.test(clave)) continue;
    try { const u = new URL(pdf, clave).href, r = await fetch(u, { cache: "no-cache" }); if (r.ok) await (await caches.open(CACHE_DATOS)).put(u, r); } catch (e) {}
  }
  await (await caches.open(CACHE_DATOS)).delete(claveMini(id));       // se dibuja de nuevo con los datos nuevos
  const { urls, zmax } = teselas(D), cache = await caches.open(cacheTeselas(id));
  const barra = $("guardar-barra"); barra.hidden = false; barra.value = 0;
  let hechas = 0, bytes = JSON.stringify(D).length, i = 0;
  const pendientes = [];
  // una imagen: la guardada si ya está; si no, de la red con un tiempo máximo (con mala cobertura, una petición
  // puede quedarse colgada y parar todo el guardado)
  const una = async u => {
    const ya = await cache.match(u);
    if (ya) { bytes += (await ya.blob()).size; return true; }
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 10000);
    try {
      const r = await fetch(u, { mode: "cors", signal: ctl.signal });
      if (!r.ok) return false;
      const b = await r.clone().blob(); bytes += b.size; await cache.put(u, r); return true;
    } catch (e) { return false; } finally { clearTimeout(t); }
  };
  const trabajador = async lista => {
    while (i < lista.length) {
      const u = lista[i++];
      if (!(await una(u)) && lista === urls) pendientes.push(u);
      hechas++; barra.value = Math.min(100, hechas / urls.length * 100);
      $("guardar-estado").textContent = `Mapa: ${Math.min(hechas, urls.length)} de ${urls.length}`;
    }
  };
  await Promise.all(Array.from({ length: 6 }, () => trabajador(urls)));
  let fallos = pendientes.length;
  if (fallos && navigator.onLine) {      // segundo intento de las que fallaron, más despacio
    $("guardar-estado").textContent = `Reintentando ${fallos} imágenes…`;
    const otra = pendientes.slice(); i = 0; hechas = urls.length - fallos;
    const mal = [];
    await Promise.all(Array.from({ length: 4 }, async () => { while (i < otra.length) { const u = otra[i++]; if (!(await una(u))) mal.push(u); $("guardar-estado").textContent = `Reintentando las que fallaron: ${i} de ${otra.length}`; } }));
    fallos = mal.length;
  }
  const m = meta();
  // con hora de salida si la ruta la marca (4.12: también una ficha de club exportada con «Salida» marcada; las fichas
  // anteriores, sin «horario», no la llevan)
  const conSalida = !!D.salida && (D.horario ? D.horario.salida !== false : !D.ficha);
  m.rutas[id] = { nombre: D.nombre, km: D.total_km, desnivel: D.total_asc, promotor: D.promotor || null, guardada: Date.now(),
                  bytes, teselas: urls.length - fallos, faltan: fallos, zmax, salida: fuente.salida || (conSalida ? D.salida : null), media: fuente.media || undefined, datos: clave,
                  web: fuente.web || (m.rutas[id] && m.rutas[id].web) || null };
  guardarMeta(m);
  return fallos;
}

// tras guardar: permiso de ubicación (la primera vez, antes de salir) y consejos
async function despuesDeGuardar(id, primera, fallos) {
  let h = "";
  if (fallos) h += `<p class="aviso mal">Faltan ${fallos} imágenes del mapa (sin conexión o servidor lento): sin cobertura, esas zonas se verán en gris. La ruta, el perfil y «Dónde estoy» funcionan igual. Con mejor conexión, pulsa «Completar ahora» en Mis rutas: solo se descargan las que faltan.</p>`;
  const permiso = await estadoPermiso();
  if (permiso === "denied") h += avisoDenegado();
  else if (permiso !== "granted") h += `<p><b>Un paso más:</b> para saber dónde estás, la aplicación necesita usar la ubicación del móvil. Pulsa el botón y, cuando te pregunte, elige <b>Permitir</b>.</p>`
    + `<p><button type="button" class="boton principal" id="pedir-permiso">📍 Permitir la ubicación</button></p><p class="suave" id="permiso-estado"></p>`;
  h += `<p class="suave">Consejo: en ruta, si la cobertura es mala y la aplicación tarda, pon el <b>modo avión</b>: la ubicación sigue funcionando.</p>`;
  if (primera && !matchMedia("(display-mode: standalone)").matches && !navigator.standalone)
    h += `<p class="suave">Instálala para abrirla desde su icono: ${IOS ? "en Safari, <b>Compartir</b> → <b>Añadir a pantalla de inicio</b>" : "botón <b>Instalar</b> arriba o, en el menú del navegador (⋮), <b>Instalar aplicación</b>"}.</p>`;
  $("lista-texto").innerHTML = h;
  const b = $("pedir-permiso");
  if (b) b.onclick = () => {
    $("permiso-estado").textContent = "Esperando…";
    navigator.geolocation.getCurrentPosition(() => { $("permiso-estado").textContent = "✓ Ubicación permitida."; b.hidden = true; },
      e => { $("permiso-estado").innerHTML = e.code === 1 ? avisoDenegado() : "Permiso dado, pero ahora no hay señal de GPS: en la calle funcionará."; b.hidden = e.code !== 1 ? true : b.hidden; },
      { enableHighAccuracy: false, timeout: 20000, maximumAge: 600000 });
  };
  $("lista-ok").onclick = () => { $("lista-dlg").close(); abrirRuta(id); };
  $("lista-dlg").showModal();
}
async function estadoPermiso() {
  try { return (await navigator.permissions.query({ name: "geolocation" })).state; } catch (e) { return "prompt"; }
}
function avisoDenegado() {
  return `<div class="aviso mal"><b>La ubicación está bloqueada para esta aplicación.</b> Para activarla: abre <span class="dir">${esc(DIR_APP)}</span> en `
    + (IOS ? "Safari; si no pregunta, en <b>Ajustes → Privacidad → Localización → Sitios web de Safari</b> elige «Al usar la app»."
           : "Chrome, pulsa el candado (o ⓘ) junto a la dirección → <b>Permisos</b> → <b>Ubicación</b> → <b>Permitir</b>.")
    + " Después cierra la aplicación y vuelve a abrirla.</div>";
}

// ---------- cálculo de tiempos (el mismo que la página interactiva de VenB)
// oficial: hora desde la que cuentan los cierres, si no es la salida; ritmo: velocidad elegida / velocidad del plan (4.27)
function calcular(D, salida, oficial, ritmo) {
  const V = D.velocidades, total = D.total_km, n = D.puntos.length;
  const velBase = p => { const t = V.tramos; for (let i = 0; i < t.length; i++) if (p < t[i][0] || (i === t.length - 1 && p <= t[i][0])) return t[i][1]; return V.resto; };
  const fatiga = f => 1 - Math.min(Math.floor(f / (V.fatiga_cada || 1) + 1e-6) * V.fatiga_pct, V.fatiga_max_pct) / 100;
  let ant = null;
  return D.puntos.map((p, i) => {
    const r = Object.assign({}, p);
    if (!ant) { r.llegada = r.salida = salida; r.parada = 0; }
    else {
      const v = velBase(p.pendiente) * fatiga(p.km / total) * (V.factor || 1) * (ritmo || 1);
      r.llegada = new Date(ant.salida.getTime() + p.km_tramo / v * 3600e3);
      const par = p.parada === null ? ((p.control && i < n - 1) ? D.parada_defecto : 0) : p.parada;
      r.parada = par; r.salida = new Date(r.llegada.getTime() + par * 60e3);
    }
    r.cierre = p.cierre_hoja ? new Date(p.cierre_hoja) : p.cierre_h != null ? new Date((oficial || salida).getTime() + p.cierre_h * 3600e3)
      : new Date((oficial || salida).getTime() + p.km / total * D.limite_h * 3600e3);
    ant = r; return r;
  });
}
// momento previsto (según el plan) en un km cualquiera
function horaEnKm(res, km) {
  let i = 1; while (i < res.length - 1 && res[i].km < km) i++;
  const a = res[i - 1], b = res[i], f = Math.max(0, Math.min(1, (km - a.km) / Math.max(b.km - a.km, 1e-9)));
  // plan recalculado en ruta: el tramo donde se recalculó tiene un extremo desplazado y el otro no
  const rec = res.rec, mueve = k => rec && k > rec.km ? rec.dif : 0;
  const sa = a.salida.getTime() - mueve(a.km), lb = b.llegada.getTime() - mueve(b.km);
  return new Date(sa + f * (lb - sa) + (rec && km >= rec.km ? rec.dif : 0));
}
function interp(xs, ys, x) {
  let i = 1; while (i < xs.length - 1 && xs[i] < x) i++;
  const f = Math.max(0, Math.min(1, (x - xs[i - 1]) / Math.max(xs[i] - xs[i - 1], 1e-9)));
  return ys[i - 1] + f * (ys[i] - ys[i - 1]);
}
// desnivel positivo hecho hasta un km: anclado al acumulado de cada punto (el de VenB) y repartido dentro del tramo según el perfil
let KM_TR = [], ELE_TR = [], SUBE_TR = [];
function prepararPerfil() {
  KM_TR = D.track.map(t => t[3]); ELE_TR = D.track.map(t => t[2]); SUBE_TR = [0];
  for (let i = 1; i < ELE_TR.length; i++) SUBE_TR.push(SUBE_TR[i - 1] + Math.max(0, ELE_TR[i] - ELE_TR[i - 1]));
}
function subidaHecha(km) {
  const P = D.puntos;
  let i = 1; while (i < P.length - 1 && P[i].km < km) i++;
  const a = P[i - 1], b = P[i];
  const g0 = interp(KM_TR, SUBE_TR, a.km), g1 = interp(KM_TR, SUBE_TR, b.km), g = interp(KM_TR, SUBE_TR, km);
  const tramo = (b.asc_total ?? 0) - (a.asc_total ?? 0);
  const f = g1 - g0 > 0.5 ? (g - g0) / (g1 - g0) : Math.max(0, Math.min(1, (km - a.km) / Math.max(b.km - a.km, 1e-9)));
  return Math.max(0, (a.asc_total ?? 0) + Math.max(0, Math.min(1, f)) * tramo);
}

// ---------- pantalla de una ruta
let capaFlechas = null;
let D = null, rutaId = null, mapa = null, capa = null, capasRuta = null, yo = null, ultimoKm = null, ultimo = null;
let vigilancia = null, quiereSeguir = false, ultimaPos = 0, libre = false;
function crearMapa() {
  if (mapa) return;
  mapa = L.map("mapa", { zoomSnap: 0.25, attributionControl: true });
  // las demás rutas (4.15), por debajo del track de la ruta abierta y de su firme
  mapa.createPane("otras").style.zIndex = 398;
  capaOtras = L.layerGroup().addTo(mapa);
  capasRuta = L.layerGroup().addTo(mapa);
  capaTiempo = L.layerGroup().addTo(mapa);
  mapa.on("zoomend", aclararTiempo);
  mapa.on("dragstart", () => { libre = true; });
}
// apilar: true añade una entrada al historial; "cambiar" sustituye la actual (de una ruta a otra desde el mapa); false, nada
async function abrirRuta(id, apilar = true) {
  const rm = meta().rutas[id];
  let r = null;
  try { r = await (await caches.open(CACHE_DATOS)).match(claveDatos(id, rm)); } catch (e) {}
  if (!r) {          // el navegador borró los datos (falta de espacio o «Borrar datos del sitio»)
    const deEstaWeb = !rm || !rm.datos || rm.datos === urlDatos(id);
    if (rm) await borrarRuta(id);
    if (deEstaWeb) proponerGuardar({ id, url: urlDatos(id), otra: PROPUESTAS + encodeURIComponent(id) + "/ruta.json" });
    else { alert("Los datos de esta ruta ya no están en el móvil. Vuelve a añadirla."); pintarLista(); }
    return;
  }
  D = await r.json(); rutaId = id; modoTodas(false);
  const siguiendo = quiereSeguir && ultimo ? ultimo.pos : null;      // de otra ruta con «Seguirme»: la posición vale también aquí
  ultimo = null; libre = false; vista = null; marcaKm = null; if (marca && mapa) mapa.removeLayer(marca);
  ultimoKm = rm && rm.ultimoKm != null && Date.now() - (rm.ultimoT || 0) < 12 * 3600e3 ? rm.ultimoKm : null;
  prepararPerfil();
  $("pantalla-lista").hidden = true; $("pie").hidden = true; $("pantalla-ruta").hidden = false; $("hoja").hidden = true;
  if (apilar) history[apilar === "cambiar" ? "replaceState" : "pushState"]({ ruta: id }, "", "?ruta=" + encodeURIComponent(id));
  mostrarSalida();
  ponerMedia();
  $("seg-nombre").textContent = D.nombre;
  const logo = D.promotor && D.promotor.logo;
  $("seg-web").hidden = !logo; if (logo) $("seg-logo").src = logo;
  const web = logo && webPromotor(D.promotor.web, rm && rm.web);
  if (web) $("seg-web").href = web; else $("seg-web").removeAttribute("href");
  crearMapa();
  if (capa) mapa.removeLayer(capa);
  const c = CAPAS[D.base] ? CAPAS[D.base] : CAPAS.topo;
  // más allá del último nivel guardado, se amplía la imagen (sin cobertura no hay otra)
  capa = L.tileLayer(c.url, { tms: c.tms, maxZoom: 18, maxNativeZoom: Math.min(c.max, (rm && rm.zmax) || c.max), attribution: c.atrib }).addTo(mapa);
  ponerFondo(localStorage.getItem(FONDO) === "orto" && navigator.onLine, true);
  capasRuta.clearLayers(); yo = null; capaTiempo.clearLayers(); rotulosTiempo = [];
  const trazo = D.trazo.map(t => [t[0], t[1]]);
  L.polyline(trazo, { color: "#111", weight: 10, opacity: .45 }).on("click", ventanaTrack).addTo(capasRuta);
  L.polyline(trazo, { color: "#d81b60", weight: 6 }).on("click", ventanaTrack).addTo(capasRuta);
  // firme (4.11): la tierra, con bordes marrones; el asfalto, con discontinua blanca
  VenBTiempo.pintarFirme(mapa, D.trazo, D.firme, capasRuta, 6);
  if (!capaFlechas) capaFlechas = L.layerGroup().addTo(mapa);
  VenBTiempo.flechasSentido(mapa, D.trazo, capaFlechas);
  D.puntos.forEach((p, i) => {
    const ic = p.tipo && ICONOS[p.tipo];
    const mk = ic ? L.marker([p.lat, p.lon], { icon: L.divIcon({ className: "wpt", html: ic, iconSize: [28, 28] }), zIndexOffset: i === 0 ? 1000 : 0 })
      : L.circleMarker([p.lat, p.lon], { radius: p.control ? 9 : 6, color: "#111", weight: 3, fillColor: "#fff", fillOpacity: 1 });
    mk.bindTooltip(esc((p.control ? p.control + " " : "") + p.nombre), { direction: "right", offset: [12, 0] })
      .bindPopup(() => ventanaPunto(p), { maxWidth: 300 }).addTo(capasRuta);
  });
  $("editar-ruta").hidden = !D.movil;
  $("ficha-pdf").hidden = !D.ficha_club;
  pintarBotonControl();
  pintarSeguimiento(); pintarPlan(); pintarInfoRuta(); tiempoAlAbrir();
  setTimeout(() => { if (rutaId !== id) return; mapa.invalidateSize(); mapa.fitBounds(L.latLngBounds(trazo), { padding: [24, 24] }); dibujarPerfil(); pintarTiempo(); if (siguiendo && quiereSeguir) ubicar(siguiendo); }, 50);
}

// ---------- todas las rutas guardadas en el mapa (4.15): «Ver todas en el mapa» las enseña sin abrir ninguna; al tocarlas,
// su nombre y «Abrir». Con una ruta abierta solo se ve esa (4.29): las demás, con sus horas de otro día, confundían. Se leen de «Mis rutas» cada vez: una ruta borrada deja de dibujarse.
let capaOtras = null, todas = false, rotulosOtras = [], vezOtras = 0;
const ZOOM_OTRAS = 10;                  // rótulos de hora y tiempo de las demás rutas, solo desde este zoom
const COL_TODAS = ["#d81b60", "#5b3fd1", "#00796b", "#e65100", "#1565c0", "#6d4c41"];
const datosOtras = new Map();           // id → lo justo para dibujarla (no se relee la ruta entera en cada apertura)
async function datosDeOtra(id, r) {
  const g = datosOtras.get(id);
  if (g && g.guardada === r.guardada) return g;
  try {
    const X = await (await (await caches.open(CACHE_DATOS)).match(claveDatos(id, r))).json();
    const v = { guardada: r.guardada, base: X.base, total_km: X.total_km, trazo: X.trazo, puntos: X.puntos.map(p => ({ km: p.km })) };
    datosOtras.set(id, v); return v;
  } catch (e) { return null; }           // sus datos ya no están: al abrirla desde la lista se explica
}
function modoTodas(si) {
  todas = si; $("pantalla-ruta").classList.toggle("todas", si);
  vezOtras++; rotulosOtras = []; if (capaOtras) capaOtras.clearLayers();
  if (si && mapa && capaFlechas) {
    if (capaFlechas._venbPintar) mapa.off("zoomend moveend", capaFlechas._venbPintar);
    capaFlechas._venbPintar = null; capaFlechas.clearLayers();
  }
}
// dibuja las rutas guardadas; devuelve sus datos
async function pintarOtras() {
  const vez = ++vezOtras, m = meta(), ids = Object.keys(m.rutas);
  for (const i of datosOtras.keys()) if (!m.rutas[i]) datosOtras.delete(i);
  const lista = (await Promise.all(ids.map(async i => ({ id: i, r: m.rutas[i], X: await datosDeOtra(i, m.rutas[i]) })))).filter(o => o.X);
  if (vez !== vezOtras) return null;      // entre tanto se ha abierto otra ruta o se ha vuelto a la lista
  capaOtras.clearLayers(); rotulosOtras = [];
  lista.forEach((o, n) => {
    const ll = o.X.trazo.map(t => [t[0], t[1]]), col = COL_TODAS[n % COL_TODAS.length];
    const tocar = e => { L.DomEvent.stopPropagation(e); ventanaOtra(o, e.latlng); };
    const linea = opc => L.polyline(ll, Object.assign({ pane: "otras", interactive: false }, opc)).addTo(capaOtras);
    linea({ color: "#fff", weight: 7, opacity: .7 });
    linea({ color: col, weight: 4, opacity: .9 });
    linea({ weight: 24, opacity: 0, interactive: true }).on("click", tocar);      // ancha e invisible, para acertar con el dedo
    L.circleMarker(ll[0], { pane: "otras", radius: 6, color: col, weight: 3, fillColor: "#fff", fillOpacity: 1 }).on("click", tocar).addTo(capaOtras);
    // rótulos: solo con hora de salida y previsión guardada
    const prev = o.r.salida && tiempos()[o.id];
    if (prev) kmsTiempo(o.X).forEach(km => {
      const html = VenBTiempo.rotulo(prev, km), p = VenBTiempo.enKm(prev, km);
      if (!html || !p) return;
      const t = enTrazo(km, o.X), mk = L.marker([t[0], t[1]], { zIndexOffset: 300 }).on("click", e => ventanaOtra(o, e.latlng, km));
      mk.html = `<b>${hhmm(new Date(p.t))}</b> ` + html; mk.km = km; mk.trazo = o.X.trazo; mk.clase = "rotulo-tiempo otra";
      rotulosOtras.push(mk);
    });
  });
  aclararTiempo();
  return lista;
}
function ventanaOtra(o, donde, km) {
  const el = document.createElement("div");
  el.className = "caja-extra ventana-otra";
  el.innerHTML = `<b>${esc(o.r.nombre)}</b><br>${kmTxt(o.r.km)} km · +${mTxt(o.r.desnivel || 0)} m`
    + (o.r.salida ? `<br>salida: ${fechaTxt(new Date(o.r.salida))}` : "")
    + (km != null ? `<br>km ${kmTxt(km)}<br>${VenBTiempo.corto(tiempos()[o.id], km)}` : "")
    + `<br><button type="button" class="boton principal">Abrir</button>`;
  el.querySelector("button").onclick = () => { mapa.closePopup(); cambiarDeRuta(o.id); };
  L.popup({ maxWidth: 300 }).setLatLng(donde).setContent(el).openOn(mapa);
}
// de una ruta (o de «todas») a otra: ocupa su sitio en el historial, así que «✕ Mis rutas» y «atrás» vuelven a la lista
function cambiarDeRuta(id) {
  if (history.state && history.state.hoja) {        // con la hoja del plan abierta, primero se cierra
    window.addEventListener("popstate", () => abrirRuta(id, "cambiar"), { once: true });
    history.back();
  } else abrirRuta(id, "cambiar");
}
async function abrirTodas(apilar = true) {
  const m = meta(), ids = Object.keys(m.rutas);
  if (!ids.length) { if (!apilar) cerrarRuta(); return; }
  pararSeguir(); quiereSeguir = false; $("seguirme").checked = false;
  D = null; rutaId = null; ultimo = null; ultimoKm = null; vista = null; yo = null; libre = true;
  $("pantalla-lista").hidden = true; $("pie").hidden = true; $("pantalla-ruta").hidden = false; $("hoja").hidden = true;
  if (apilar) history.pushState({ todas: true }, "", location.pathname);
  crearMapa(); mapa.closePopup(); quitarMarca(); modoTodas(true);
  capasRuta.clearLayers(); capaTiempo.clearLayers(); rotulosTiempo = [];
  $("seg-web").hidden = true; $("seg-siguiendo").hidden = true;
  $("seg-nombre").textContent = ids.length === 1 ? "Tu ruta" : `Tus ${ids.length} rutas`;
  $("seg-datos").innerHTML = "<span><small>Toca una ruta para ver su nombre y abrirla</small></span>";
  const lista = await pintarOtras();
  if (!lista) return;
  // fondo: el de la mayoría; sin cobertura, hasta el nivel que tengan guardado todas (más allá se amplía la imagen)
  const ign = lista.filter(o => o.X.base === "ign_mtn").length, c = ign * 2 >= lista.length && ign ? CAPAS.ign_mtn : CAPAS.topo;
  const zmax = navigator.onLine ? c.max : Math.min(c.max, ...ids.map(i => m.rutas[i].zmax || c.max));
  if (capa) mapa.removeLayer(capa);
  capa = L.tileLayer(c.url, { tms: c.tms, maxZoom: 18, maxNativeZoom: zmax, attribution: c.atrib }).addTo(mapa);
  ponerFondo(localStorage.getItem(FONDO) === "orto" && navigator.onLine, true);
  const puntos = lista.flatMap(o => o.X.trazo.map(t => [t[0], t[1]]));
  setTimeout(() => { if (!todas) return; mapa.invalidateSize(); if (puntos.length) mapa.fitBounds(L.latLngBounds(puntos), { padding: [24, 24] }); aclararTiempo(); }, 50);
}
$("ver-todas").onclick = () => abrirTodas();
// ---------- fondo: mapa guardado (sin cobertura) u ortofoto (con cobertura)
let capaOrto = null, botonFondo = null;
function ponerFondo(orto, callado) {
  if (!mapa) return;
  if (!botonFondo) {
    const Ctl = L.Control.extend({ options: { position: "topright" }, onAdd() {
      const b = L.DomUtil.create("button", "boton-fondo"); b.type = "button";
      L.DomEvent.disableClickPropagation(b); b.onclick = () => ponerFondo(!capaOrto || !mapa.hasLayer(capaOrto)); return b; } });
    botonFondo = new Ctl().addTo(mapa).getContainer();
  }
  if (orto && !navigator.onLine) {
    if (!callado) avisar($("aviso-mapa"), "Sin cobertura no hay ortofoto: sigue el mapa guardado.", "");
    orto = false;
  } else $("aviso-mapa").hidden = true;
  if (orto) {
    if (!capaOrto) capaOrto = L.tileLayer(ORTO.url, { tms: ORTO.tms, maxZoom: 19, maxNativeZoom: ORTO.max, attribution: ORTO.atrib });
    if (!mapa.hasLayer(capaOrto)) capaOrto.addTo(mapa);
    capaOrto.bringToBack(); if (capa) mapa.removeLayer(capa);
  } else {
    if (capaOrto && mapa.hasLayer(capaOrto)) mapa.removeLayer(capaOrto);
    if (capa && !mapa.hasLayer(capa)) capa.addTo(mapa).bringToBack();
  }
  if (!callado) localStorage.setItem(FONDO, orto ? "orto" : "mapa");
  botonFondo.innerHTML = orto ? "🗺<span>Mapa</span>" : "🛰<span>Ortofoto</span>";
  botonFondo.title = orto ? "Volver al mapa (funciona sin cobertura)" : "Ver la ortofoto (solo con cobertura)";
}
window.addEventListener("offline", () => { if (capaOrto && mapa && mapa.hasLayer(capaOrto)) { ponerFondo(false, true); avisar($("aviso-mapa"), "Sin cobertura: vuelve el mapa guardado.", ""); } });
window.addEventListener("online", () => { if ((D || todas) && localStorage.getItem(FONDO) === "orto") ponerFondo(true, true); });

function cerrarRuta() {
  clearTimeout(relojSalida);
  pararSeguir(); quiereSeguir = false; $("seguirme").checked = false;
  modoTodas(false); if (mapa) mapa.closePopup();
  $("pantalla-ruta").hidden = true; $("pantalla-lista").hidden = false; $("pie").hidden = false;
  D = null; rutaId = null; pintarLista();
}
$("volver").onclick = () => { if (history.state && (history.state.ruta || history.state.todas)) history.go(-1 - !!history.state.hoja - !!history.state.ficha); else cerrarRuta(); };
window.addEventListener("popstate", e => {
  const s = e.state || {};
  $("ficha-control").hidden = !(s.ficha && s.ruta && s.ruta === rutaId);
  if (s.ruta && s.ruta === rutaId) { $("hoja").hidden = !s.hoja; if (s.hoja) pintarPlan(); return; }
  if (s.carga) return;
  if (!$("pantalla-carga").hidden) cerrarCarga();
  if (s.ruta) abrirRuta(s.ruta, false); else if (s.todas) abrirTodas(false); else if (D || todas) cerrarRuta();
});
// hora de salida en desplegables DD/MM/AAAA HH:MM (el campo de fecha del móvil usa el formato de su idioma)
const SAL = ["s-dia", "s-mes", "s-anio", "s-h", "s-m"];
function opciones(sel, desde, hasta, paso, actual) {
  const z = n => String(n).padStart(2, "0"), v = [];
  for (let n = desde; n <= hasta; n += paso) v.push(n);
  if (actual != null && !v.includes(actual)) { v.push(actual); v.sort((a, b) => a - b); }
  sel.innerHTML = `<option value="">--</option>` + v.map(n => `<option value="${n}">${/anio$/.test(sel.id) ? n : z(n)}</option>`).join("");
}
function ponerSalida(valor) {           // valor: "AAAA-MM-DDTHH:MM" o ""
  $("salida").value = valor || "";
  const d = valor ? new Date(valor) : null, anio = new Date().getFullYear();
  opciones($("s-dia"), 1, 31, 1, null); opciones($("s-mes"), 1, 12, 1, null);
  opciones($("s-anio"), Math.min(anio - 1, d ? d.getFullYear() : anio), Math.max(anio + 1, d ? d.getFullYear() : anio), 1, null);
  opciones($("s-h"), 0, 23, 1, null); opciones($("s-m"), 0, 55, 5, d ? d.getMinutes() : null);
  const vals = d ? [d.getDate(), d.getMonth() + 1, d.getFullYear(), d.getHours(), d.getMinutes()] : ["", "", "", "", ""];
  SAL.forEach((id, i) => { $(id).value = String(vals[i]); });
}
function leerSalida() {
  const v = SAL.map(id => $(id).value);
  if (v.some(x => x === "")) return "";
  const [dd, mm, aa, h, mi] = v.map(Number), d = new Date(aa, mm - 1, dd, h, mi);
  return d.getDate() === dd ? aLocal(d) : "";       // 31/02 no existe
}
SAL.forEach(id => { $(id).onchange = () => { const v = leerSalida(); if (v || SAL.every(i => $(i).value === "")) { $("salida").value = v; $("salida").onchange(); } }; });
$("s-ahora").onclick = () => { const d = new Date(); d.setMinutes(Math.round(d.getMinutes() / 5) * 5, 0, 0); ponerSalida(aLocal(d)); $("salida").onchange(); };
$("s-quitar").onclick = () => { ponerSalida(""); $("salida").onchange(); };
// la hora que enseña el bloque «El plan»: la establecida, aunque se empezara antes con «Empezar ahora» (4.31)
function mostrarSalida() { const r = meta().rutas[rutaId] || {}, s = r.salidaOficial || r.salida; ponerSalida(s ? aLocal(new Date(s)) : ""); }
$("salida").onchange = () => {
  const m = meta(); if (!m.rutas[rutaId]) return;
  m.rutas[rutaId].salida = $("salida").value ? new Date($("salida").value).toISOString() : null;
  delete m.rutas[rutaId].salidaOficial; delete m.rutas[rutaId].empezada; delete m.rutas[rutaId].recalculo; guardarMeta(m);
  refrescarPlan();
};
// velocidad media en movimiento (4.27): escala el plan entero (cuestas y fatiga incluidas); las paradas y los cierres no cambian
function ponerMedia() {
  const r = meta().rutas[rutaId] || {}, orig = Math.round(mediaOriginal(D) * 10) / 10;
  $("s-media").value = r.media || orig;
}
function cambiarMedia(v) {
  const m = meta(), r = m.rutas[rutaId]; if (!D || !r) return;
  const orig = Math.round(mediaOriginal(D) * 10) / 10;
  if (v && v !== orig) r.media = v; else delete r.media;
  // empezada antes de hora: se sigue yendo en hora en el sitio donde se empezó
  if (r.empezada) { guardarMeta(m); const s = new Date(r.salida); r.salida = new Date(r.empezada.t - (horaEnKm(planInicial(s), r.empezada.km) - s)).toISOString(); }
  guardarMeta(m); ponerMedia(); mostrarSalida(); refrescarPlan();
}
$("s-media").onchange = () => {
  const v = Math.round(parseFloat(String($("s-media").value).replace(",", ".")) * 10) / 10;
  if (!(v >= 5 && v <= 45)) { ponerMedia(); return; }
  // en ruta (4.31), la velocidad nueva es para lo que queda: primero se recalcula desde aquí y ahora
  if (enRuta()) recalcular(() => cambiarMedia(v)); else cambiarMedia(v);
};
const enRuta = () => !!horario().salida && !antesDeSalir() && !terminada() && !!ultimo && !ultimo.antes && ultimo.min <= 500;
// 4.31: deshace lo cambiado en ruta (recálculo, velocidad y salida adelantada) y deja el plan como se diseñó
$("restablecer").onclick = () => {
  const m = meta(), r = m.rutas[rutaId]; if (!D || !r) return;
  if (r.salidaOficial) r.salida = r.salidaOficial;
  delete r.salidaOficial; delete r.empezada; delete r.recalculo; delete r.media; falloRecalculo = null;
  guardarMeta(m); mostrarSalida(); ponerMedia(); refrescarPlan();
};
// lo que cambia en los bloques de la hoja además del texto del plan
function pintarBloques() {
  const r = meta().rutas[rutaId] || {}, orig = String(Math.round(mediaOriginal(D) * 10) / 10).replace(".", ",");
  $("media-plan").innerHTML = `Velocidad media: <b>${orig} km/h</b> <small>(en movimiento)</small>`;
  // la salida con la que se diseñó la ruta, si aquí se ha puesto otra
  const d = D.salida && (D.horario ? D.horario.salida !== false : !D.ficha) ? new Date(D.salida) : null, s = r.salidaOficial || r.salida;
  const otra = !!d && !isNaN(d) && (!s || Math.abs(new Date(s) - d) >= 60e3);
  $("salida-orig").hidden = !otra;
  if (otra) {
    $("salida-orig").innerHTML = `La original de la ruta: ${fechaTxt(d)}. <button type="button" class="enlace" id="volver-salida">Volver a ella</button>`;
    $("volver-salida").onclick = () => { ponerSalida(aLocal(d)); $("salida").onchange(); };
  }
  if (!buscando) $("aqui-estado").textContent = ultimo && ultimo.min <= 500 ? `km ${kmTxt(ultimo.km)}, a las ${hhmm(ultimo.ahora)}. Púlsalo otra vez para actualizar tu posición.`
    : "Tu posición se calcula en el móvil y no se envía a ningún sitio.";
  $("lbl-media").hidden = !!terminada();
  $("media-nota").textContent = (enRuta() ? "Si la cambias ahora, vale para lo que queda: el plan se recalcula desde donde estás." : r.recalculo ? "Si la cambias, vale desde donde recalculaste el plan." : "Si la cambias, vale para toda la ruta.")
    + (r.media ? ` La del plan original: ${orig} km/h.` : "");
  $("restablecer-caja").hidden = !(r.recalculo || r.media || r.salidaOficial);
}
// en la hoja del plan: el firme y los tramos de noche (4.10)
// iconos del firme: track rojo con discontinua blanca (asfalto), con bordes marrones (tierra), solo (sin dato)
const ICO_FIRME = (() => {
  const svg = (bajo, sobre) => `<svg class="ico-firme" viewBox="0 0 28 14" width="28" height="14" aria-hidden="true">${bajo}`
    + `<line x1="1" y1="7" x2="27" y2="7" stroke="#d81b60" stroke-width="6"/>${sobre}</svg>`;
  return {
    asfalto: svg("", `<line x1="2" y1="7" x2="27" y2="7" stroke="#fff" stroke-width="1.6" stroke-dasharray="4 3"/>`),
    tierra: svg(`<line x1="0" y1="7" x2="28" y2="7" stroke="#b5793a" stroke-width="13"/>`, ""),
    sin: svg("", "")
  };
})();
function pintarInfoRuta() {
  if (!D) return;
  const out = [], pp = pasoPrevisto();
  if (pp) {
    const ns = nochesRuta(pp);
    if (ns.length) out.push(esc("🌙 De noche (sombreado en el perfil): " + ns.map(([a, b]) => `km ${kmTxt(a)}–${kmTxt(b)} (${hhmm(pp.hora(a))}–${hhmm(pp.hora(b))})`).join(", ") + "."));
    else out.push(esc("☀️ Toda la ruta de día."));
  }
  // firme (4.15): una fila por tipo, con un trozo de track como el del mapa
  if (D.firme && D.firme.km) {
    const k = D.firme.km, n = v => Math.round(v || 0);
    out.push(`<span class="firme-fila">${ICO_FIRME.asfalto}${n(k.asfalto)} km asfalto</span>`);
    out.push(`<span class="firme-fila">${ICO_FIRME.tierra}${n(k.tierra)} km pistas/senderos</span>`);
    if (k["?"] >= 0.5) out.push(`<span class="firme-fila">${ICO_FIRME.sin}${n(k["?"])} km sin dato</span>`);
    out.push("Información de OpenStreetMap - Puede ser incompleta");
  }
  $("ruta-info").innerHTML = out.join("<br>");
}
window.addEventListener("resize", () => { if (D) dibujarPerfil(); });

// hoja del plan: solo con el botón; se cierra con ✕, el botón o «atrás»
function abrirHoja() { llegaLaHora(); $("hoja").hidden = false; history.pushState({ ruta: rutaId, hoja: true }, "", location.href); }
function cerrarHoja() { if (history.state && history.state.hoja) history.back(); else $("hoja").hidden = true; }
$("plan").onclick = () => $("hoja").hidden ? abrirHoja() : cerrarHoja();
$("cerrar-hoja").onclick = cerrarHoja;

// perfil en la franja de abajo, con tu posición
// Desde la 4.06 se amplía con dos dedos, se desplaza arrastrando y «⟲» vuelve a la escala normal (vista: km k0–k1).
// Un toque marca ese punto en el mapa (punto amarillo) y lo centra con algo más de zoom; tu posición pasa a parpadear.
let vista = null, marcaKm = null, marca = null;
// tramos de noche, recalculados solo si cambian la ruta o la hora de paso
const FIRME_COL = { asfalto: "#4a4a4a", tierra: "#b5793a", "?": "#d6d6d6" };
let cacheNoches = { clave: "", v: [] };
function nochesRuta(pp) {
  const clave = rutaId + "|" + pp.hora(0).getTime() + "|" + pp.hora(D.total_km).getTime();
  if (cacheNoches.clave !== clave) cacheNoches = { clave, v: VenBTiempo.noches(D.track, D.total_km, pp.hora) };
  return cacheNoches.v;
}
function dibujarPerfil() {
  const svg = $("perfil"), W = svg.clientWidth || 360, H = svg.clientHeight || 110, m = { l: 6, r: 6, t: 22, b: 16 };
  const total = D.total_km, k0 = vista ? vista[0] : 0, k1 = vista ? vista[1] : total;
  const dentro = D.track.filter((t, i, a) => t[3] >= k0 && t[3] <= k1 || (a[i + 1] && a[i + 1][3] >= k0 && t[3] < k0) || (a[i - 1] && a[i - 1][3] <= k1 && t[3] > k1));
  const eles = (vista ? dentro.map(t => t[2]) : ELE_TR);
  const maxE = Math.max(...eles), minE = Math.min(...eles), rango = Math.max(maxE - minE, vista ? 20 : 50);
  const X = k => m.l + (k - k0) / (k1 - k0) * (W - m.l - m.r), Y = e => H - m.b - (e - minE) / rango * (H - m.t - m.b);
  const linea = dentro.map(t => X(t[3]).toFixed(1) + "," + Y(t[2]).toFixed(1)).join(" ");
  const a0 = dentro.length ? X(dentro[0][3]) : X(k0), a1 = dentro.length ? X(dentro[dentro.length - 1][3]) : X(k1);
  let s = "";
  // de noche (4.10): los tramos entre el ocaso y el orto, sombreados, según el plan y la hora de salida
  const pp = pasoPrevisto();
  if (pp) for (const [a, b] of nochesRuta(pp)) if (b > k0 && a < k1)
    s += `<rect x="${X(Math.max(a, k0))}" y="${m.t - 4}" width="${Math.max(1, X(Math.min(b, k1)) - X(Math.max(a, k0)))}" height="${H - m.b - m.t + 4}" fill="#1f2a44" fill-opacity=".2"/>`;
  s += `<polygon fill="#f5c400" points="${a0},${H - m.b} ${linea} ${a1},${H - m.b}"/>`
    + `<polyline fill="none" stroke="#7a5c00" stroke-width="1.5" points="${linea}"/>`;
  // firme (4.10): franja bajo el perfil, gris oscuro asfalto y marrón tierra
  if (D.firme && D.firme.tramos) for (const [a, b, t] of D.firme.tramos) if (b > k0 && a < k1)
    s += `<rect x="${X(Math.max(a, k0))}" y="${H - m.b}" width="${Math.max(1, X(Math.min(b, k1)) - X(Math.max(a, k0)))}" height="4" fill="${FIRME_COL[t] || FIRME_COL["?"]}"/>`;
  const ancho = k1 - k0;
  const paso = ancho > 300 ? 50 : ancho > 100 ? 20 : ancho > 30 ? 10 : ancho > 12 ? 5 : ancho > 5 ? 2 : ancho > 2 ? 1 : 0.5;
  for (let k = Math.ceil((k0 + paso / 3) / paso) * paso; k < k1 - paso / 3; k += paso)
    s += `<text x="${X(k)}" y="${H - 3}" font-size="11" text-anchor="middle" fill="#666">${String(+k.toFixed(1)).replace(".", ",")}</text>`;
  for (const p of D.puntos) if (p.control || (p.tipo && ICONOS[p.tipo])) {
    s += `<line x1="${X(p.km)}" x2="${X(p.km)}" y1="${Y(p.alt)}" y2="${m.t - 2}" stroke="#777" stroke-dasharray="2 3"/>`
       + `<text x="${X(p.km)}" y="${m.t - 5}" font-size="13" text-anchor="middle">${p.tipo && ICONOS[p.tipo] ? ICONOS[p.tipo] : esc(p.control)}</text>`;
  }
  if (ultimoKm != null) {
    const e = interp(KM_TR, ELE_TR, ultimoKm);
    s += `<line x1="${X(ultimoKm)}" x2="${X(ultimoKm)}" y1="${m.t}" y2="${H - m.b}" stroke="#1a73e8" stroke-width="3"/>`
       + `<circle cx="${X(ultimoKm)}" cy="${Y(e)}" r="7" fill="#1a73e8" stroke="#fff" stroke-width="3"${marcaKm != null ? ' class="parpadea"' : ""}/>`;
  }
  if (marcaKm != null) {
    const e = interp(KM_TR, ELE_TR, marcaKm);
    s += `<line x1="${X(marcaKm)}" x2="${X(marcaKm)}" y1="${m.t}" y2="${H - m.b}" stroke="#333" stroke-width="1.5" stroke-dasharray="3 2"/>`
       + `<circle cx="${X(marcaKm)}" cy="${Y(e)}" r="7" fill="#ffd400" stroke="#333" stroke-width="2"/>`
       + `<text x="${Math.min(W - 40, Math.max(40, X(marcaKm)))}" y="${m.t - 5}" font-size="12" font-weight="700" text-anchor="middle" fill="#111" paint-order="stroke" stroke="#fff" stroke-width="3">km ${kmTxt(marcaKm)} · ${mTxt(e)} m</text>`;
  }
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.innerHTML = s;
  $("perfil-normal").hidden = !vista;
  svg._X = { m, W, k0, k1 };
}
// gestos del perfil: un dedo arrastra (si está ampliado) o marca un punto con un toque; dos dedos amplían
(function () {
  const svg = $("perfil"), dedos = new Map();
  let inicio = null, pellizco = null, movido = false;
  const kmDe = x => { const v = svg._X, r = svg.getBoundingClientRect(); const px = (x - r.left) / r.width * v.W;
    return v.k0 + (px - v.m.l) / (v.W - v.m.l - v.m.r) * (v.k1 - v.k0); };
  const fijar = (a, b) => {
    const total = D.total_km, minimo = Math.min(1, total);
    let w = Math.max(minimo, Math.min(total, b - a)); a = Math.max(0, Math.min(total - w, a));
    vista = w >= total - 1e-6 ? null : [a, a + w]; dibujarPerfil();
  };
  svg.addEventListener("pointerdown", e => {
    if (!D) return; svg.setPointerCapture(e.pointerId); dedos.set(e.pointerId, e.clientX);
    if (dedos.size === 1) { inicio = { x: e.clientX, t: Date.now(), v: vista ? vista.slice() : [0, D.total_km] }; movido = false; }
    if (dedos.size === 2) { const [x1, x2] = [...dedos.values()]; const v = vista ? vista.slice() : [0, D.total_km];
      pellizco = { d: Math.abs(x2 - x1) || 1, centro: kmDe((x1 + x2) / 2), v }; movido = true; }
  });
  svg.addEventListener("pointermove", e => {
    if (!dedos.has(e.pointerId)) return; dedos.set(e.pointerId, e.clientX);
    if (dedos.size === 2 && pellizco) {
      const [x1, x2] = [...dedos.values()], f = pellizco.d / (Math.abs(x2 - x1) || 1), w = (pellizco.v[1] - pellizco.v[0]) * f;
      const p = (pellizco.centro - pellizco.v[0]) / (pellizco.v[1] - pellizco.v[0]);
      fijar(pellizco.centro - p * w, pellizco.centro + (1 - p) * w);
    } else if (dedos.size === 1 && inicio) {
      const dx = e.clientX - inicio.x; if (Math.abs(dx) > 8) movido = true;
      if (movido && vista) { const r = svg.getBoundingClientRect(), dk = dx / r.width * (inicio.v[1] - inicio.v[0]); fijar(inicio.v[0] - dk, inicio.v[1] - dk); }
    }
  });
  const fin = e => {
    if (!dedos.has(e.pointerId)) return; dedos.delete(e.pointerId);
    if (dedos.size < 2) pellizco = null;
    if (dedos.size === 0 && inicio && !movido && Date.now() - inicio.t < 600) marcarKm(Math.max(0, Math.min(D.total_km, kmDe(e.clientX))));
    if (dedos.size === 0) inicio = null;
  };
  svg.addEventListener("pointerup", fin); svg.addEventListener("pointercancel", fin);
  svg.addEventListener("wheel", e => { if (!D) return; e.preventDefault(); const v = vista ? vista.slice() : [0, D.total_km], c = kmDe(e.clientX);
    const f = e.deltaY > 0 ? 1.25 : 0.8; fijar(c - (c - v[0]) * f, c + (v[1] - c) * f); }, { passive: false });
  $("perfil-normal").onclick = () => { vista = null; quitarMarca(); dibujarPerfil(); };
})();
function marcarKm(km) {
  marcaKm = km;
  const t = enTrazo(km), ll = [t[0], t[1]];
  if (!marca) marca = L.marker(ll, { icon: L.divIcon({ className: "marca-perfil", iconSize: [20, 20] }), zIndexOffset: 1500, interactive: false });
  marca.setLatLng(ll); if (!mapa.hasLayer(marca)) marca.addTo(mapa);
  libre = true; mapa.setView(ll, Math.max(mapa.getZoom() + 1, 15));
  if (yo) yo.getElement() && yo.getElement().classList.add("parpadea");
  dibujarPerfil();
}
function quitarMarca() {
  marcaKm = null; if (marca && mapa) mapa.removeLayer(marca);
  if (yo && yo.getElement()) yo.getElement().classList.remove("parpadea");
}

// panel de arriba: km, altitud y desnivel según tu posición en el track (no lo grabado por el GPS)
function pintarSeguimiento(texto) {
  $("seg-siguiendo").hidden = !quiereSeguir;
  const el = $("seg-datos");
  if (texto) { el.innerHTML = `<span>${texto}</span>`; return; }
  const subTot = D.puerto && D.desnivel_puerto ? D.desnivel_puerto : D.total_asc;
  if (ultimoKm == null) {
    el.innerHTML = `<span><b>${kmTxt(D.total_km)}</b> km</span><span><b>+${mTxt(subTot)}</b> m</span><span><small>Pulsa «Dónde estoy»</small></span>`;
    return;
  }
  if (ultimo && ultimo.min > 500) {        // lejos del track: los km «hechos» serían los del punto más cercano y confunden
    const d = ultimo.min < 1000 ? Math.round(ultimo.min) + " m" : kmTxt(ultimo.min / 1000) + " km";
    el.innerHTML = `<span class="mal">Estás a <b>${d}</b> del track</span><span><small>punto más cercano: km ${kmTxt(ultimoKm)}</small></span>`;
    return;
  }
  const hecho = Math.min(subTot, subidaHecha(ultimoKm)), alt = interp(KM_TR, ELE_TR, ultimoKm);
  el.innerHTML = `<span><b>${kmTxt(ultimoKm)}</b> km <small>hechos</small></span><span><b>${kmTxt(Math.max(0, D.total_km - ultimoKm))}</b> km <small>faltan</small></span>`
    + `<span><b>${mTxt(alt)}</b> m <small>altitud</small></span>`
    + `<span>↗ <b>${mTxt(hecho)}</b> m <small>hechos · ${mTxt(Math.max(0, subTot - hecho))} m por subir</small></span>`;
}

// ---------- dónde estoy
function enTrack(lat, lon) {
  // distancia (m) a cada tramo del trazo; candidatos: un mínimo por cada pasada cerca del punto (rutas que repiten zona)
  const T = D.trazo, k = Math.cos(lat * Math.PI / 180) * 111320, kl = 110540;
  const dist = [];
  for (let i = 0; i < T.length - 1; i++) {
    const ax = (T[i][1] - lon) * k, ay = (T[i][0] - lat) * kl, bx = (T[i + 1][1] - lon) * k, by = (T[i + 1][0] - lat) * kl;
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
    dist.push({ d: Math.hypot(ax + t * dx, ay + t * dy), km: T[i][2] + t * (T[i + 1][2] - T[i][2]) });
  }
  let min = Infinity; for (const x of dist) if (x.d < min) min = x.d;
  const cerca = dist.filter(x => x.d <= Math.max(min + 120, 150));
  const grupos = [];
  for (const x of cerca.sort((a, b) => a.km - b.km)) {
    const g = grupos[grupos.length - 1];
    if (g && x.km - g.ultimo < 1) { g.ultimo = x.km; if (x.d < g.mejor.d) g.mejor = x; }
    else grupos.push({ ultimo: x.km, mejor: x });
  }
  return { min, candidatos: grupos.map(g => g.mejor) };
}
// velocidad media en movimiento (km/h) del plan que trae la ruta, y el plan de la ruta abierta con la que se haya elegido (4.27)
function mediaOriginal(R) {
  const s0 = new Date(2000, 0, 1), r = calcular(R, s0), mov = r.reduce((a, p, i) => a + (i ? p.llegada - r[i - 1].salida : 0), 0);
  return mov > 0 ? R.total_km / (mov / 3600e3) : 20;
}
function planInicial(salida) {
  const r = meta().rutas[rutaId] || {};
  return calcular(D, salida, r.salidaOficial ? new Date(r.salidaOficial) : null, r.media ? r.media / mediaOriginal(D) : 1);
}
// el plan vigente: el inicial o, si se recalculó en ruta (rutas[id].recalculo = {t, km, …}), el mismo con todo lo que
// queda desde ese km desplazado para ir allí justo en hora. Velocidades, paradas y cierres no cambian; lo ya hecho, tampoco
function planRuta(salida) {
  const res = planInicial(salida), rec = (meta().rutas[rutaId] || {}).recalculo;
  if (!rec) return res;
  const dif = rec.t - horaEnKm(res, rec.km);
  for (const p of res) if (p.km > rec.km) { p.llegada = new Date(p.llegada.getTime() + dif); p.salida = new Date(p.salida.getTime() + dif); }
  res.rec = { km: rec.km, dif };
  return res;
}
// junto al sitio donde se recalculó, el GPS baila: cuenta como ese mismo km
const JUNTO_KM = 0.3;
function kmDelPlan(km) {
  const rec = (meta().rutas[rutaId] || {}).recalculo;
  return rec && Math.abs(km - rec.km) <= JUNTO_KM ? rec.km : km;
}
// todavía no es la hora de salida: ni adelanto ni retraso, ni tiempos relativos (4.27)
function antesDeSalir() { const { salida } = horario(); return !!salida && Date.now() < salida.getTime(); }
const horario = () => ({ salida: (meta().rutas[rutaId] || {}).salida ? new Date(meta().rutas[rutaId].salida) : null,
  conLimite: !D.ficha && (!D.horario || D.horario.limite !== false) && !(D.horario && D.horario.objetivo) && !D.puerto });

function ubicar(pos, recalcular) {
  if (!D) return;
  falloRecalculo = null;
  const lat = pos.coords.latitude, lon = pos.coords.longitude, ahora = recalcular && ultimo ? ultimo.ahora : new Date();
  const { salida } = horario(), antes = antesDeSalir();
  if (ultimo && ultimo.antes && !antes) ultimoKm = null;      // lo andado antes de la salida no cuenta como recorrido
  const { min, candidatos } = enTrack(lat, lon);
  const res = planRuta(salida || ahora);
  const { c, dudosa } = elegirPasada(candidatos, salida, res, ahora, antes), kmAntes = ultimoKm, km = kmDelPlan(c.km);
  ultimoKm = km; ultimo = { pos, ahora, min, km, res, antes, pasos: candidatos.map(x => x.km) };
  const m = meta(); if (m.rutas[rutaId] && !antes) { m.rutas[rutaId].ultimoKm = km; m.rutas[rutaId].ultimoT = Date.now(); guardarMeta(m); }
  if (yo) capasRuta.removeLayer(yo);
  yo = L.marker([lat, lon], { icon: L.divIcon({ className: "yo" + (marcaKm != null ? " parpadea" : ""), iconSize: [22, 22] }), zIndexOffset: 2000 }).addTo(capasRuta);
  if (!libre) mapa.setView([lat, lon], Math.max(mapa.getZoom(), 14));
  comprobarFinal(kmAntes); dibujarPerfil(); pintarSeguimiento(); pintarPlan();
  if (dudosa && min <= 500) preguntarPasada();
  if (!recalcular) reintentarTiempo();
}

// Tramos de ida y vuelta (4.06): la ruta pasa varias veces por aquí. Orden:
// 1) lo que eligió el usuario hace poco (sigue en esa pasada mientras avance por ella);
// 2) el registro anterior, solo si es evidente: ya se pasó por alguna de ellas → la siguiente;
// 3) la hora del plan, si separa claramente las pasadas (30 min o más);
// 4) si no, se pregunta (y la elección se recuerda). En la hoja del plan, siempre se puede cambiar.
// No sirve el sentido de la marcha: se consulta parado y sin «Seguirme».
const ELECCION_MS = 3 * 3600e3, SEPARA_MIN = 30;
function elegirPasada(cands, salida, res, ahora, antes) {
  if (cands.length < 2) return { c: cands[0], dudosa: false };
  const rm = meta().rutas[rutaId] || {}, el = rm.pasada;
  if (el && Date.now() - el.t < ELECCION_MS) {
    const sigue = cands.filter(x => x.km >= el.km - 0.5 && x.km <= el.km + 8);
    if (sigue.length) return { c: sigue[0], dudosa: false };
  }
  if (antes) return { c: cands[0], dudosa: false };      // sin empezar: la primera; en la hoja del plan se puede cambiar
  if (ultimoKm != null && cands.some(x => x.km < ultimoKm - 0.5)) {
    const adelante = cands.filter(x => x.km >= ultimoKm - 0.5);
    return { c: adelante.length ? adelante[0] : cands[cands.length - 1], dudosa: false };
  }
  if (salida) {
    const dif = cands.map(x => ({ x, d: Math.abs(horaEnKm(res, x.km) - ahora) / 60e3 })).sort((a, b) => a.d - b.d);
    if (dif[1].d - dif[0].d >= SEPARA_MIN) return { c: dif[0].x, dudosa: false };
    return { c: dif[0].x, dudosa: true };
  }
  return { c: ultimoKm != null ? cands.find(x => x.km >= ultimoKm - 0.5) || cands[0] : cands[0], dudosa: true };
}
function textoPasada(km) {         // «km 12,3 · hacia La Pandera (cima)»: el próximo punto desde ahí, para reconocerla
  const p = D.puntos.find(q => q.km > km + 0.3);
  return `km ${kmTxt(km)}` + (p ? ` · hacia ${esc(p.nombre)}` : " · hacia el final");
}
function cambiarPasada(km) {
  if (!ultimo) return;
  const m = meta(), r = m.rutas[rutaId];
  if (r) {
    r.pasada = { km, t: Date.now() };
    const rehacer = r.recalculo && r.recalculo.t === ultimo.ahora.getTime();      // se recalculó en la pasada equivocada
    if (rehacer) delete r.recalculo;
    guardarMeta(m);
    if (rehacer) { ultimo.km = km; fijarRecalculo(km, ultimo.ahora); return; }
  }
  ultimoKm = km; ultimo.km = km;
  const m2 = meta(); if (m2.rutas[rutaId]) { m2.rutas[rutaId].ultimoKm = km; m2.rutas[rutaId].ultimoT = Date.now(); guardarMeta(m2); }
  dibujarPerfil(); pintarSeguimiento(); pintarPlan();
}
function preguntarPasada() {
  const pasos = ultimo.pasos;
  $("pasada-texto").innerHTML = `<p>La ruta pasa ${pasos.length === 2 ? "dos" : pasos.length} veces por aquí. ¿En cuál estás?</p>`;
  const b = $("pasada-botones"); b.innerHTML = "";
  for (const km of pasos) {
    const x = document.createElement("button"); x.type = "button"; x.className = "boton principal bloque"; x.innerHTML = textoPasada(km);
    x.onclick = () => { const f = trasPasada; trasPasada = null; $("pasada-dlg").close(); cambiarPasada(km); if (f) f(); }; b.appendChild(x);
  }
  if (!$("pasada-dlg").open) $("pasada-dlg").showModal();
}

$("pasada-dlg").addEventListener("close", () => { trasPasada = null; if (D) ponerMedia(); });

// botón y hoja del plan (4.15): adelanto o retraso y los próximos puntos (título, km, distancia, tiempo y hora prevista). Al llegar al final, la ruta se da por terminada: se ven la hora de llegada y el tiempo real desde
// la salida, sin estimaciones. Se guarda (rutas[id].terminada) hasta que se pone una salida posterior o «No he terminado».
let enVista = null;                          // {res, km, salida, conLimite, llegaA, enMin} de la última vez que se pintó el plan
const N_PROXIMOS = 3, FIN_KM = 0.25;        // km del final a partir de los que la ruta cuenta como terminada
function terminada() {
  const r = meta().rutas[rutaId] || {}, t = r.terminada, { salida } = horario();
  if (!t) return null;
  if (salida && salida.getTime() > t.t) {       // salida nueva, posterior a la llegada: otra vez la ruta
    const m = meta(); delete m.rutas[rutaId].terminada; guardarMeta(m); return null;
  }
  return t;
}
function comprobarFinal(kmAntes) {
  if (!ultimo || ultimo.min > 150 || ultimo.km < D.total_km - FIN_KM || terminada()) return;
  const { salida } = horario(), { ahora, res } = ultimo;
  // ruta circular: junto a la salida se está también «al final»; solo cuenta pasada la mitad del tiempo del plan
  if (salida && ahora - salida < 0.5 * (res[res.length - 1].llegada - salida)) return;
  // sin hora de salida, en una ruta circular hace falta haber pasado antes por la segunda mitad
  if (!salida && ultimo.pasos.some(k => k < 1) && !(kmAntes > D.total_km / 2)) return;
  const m = meta(); if (!m.rutas[rutaId]) return;
  m.rutas[rutaId].terminada = { t: ahora.getTime() }; guardarMeta(m);
}
const diaHora = (d, ref) => (d.toDateString() !== (ref || new Date()).toDateString() ? `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")} ` : "") + hhmm(d);
function tiempoEn(km) {        // icono del cielo y temperatura de la última previsión guardada ("" si no hay)
  const p = VenBTiempo.enKm(tiempos()[rutaId], km);
  if (!p) return "";
  const [ico, txt] = VenBTiempo.cielo(p.cod, p.dia);
  return `<span title="${txt}">${ico}</span> ${String(Math.round(p.T))}°`;
}
// tarjeta «Próximos puntos en la ruta» (4.27): los tres siguientes de cualquier tipo, el próximo control si no está entre
// ellos y, siempre, el final; en medio, cuántos se omiten. llegaA(p): hora de llegada (o null); enMin(p): minutos que
// faltan, para las rutas sin hora de salida
function tarjetaProximos(res, km, { salida, conLimite, llegaA, enMin }) {
  enVista = { km, salida, conLimite, llegaA, enMin };
  const ultimoP = res[res.length - 1], resto = res.filter((p, i) => i > 0 && (p.km > km + 0.05 || p === ultimoP));
  const ctrl = resto.find(p => p.control), ver = new Set(resto.slice(0, N_PROXIMOS).concat(ctrl || [], ultimoP));
  let h = `<section class="proximos"><h3>Próximos puntos en la ruta</h3>`, saltados = 0;
  for (const p of resto) {
    if (!ver.has(p)) { saltados++; continue; }
    if (saltados) { h += `<div class="p-salto">⋯ ${saltados} punto${saltados > 1 ? "s" : ""} más ⋯</div>`; saltados = 0; }
    const esFinal = p === ultimoP, llega = salida ? llegaA(p) : null, tiempo = tiempoEn(p.km);
    const titulo = esc((p.control ? p.control + " " : "") + p.nombre) || (esFinal ? "Final" : "Punto");
    const ico = esFinal ? "🏁 " : p.tipo && ICONOS[p.tipo] ? ICONOS[p.tipo] + " " : "";
    const cierre = conLimite && salida && p.control && llega ? (p.cierre - llega) / 60e3 : null;
    h += `<div class="proximo${p.control ? " p-control" : ""}${esFinal ? " p-final" : ""}"><div class="p-titulo"><span>${ico}<b>${titulo}</b>`
      + (esFinal && !/^(final|llegada|meta)$/i.test(p.nombre.trim()) ? ` <span class="p-marca">Final</span>` : p.control ? ` <span class="p-marca">Control</span>` : "") + `</span>`
      + `<span class="p-hora">${llega ? diaHora(llega) : "en " + durHM(enMin(p))}</span></div>`
      + `<div class="p-datos"><span>a <b>${kmTxt(Math.max(0, p.km - km))}</b> km</span><span>km ${kmTxt(p.km)}</span>${tiempo ? `<span>${tiempo}</span>` : ""}</div>`
      + (cierre != null && cierre < 60 ? `<div class="p-cierre ${cierre < -TOLERANCIA ? "mal" : ""}">Cierre ${hhmm(p.cierre)}: margen ${dur(cierre, true)} h</div>` : "")
      + (p.control ? `<p class="p-ver"><button type="button" class="boton discreto" data-ficha="${p.km}">${fotosDe(p).length ? "📷 Ver la foto del control" : "Ver el control"}</button></p>` : "")
      + `</div>`;
  }
  return h + `</section>`;
}
// ---------- ficha de un control a pantalla completa (4.38), con la foto de muestra del organizador en una Super Randonnée.
// D.fotos = [{km, control, nombre, texto, img}], las que pone VenB de escritorio en el archivo de la ruta
const fotosDe = p => (D.fotos || []).filter(f => f.control && f.control === p.control);         // su km puede no ser el del control: lo da el organizador o se escribe
let fichas = [], fichaN = 0;
function listaFichas() {          // los controles y las fotos sin control en la hoja, en el orden de la ruta: una ficha por foto
  const cs = D.puntos.filter(p => p.control), sale = [];
  for (const p of cs) {
    const fs = fotosDe(p);
    (fs.length ? fs : [null]).forEach((f, i) => sale.push({ p, km: f ? f.km : p.km, control: p.control, nombre: p.nombre, foto: f, parte: fs.length > 1 ? `foto ${i + 1} de ${fs.length}` : "" }));
  }
  for (const f of D.fotos || []) if (!cs.some(p => fotosDe(p).includes(f))) sale.push({ p: null, km: f.km, control: "", nombre: f.nombre || "", foto: f, parte: "" });
  return sale.sort((a, b) => a.km - b.km);
}
const kmActual = () => ultimo && ultimo.min <= 500 ? ultimo.km : null;
// sin km: el siguiente control desde donde estás (o el primero si aún no hay posición)
function abrirFicha(km) {
  fichas = listaFichas();
  if (!fichas.length) return;
  const aqui = kmActual(), n = km != null ? fichas.findIndex(f => Math.abs((f.p ? f.p.km : f.km) - km) < 0.005) : aqui == null ? 0 : fichas.findIndex(f => f.km > aqui - 0.15);
  fichaN = n >= 0 ? n : fichas.length - 1;
  $("ficha-control").classList.remove("solo-foto");
  pintarFicha();
  if ($("ficha-control").hidden) { $("ficha-control").hidden = false; history.pushState(Object.assign({}, history.state, { ruta: rutaId, ficha: true }), "", location.href); }
}
function pintarFicha() {
  const f = fichas[fichaN], aqui = kmActual(), { salida, conLimite } = horario();
  $("fc-img").hidden = !f.foto;
  if (f.foto) { $("fc-img").src = f.foto.img; $("fc-img").alt = "Foto de muestra de " + (f.nombre || "este control"); } else $("fc-img").removeAttribute("src");
  $("ficha-control").classList.toggle("sin-foto", !f.foto);
  const falta = aqui == null ? null : f.km - aqui, res = ultimo ? ultimo.res : planRuta(salida || new Date());
  const p = f.p && res.find(x => x.control === f.p.control);
  const llega = salida && p && (falta == null || falta > 0) ? (enVista && enVista.llegaA && ultimo ? enVista.llegaA(p) : p.llegada) : null;
  const datos = [`km ${kmTxt(f.km)}`];
  if (falta != null) datos.unshift(falta > 0.15 ? `a <b>${kmTxt(falta)} km</b>` : falta > -0.3 ? "<b>estás aquí</b>" : `pasado hace ${kmTxt(-falta)} km`);
  if (llega) datos.push(`llegas ${diaHora(llega)}`);
  if (p && conLimite && salida && p.cierre) datos.push(`cierra ${diaHora(p.cierre)}`);
  $("fc-titulo").textContent = [f.control, f.nombre].filter(Boolean).join(" ") || "Foto sin control en la hoja";
  $("fc-datos").innerHTML = datos.map(x => `<span>${x}</span>`).join("");
  $("fc-texto").textContent = f.foto ? f.foto.texto : ""; $("fc-aviso").hidden = !f.foto;
  $("fc-editar").hidden = !esRutaSR(); $("fc-nota").hidden = true; $("fc-nota").value = f.foto ? f.foto.texto : ""; $("fc-km-caja").hidden = true; $("fc-km").value = f.km.toFixed(1).replace(".", ",");
  $("fc-poner").textContent = f.foto ? "📷 Cambiar" : "📷 Poner la foto de muestra"; $("fc-texto-b").hidden = $("fc-quitar").hidden = !f.foto;
  $("fc-cuenta").textContent = `${fichaN + 1} de ${fichas.length}${f.parte ? " · " + f.parte : ""}`;
  $("fc-antes").disabled = !fichaN; $("fc-despues").disabled = fichaN === fichas.length - 1;
}
function moverFicha(d) { const n = fichaN + d; if (n >= 0 && n < fichas.length) { fichaN = n; pintarFicha(); } }
function cerrarFicha() { if (history.state && history.state.ficha) history.back(); else $("ficha-control").hidden = true; }
$("fc-cerrar").onclick = cerrarFicha;
$("fc-antes").onclick = () => moverFicha(-1); $("fc-despues").onclick = () => moverFicha(1);
{   // deslizar el dedo: control anterior o siguiente; un toque en la foto la deja sola en la pantalla
  let x0 = null, y0 = 0, movido = false;
  const c = $("fc-foto");
  c.addEventListener("touchstart", e => { movido = false; if (e.touches.length === 1) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; } else x0 = null; }, { passive: true });
  c.addEventListener("touchend", e => {
    if (x0 == null) return;
    const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0; x0 = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(dy)) { movido = true; moverFicha(dx < 0 ? 1 : -1); }
  }, { passive: true });
  c.onclick = () => { if (!movido && fichas[fichaN] && fichas[fichaN].foto) $("ficha-control").classList.toggle("solo-foto"); movido = false; };
}
$("ver-control").onclick = () => abrirFicha();
// Super Randonnée: la que lo dice, la que trae fotos o la publicada en una web con sus 60 h
const esRutaSR = () => !!D.sr || conFotos() || (+D.limite_h === 60 && D.total_km >= VenBPlan.KM_SR && !(D.horario && (D.horario.objetivo || D.horario.limite === false)));
// fotos puestas en el móvil (de la galería o de una captura de la web), una a una y con su texto: van con los datos de la ruta
async function guardarFotos() {
  const r = meta().rutas[rutaId];
  try { await (await caches.open(CACHE_DATOS)).put(claveDatos(rutaId, r), new Response(JSON.stringify(D), { headers: { "Content-Type": "application/json" } })); return true; }
  catch (e) { alert("No se ha podido guardar la foto: puede que el móvil no tenga espacio libre."); return false; }
}
async function reducirFoto(f) {         // como mucho 1200 px, en JPEG (unos 150 KB)
  const u = URL.createObjectURL(f), im = new Image();
  try {
    im.src = u; await im.decode();
    const k = Math.min(1, 1200 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas");
    c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
    c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.8);
  } finally { URL.revokeObjectURL(u); }
}
function rehacerFichas(foto, km) {       // tras un cambio: la misma foto o, si ya no está, el mismo control
  fichas = listaFichas();
  const n = fichas.findIndex(x => foto && x.foto === foto), k = fichas.findIndex(x => Math.abs(x.km - km) < 0.005);
  fichaN = Math.max(0, n >= 0 ? n : k >= 0 ? k : Math.min(fichaN, fichas.length - 1));
  pintarFicha(); pintarBotonControl(); if (ultimo) pintarPlan();
}
$("fc-poner").onclick = () => $("fc-fichero").click();
$("fc-fichero").onchange = async e => {
  const file = e.target.files[0], f = fichas[fichaN]; e.target.value = "";
  if (!file || !f) return;
  let img; try { img = await reducirFoto(file); } catch (err) { alert("Esa imagen no se puede abrir en este móvil. Prueba con una foto JPG o PNG."); return; }
  const antes = D.fotos ? D.fotos.slice() : null;
  const foto = f.foto ? Object.assign({}, f.foto, { img }) : { km: f.km, control: f.control, nombre: f.nombre, texto: "", img };
  D.fotos = f.foto ? D.fotos.map(x => x === f.foto ? foto : x) : (D.fotos || []).concat(foto);
  if (!(await guardarFotos())) D.fotos = antes;
  rehacerFichas(foto, f.km);
  if (!foto.texto && D.fotos && D.fotos.includes(foto)) { $("fc-nota").hidden = $("fc-km-caja").hidden = false; $("fc-nota").focus(); }
};
$("fc-texto-b").onclick = () => { $("fc-nota").hidden = $("fc-km-caja").hidden = !$("fc-nota").hidden; if (!$("fc-nota").hidden) $("fc-nota").focus(); };
$("fc-nota").onchange = async () => { const f = fichas[fichaN]; if (!f || !f.foto) return; f.foto.texto = $("fc-nota").value.trim(); await guardarFotos(); $("fc-texto").textContent = f.foto.texto; };
$("fc-km").onchange = async () => {
  const f = fichas[fichaN], k = parseFloat($("fc-km").value.replace(",", "."));
  if (!f || !f.foto) return;
  if (!(k >= 0 && k <= D.total_km + 0.5)) { alert(`El km debe estar entre 0 y ${kmTxt(D.total_km)}.`); $("fc-km").value = f.km.toFixed(1).replace(".", ","); return; }
  f.foto.km = Math.min(k, D.total_km); await guardarFotos(); rehacerFichas(f.foto, k);
};
$("fc-quitar").onclick = async () => {
  const f = fichas[fichaN];
  if (!f || !f.foto || !confirm("¿Quitar esta foto de la ruta?")) return;
  const antes = D.fotos; D.fotos = D.fotos.filter(x => x !== f.foto);
  if (!(await guardarFotos())) D.fotos = antes;
  rehacerFichas(null, f.km);
};
function pintarBotonControl() { $("ver-control").hidden = !listaFichas().length; $("ver-control").textContent = conFotos() ? "📷 Siguiente control, con su foto" : "Siguiente control"; }
const conFotos = () => !!(D.fotos && D.fotos.length);      // solo las Super Randonnées: VenB de escritorio no las pone en otras rutas
function htmlPasadas(km) {        // la ruta pasa varias veces por aquí: botones para elegir otra pasada
  if (!ultimo || ultimo.min > 500 || !ultimo.pasos || ultimo.pasos.length < 2) return "";
  return `<p class="suave">La ruta pasa ${ultimo.pasos.length === 2 ? "dos" : ultimo.pasos.length} veces por aquí: se toma el <b>km ${kmTxt(km)}</b>. ¿No es esa? Toca la tuya:</p><p class="pasadas">`
    + ultimo.pasos.filter(x => Math.abs(x - km) > JUNTO_KM + 0.05).map(x => `<button type="button" class="boton discreto" data-pasada="${x}">${textoPasada(x)}</button>`).join(" ") + "</p>";
}
function ponerHojaTexto(h, proximos) {
  $("hoja-texto").innerHTML = h; $("hoja-proximos").innerHTML = proximos || "";
  $("hoja-proximos").querySelectorAll("[data-ficha]").forEach(x => { x.onclick = () => abrirFicha(+x.dataset.ficha); });
  $("hoja-texto").querySelectorAll("[data-pasada]").forEach(x => { x.onclick = () => cambiarPasada(+x.dataset.pasada); });
  if ($("recalcular")) $("recalcular").onclick = () => recalcular();
  notaTiempo();
}
// ---------- antes de la hora de salida (4.27): la hoja avisa de la hora y pregunta si se quiere empezar ya
let relojSalida = null;
function pintarAntes(b, salida, conLimite) {
  const falta = Math.ceil((salida - Date.now()) / 60e3), hoy = salida.toDateString() === new Date().toDateString();
  const cerca = ultimo && ultimo.min <= 500, lejos = ultimo && ultimo.min > 500, km = cerca ? ultimo.km : 0;
  b.className = "neutro"; b.textContent = hoy ? `⏱ Sale ${hhmm(salida)}` : `⏱ Sale ${fechaTxt(salida).slice(0, 5)}`;
  let h = `<p class="grande">La ruta empieza ${hoy ? "hoy" : "el " + fechaTxt(salida).slice(0, 10)} a las ${hhmm(salida)}</p>`
    + `<p>${falta === 1 ? "Falta" : "Faltan"} <b>${falta < 60 ? falta + " min" : falta < 2880 ? durHM(falta) : Math.round(falta / 1440) + " días"}</b>.`;
  if (lejos) h += ` Estás a ${ultimo.min < 1000 ? Math.round(ultimo.min) + " m" : kmTxt(ultimo.min / 1000) + " km"} del track.</p>`;
  else {
    h += cerca && km > 0.5 ? ` Estás en el <b>km ${kmTxt(km)}</b> de la ruta.` : "";
    h += ` ¿Quieres empezar ya?</p>` + (cerca ? htmlPasadas(km) : "")
      + `<p class="botones-empezar"><button type="button" class="boton principal" id="empezar-ya">▶ Empezar ahora</button> <button type="button" class="boton discreto" id="esperar">Esperar a la hora</button></p>`
      + `<p class="suave">Si empiezas ahora, el plan cuenta desde este momento${cerca ? "" : " y desde la salida (si ya estás en la ruta, pulsa antes «Estoy aquí»)"}.${conLimite ? " Los cierres de los controles no cambian: cuentan desde la hora de salida oficial." : ""}</p>`;
  }
  const res = planRuta(salida);
  ponerHojaTexto(h, tarjetaProximos(res, km, { salida, conLimite, llegaA: p => p.llegada }));
  if ($("empezar-ya")) { $("empezar-ya").onclick = empezarYa; $("esperar").onclick = cerrarHoja; }
  relojSalida = setTimeout(llegaLaHora, Math.min(60e3, Math.max(500, salida - Date.now() + 200)));
}
// cada minuto se pone al día la cuenta; al llegar la hora, el plan empieza solo
function llegaLaHora() {
  if (!D) return;
  if (!antesDeSalir() && ultimo && ultimo.antes) {
    if (Date.now() - ultimo.ahora < 5 * 60e3) { ubicar(ultimo.pos); return; }
    ultimo = null; ultimoKm = null; pintarSeguimiento();      // posición antigua: hay que volver a pedirla
  }
  pintarPlan();
}
function empezarYa() {
  const m = meta(), r = m.rutas[rutaId]; if (!r || !r.salida) return;
  const ahora = new Date(), s = new Date(r.salida), km = ultimo && ultimo.min <= 500 ? ultimo.km : 0;
  // la salida del plan se coloca de forma que aquí y ahora se vaya justo en hora
  const nueva = new Date(ahora.getTime() - (horaEnKm(planInicial(s), km) - s));
  r.salidaOficial = r.salidaOficial || r.salida; r.salida = nueva.toISOString(); delete r.recalculo; r.empezada = { t: ahora.getTime(), km };
  if (ultimo && ultimo.pasos.length > 1) r.pasada = { km, t: ahora.getTime() };
  guardarMeta(m);
  if (ultimo) ultimo.ahora = ahora;
  mostrarSalida(); refrescarPlan();
}
// ---------- recalcular en ruta: el resto del plan cuenta desde aquí y ahora, con las mismas velocidades y paradas
const POS_VALE_MS = 60e3;                  // posición más antigua que esto: se pide otra antes de recalcular
let falloRecalculo = null;                 // ruta en la que no se pudo obtener la posición: la hoja lo dice
let trasPasada = null;                     // lo que falta por hacer cuando se elija la pasada
function recalcular(despues) {             // despues: qué hacer una vez recalculado (cambiar la velocidad)
  falloRecalculo = null;
  if (ultimo && Date.now() - ultimo.ahora < POS_VALE_MS) { recalcularAqui(despues); return; }
  if (!navigator.geolocation) { errorPos({}); return; }
  const b = $("recalcular"), id = rutaId; b.disabled = true; b.textContent = "Buscando tu posición…";
  navigator.geolocation.getCurrentPosition(p => {
    if (!D || rutaId !== id) return;
    ubicar(p);
    if ($("pasada-dlg").open) trasPasada = () => recalcularAqui(despues);      // si no se sabe en qué pasada está, primero la elige
    else recalcularAqui(despues);
  }, e => {
    errorPos(e); if (!D || rutaId !== id) return;
    falloRecalculo = rutaId; ponerMedia(); pintarPlan();
  }, { enableHighAccuracy: true, timeout: 30000, maximumAge: 0 });
}
function recalcularAqui(despues) {
  if (!D) return;
  if (!enRuta()) { ponerMedia(); return; }
  const fijar = km => { fijarRecalculo(km); if (despues) despues(); };
  // junto a un punto con parada, el GPS no dice si ya se ha hecho: se pregunta
  const res = ultimo.res, p = res.find((q, i) => i > 0 && i < res.length - 1 && q.parada > 0 && Math.abs(q.km - ultimo.km) <= JUNTO_KM);
  if (!p) { fijar(ultimo.km); return; }
  $("recalculo-caja").innerHTML = `<p>Estás en <b>${esc(p.nombre || "un punto con parada")}</b>, con una parada prevista de ${durHM(p.parada)}. ¿La has hecho ya?</p>`
    + `<p class="botones-empezar"><button type="button" class="boton principal" id="parada-hecha">Sí, salgo ahora</button> <button type="button" class="boton principal" id="parada-falta">No, cuéntala</button></p>`;
  $("parada-hecha").onclick = () => fijar(p.km + 0.01);
  $("parada-falta").onclick = () => fijar(p.km - 0.01);
}
function fijarRecalculo(km, cuando) {
  const m = meta(), r = m.rutas[rutaId]; if (!r || !r.salida || !ultimo) return;
  const ahora = cuando || new Date(), ini = planInicial(new Date(r.salida));
  r.recalculo = { t: ahora.getTime(), km, dif: (ahora - horaEnKm(ini, km)) / 60e3, final: ini[ini.length - 1].llegada.getTime() };
  if (ultimo.pasos.length > 1) r.pasada = { km, t: ahora.getTime() };
  guardarMeta(m);
  ultimo.ahora = ahora; refrescarPlan();
}
// botón de recalcular y, si ya se hizo, desde dónde y qué ha cambiado
function cajaRecalculo(res) {
  const rec = (meta().rutas[rutaId] || {}).recalculo;
  let h = `<div id="recalculo-caja">`;
  if (rec) {
    const d = Math.abs(rec.dif) < 2 ? "ibas en hora" : `llevabas ${durHM(Math.abs(rec.dif))} de ${rec.dif > 0 ? "retraso" : "adelanto"}`;
    h += `<p>↻ Plan recalculado a las <b>${diaHora(new Date(rec.t))}</b> en el km ${kmTxt(rec.km)}: ${d}. Final según el plan: <b>${diaHora(res[res.length - 1].llegada)}</b> (antes, ${diaHora(new Date(rec.final))}).</p>`;
  }
  return h + `<p class="botones-empezar"><button type="button" class="boton ${rec ? "discreto" : "principal"}" id="recalcular">↻ Recalcular desde aquí</button></p>`
    + `<p class="suave" id="recalculo-nota">${falloRecalculo === rutaId ? `<b class="mal">No se ha podido obtener tu posición: el plan no ha cambiado.</b>` : rec ? "" : "El resto del plan contará desde este punto y esta hora, con las mismas velocidades y paradas, y se actualizará la previsión del tiempo."}</p>`
    + (rec ? `<p class="suave" id="recalculo-tiempo" aria-live="polite"></p>` : "") + `</div>`;
}
// brevets: controles que quedan a los que se llegaría fuera de cierre o, tras recalcular, el margen más justo
function avisoCierres(res, km, llegaA) {
  const cs = res.filter(p => p.control && p.km > km + 0.05).map(p => ({ p, m: (p.cierre - llegaA(p)) / 60e3 }));
  if (!cs.length) return "";
  const nombre = p => esc((p.control ? p.control + " " : "") + p.nombre), fuera = cs.filter(x => x.m < -TOLERANCIA);
  if (fuera.length) return `<div class="aviso mal"><b>Fuera de cierre a este ritmo:</b><br>`
    + fuera.map(({ p, m }) => `${nombre(p)}: llegas ${diaHora(llegaA(p))}, cierra ${diaHora(p.cierre)} (${durHM(-m)} tarde)`).join("<br>") + `</div>`;
  if (!res.rec) return "";
  const x = cs.reduce((a, b) => b.m < a.m ? b : a);
  return `<div class="aviso bien">Llegas dentro del cierre a todos los controles que quedan. El más justo, ${nombre(x.p)}: ${x.m < 0 ? durHM(-x.m) + " tarde, dentro de la tolerancia" : "margen de " + durHM(x.m)}.</div>`;
}
// tras cambiar la hora de salida o la velocidad: plan, perfil, noche y previsión del tiempo
function refrescarPlan() {
  if (ultimo) ubicar(ultimo.pos, true); else pintarPlan();
  dibujarPerfil(); pintarInfoRuta();
  const m = meta(); if (m.rutas[rutaId]) { m.rutas[rutaId].planCambiado = Date.now(); guardarMeta(m); }
  tiempoAlAbrir(true);
}
function pintarPlan() { pintarTextoPlan(); pintarBloques(); }
function pintarTextoPlan() {
  const b = $("plan");
  const { salida, conLimite } = horario();
  clearTimeout(relojSalida);
  $("lbl-salida").hidden = false;
  const fin = terminada();
  if (fin) {
    const emp = (meta().rutas[rutaId] || {}).empezada, inicio = emp ? new Date(emp.t) : salida;
    const llegada = new Date(fin.t), total = salida ? (llegada - inicio) / 60e3 : null;
    let h = `<p class="grande bien">🏁 Ruta terminada</p><table>`
      + `<tr><td>Llegada al final</td><td>${diaHora(llegada)}</td></tr>`;
    if (total != null) {
      const plan = planInicial(salida), previsto = (plan[plan.length - 1].llegada - inicio) / 60e3, dif = total - previsto;
      h += `<tr><td>Salida${emp && emp.km > 0.5 ? ` (km ${kmTxt(emp.km)})` : ""}</td><td>${diaHora(inicio, llegada)}</td></tr>`
        + `<tr><td><b>Tiempo total</b></td><td><b>${durHM(total)}</b></td></tr>`
        + `<tr><td>Según el plan</td><td>${durHM(previsto)}</td></tr>`
        + `<tr><td></td><td class="${dif > TOLERANCIA ? "mal" : "bien"}">${Math.abs(dif) < 2 ? "justo como el plan" : durHM(Math.abs(dif)) + (dif < 0 ? " menos" : " más")}</td></tr>`;
      b.textContent = "🏁 " + durHM(total);
    } else {
      h += `<tr><td colspan="2" class="suave">Pon la <b>hora de salida</b> (arriba) para ver el tiempo total.</td></tr>`;
      b.textContent = "🏁 Terminada";
    }
    h += `</table><p class="suave">${kmTxt(D.total_km)} km · +${mTxt(D.total_asc)} m. <button type="button" class="boton discreto" id="no-terminada">No he terminado</button></p>`;
    b.className = "bien";
    ponerHojaTexto(h);
    $("no-terminada").onclick = () => { const m = meta(); if (m.rutas[rutaId]) { delete m.rutas[rutaId].terminada; guardarMeta(m); } pintarPlan(); };
    return;
  }
  if (antesDeSalir()) { pintarAntes(b, salida, conLimite); return; }
  const emp = (meta().rutas[rutaId] || {}).empezada;
  const notaSalida = emp ? `<p class="suave">Empezaste antes de la hora de salida: a las ${diaHora(new Date(emp.t))}${emp.km > 0.5 ? `, en el km ${kmTxt(emp.km)}` : ""}.</p>` : "";
  if (!ultimo) {
    b.className = "neutro"; b.textContent = "⏱ Plan";
    ponerHojaTexto( `<p>Pulsa <b>📍 Estoy aquí</b> para ver en qué punto del plan vas${salida ? " y recalcular lo que queda" : ""}.</p>`
      + (salida ? "" : `<p class="suave">Pon la <b>hora de salida</b> (arriba) para saber si vas adelantado o retrasado.</p>`) + notaSalida);
    return;
  }
  const { ahora, min, km, res } = ultimo;
  const previsto = horaEnKm(res, km), delta = (ahora - previsto) / 60e3;      // >0: retraso
  const llegaA = p => new Date(ahora.getTime() + (p.llegada - previsto));       // al ritmo del plan desde aquí
  let h = "";
  if (min > 60) h += `<p class="${min > 500 ? "mal" : "suave"}">Estás a ${min < 1000 ? Math.round(min) + " m" : kmTxt(min / 1000) + " km"} del track.</p>`;
  if (salida && Math.abs(ahora - salida) > 2 * 864e5)
    h += `<p class="suave">La hora de salida guardada es del <b>${fechaTxt(salida)}</b>. Si sales otro día, cámbiala arriba.</p>`;
  h += htmlPasadas(km);
  if (min > 500) {        // lejos del track: el adelanto o el retraso no tienen sentido (se medirían en el punto más cercano)
    h += `<p>El adelanto o el retraso sobre el plan se calculan cuando estés en la ruta.</p>`;
    b.className = "neutro"; b.textContent = "⏱ Plan";
    ponerHojaTexto(h + notaSalida);
    return;
  }
  if (salida) {
    const txt = Math.abs(delta) < 2 ? "Vas justo como el plan" : delta < 0 ? `${durHM(-delta)} de adelanto` : `${durHM(delta)} de retraso`;
    const ctrl = conLimite ? res.find(p => p.control && p.km > km + 0.05) : null;
    const margen = ctrl ? (ctrl.cierre - llegaA(ctrl)) / 60e3 : null;
    const malo = margen != null ? margen < -TOLERANCIA : delta > TOLERANCIA;
    h += `<p class="grande ${malo ? "mal" : "bien"}">${txt}</p>`;
    b.className = malo ? "mal" : "bien";
    b.textContent = "⏱ " + (Math.abs(delta) < 2 ? "En plan" : (delta < 0 ? "−" : "+") + durHM(Math.abs(delta)));
    h += cajaRecalculo(res) + (conLimite ? avisoCierres(res, km, llegaA) : "");
  } else {
    h += `<p class="suave">Pon la <b>hora de salida</b> (arriba) para ver la hora prevista en cada control.</p>`;
    b.className = "neutro"; b.textContent = "⏱ Plan";
  }
  ponerHojaTexto(h + notaSalida, tarjetaProximos(res, km, { salida, conLimite, llegaA, enMin: p => (p.llegada - previsto) / 60e3 }));
}

const TEXTO_POS = e => ({ 1: "Sin permiso para usar la ubicación.", 2: "No hay señal de GPS (¿ubicación desactivada en el móvil?).",
  3: "El GPS tarda demasiado: inténtalo de nuevo al aire libre." }[e && e.code] || "No se ha podido obtener la posición.");
function errorPos(e) {
  if (e && e.code === 1) { pararSeguir(); quiereSeguir = false; $("seguirme").checked = false; }
  const t = TEXTO_POS(e);
  pintarSeguimiento(`<b class="mal">${t}</b>`);
  if (e && e.code === 1) { $("lista-texto").innerHTML = avisoDenegado(); $("lista-ok").textContent = "Cerrar"; $("lista-ok").onclick = () => $("lista-dlg").close(); $("lista-dlg").showModal(); }
  setTimeout(() => { if (D) pintarSeguimiento(); }, 8000);
}

$("donde").onclick = () => {
  if (!navigator.geolocation) { errorPos({}); return; }
  libre = false; quitarMarca(); if (D) dibujarPerfil();
  pintarSeguimiento("Buscando tu posición…");
  if (ultimo && Date.now() - ultimo.ahora < 5000) { mapa.setView([ultimo.pos.coords.latitude, ultimo.pos.coords.longitude], Math.max(mapa.getZoom(), 14)); pintarSeguimiento(); return; }
  navigator.geolocation.getCurrentPosition(p => ubicar(p), errorPos, { enableHighAccuracy: true, timeout: 30000, maximumAge: 0 });
};

// «Estoy aquí» (4.31): lo mismo desde la hoja del plan, que sigue abierta y se pone al día
let buscando = false;
$("aqui").onclick = () => {
  if (!navigator.geolocation) { errorPos({}); $("aqui-estado").textContent = "Este navegador no da la ubicación."; return; }
  if (buscando) return;
  const id = rutaId, fin = t => { buscando = false; $("aqui").disabled = false; if (D && rutaId === id) { pintarBloques(); if (t) $("aqui-estado").innerHTML = `<b class="mal">${t}</b>`; } };
  libre = false; quitarMarca(); buscando = true; $("aqui").disabled = true; $("aqui-estado").textContent = "Buscando tu posición…";
  navigator.geolocation.getCurrentPosition(p => { if (D && rutaId === id) ubicar(p); fin(); }, e => { if (D && rutaId === id) errorPos(e); fin(TEXTO_POS(e)); },
    { enableHighAccuracy: true, timeout: 30000, maximumAge: 0 });
};

// Seguirme: se para al apagar la pantalla (el navegador no da posiciones con ella apagada) y se reanuda al volver
function empezarSeguir() {
  if (vigilancia != null || !navigator.geolocation) return;
  ultimaPos = 0;
  vigilancia = navigator.geolocation.watchPosition(p => { if (Date.now() - ultimaPos >= SEGUIR_MS) { ultimaPos = Date.now(); ubicar(p); } },
    errorPos, { enableHighAccuracy: true, maximumAge: 5000, timeout: 60000 });
}
function pararSeguir() { if (vigilancia != null) { navigator.geolocation.clearWatch(vigilancia); vigilancia = null; } }
$("seguirme").onchange = e => {
  quiereSeguir = e.target.checked;
  if (quiereSeguir) { if (!navigator.geolocation) { errorPos({}); return; } libre = false; empezarSeguir(); } else pararSeguir();
  if (D) pintarSeguimiento();
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pararSeguir();
  else if (quiereSeguir && D) empezarSeguir();
});

// ---------- la ruta que manda la página de una ruta (botón «Llevar en el móvil» de cualquier web, desde la 4.02)
// Protocolo con versión: la aplicación avisa {tipo: "venb-app", version: 1, estado: "lista"} a la página que la abrió
// (window.opener) hasta que esta responde {tipo: "venb-datos-ruta", version: 1, datos}; entonces confirma "recibida".
// Las páginas de la 4.32 y la 4.33 mandan también su vídeo, que ya no se usa.
// Solo se acepta lo que manda esa ventana y si es una ruta válida; los datos de una ruta no son secretos.
// 4.33: en Android, con la aplicación instalada, el enlace puede abrirla sin relación con la página (sin window.opener) y el
// mensaje no llega nunca. Por eso la página manda también en la dirección (&url=) dónde está su ruta.json: sin mensaje, se
// lee de ahí, con el movil.php de su carpeta (4.34) o, en las publicadas antes, si esa web deja leer ruta.json (CORS). La ruta lleva el mismo id por las dos vías: no se duplica.
const deLaWeb = (origen, D) => {
  let web = ""; try { web = new URL(origen).hostname.replace(/^www\./, ""); } catch (err) {}
  const id = "w-" + slug(D.nombre) + "-" + hash(origen + "|" + D.nombre);
  return { id, web, clave: new URL("web/" + id + ".json", location.href).href };
};
// listaPintada: pintarLista() oculta el aviso; se escribe después
function recibirDeLaPagina(url, listaPintada) {
  const madre = window.opener;
  let u = null;
  try { u = new URL(url); if (!/^https?:$/.test(u.protocol) || !/\.json$/i.test(u.pathname)) u = null; } catch (e) {}
  const sinMensaje = async () => {
    await listaPintada;
    if (u) proponerGuardar({ url: u.href, alLeer: D => deLaWeb(u.origin, D) });
    else avisar($("aviso"), "No ha llegado ninguna ruta: vuelve a la página de la ruta y pulsa otra vez «Abrir en VenB móvil». Si sigue sin llegar, usa allí «Descarga el archivo de la ruta» y aquí «＋ Añadir una ruta».", "mal");
  };
  if (!madre) { sinMensaje(); return; }
  let hecho = false;
  window.addEventListener("message", e => {
    if (hecho || e.source !== madre || !e.data || e.data.tipo !== "venb-datos-ruta" || e.data.version !== 1) return;
    const D = e.data.datos;
    if (!rutaValida(D)) return;
    hecho = true;
    try { madre.postMessage({ tipo: "venb-app", version: 1, estado: "recibida" }, e.origin); } catch (err) {}
    proponerGuardar({ D, ...deLaWeb(e.origin, D) });
  });
  const lista = () => { try { madre.postMessage({ tipo: "venb-app", version: 1, estado: "lista" }, "*"); } catch (e) {} };
  lista();
  const t = setInterval(() => { if (hecho) clearInterval(t); else lista(); }, 1000);
  setTimeout(() => clearInterval(t), 60000);
  // las páginas de la 4.32 y la 4.33 pueden tardar hasta 10 s en leer su vídeo antes de responder
  setTimeout(() => { if (!hecho) { hecho = !!u; sinMensaje(); } }, u ? 15000 : 35000);
}

// ---------- tiempo previsto a tu paso (tiempo.js, el mismo de la página interactiva). Con cobertura consulta Open-Meteo y
// guarda la última previsión de cada ruta; sin cobertura enseña esa, con su antigüedad. Si sabes dónde estás (📍 hace
// menos de media hora, en la ruta), desde ahí y con tu adelanto o retraso; si no, toda la ruta según el plan.
const TIEMPO = "venb-tiempo";
function tiempos() { try { return JSON.parse(localStorage.getItem(TIEMPO)) || {}; } catch (e) { return {}; } }
function guardarTiempo(id, prev) { const t = tiempos(); if (prev) t[id] = prev; else delete t[id]; localStorage.setItem(TIEMPO, JSON.stringify(t)); }
function hace(ms) {
  const min = Math.round((Date.now() - ms) / 60e3);
  return min < 60 ? `${min} min` : min < 2880 ? `${Math.round(min / 60)} h` : `${Math.round(min / 1440)} días`;
}
// hora de paso por un km: la del plan o, si sabes dónde estás (📍 hace menos de media hora, en la ruta), con tu adelanto
// o retraso. Devuelve {hora(km), desde} o null sin hora de salida
function pasoPrevisto() {
  const { salida } = horario();
  if (!salida) return null;
  const res = planRuta(salida);
  // antes de la hora de salida no hay adelanto que aplicar (4.27)
  if (!antesDeSalir() && ultimo && !ultimo.antes && ultimo.min <= 500 && Date.now() - ultimo.ahora < 30 * 60e3) {
    const dif = ultimo.ahora - horaEnKm(res, ultimo.km);
    return { hora: km => new Date(horaEnKm(res, km).getTime() + dif), desde: ultimo.km };
  }
  // recalculado y sin posición reciente: lo que queda, desde donde se recalculó
  return { hora: km => horaEnKm(res, km), desde: res.rec ? res.rec.km : 0, recalculado: !!res.rec };
}
function puntosTiempo(pp) {
  const opc = { min: 10, max: 60 };      // cada 10 km (más en rutas de más de 600 km), para los rótulos del mapa
  let pts = VenBTiempo.puntos(D.track, D.total_km, pp.hora, opc);
  if (pp.desde) pts = pts.filter(p => p.km >= pp.desde);
  if (!pts.length) pts = [VenBTiempo.puntos(D.track, D.total_km, pp.hora, opc).pop()];
  return pts;
}
// al abrir una ruta con hora de salida, con cobertura y dentro del alcance de la previsión: se consulta sola (si la
// guardada tiene más de una hora) para que las ventanas del mapa la enseñen
// Si el plan cambia y no hay cobertura, la previsión guardada es de las horas de antes: queda pendiente y se consulta
// sola al recuperarla (evento «online» o, si el navegador no avisa, con la siguiente posición).
let vezTiempo = 0, consultandoTiempo = false, intentoTiempo = 0;
function tiempoPendiente() {
  const r = meta().rutas[rutaId] || {}, g = tiempos()[rutaId];
  return !!r.planCambiado && (!g || g.hora < r.planCambiado);
}
async function tiempoAlAbrir(cambio) {      // cambio: otra hora de salida, velocidad o plan recalculado, se consulta de nuevo
  const id = rutaId, g = tiempos()[id], pp = pasoPrevisto(), vez = ++vezTiempo;
  consultandoTiempo = false;
  if (!pp || !navigator.onLine || (!cambio && g && Date.now() - g.hora < 3600e3 && !tiempoPendiente())) { notaTiempo(); return; }
  const pts = puntosTiempo(pp);
  if (VenBTiempo.impedimento(pts)) return;
  consultandoTiempo = true; intentoTiempo = Date.now(); notaTiempo();
  let prev = null;
  try { prev = await VenBTiempo.consultar(pts); } catch (e) {}
  if (vez !== vezTiempo || rutaId !== id) return;      // hay otra consulta posterior: esta ya no vale
  consultandoTiempo = false;
  if (prev) { guardarTiempo(id, prev); pintarTiempo(); if (!$("parada-hecha")) pintarPlan(); }
  notaTiempo();
}
function reintentarTiempo() {
  if (D && navigator.onLine && !consultandoTiempo && tiempoPendiente() && Date.now() - intentoTiempo > 120e3) tiempoAlAbrir(true);
}
window.addEventListener("online", () => { intentoTiempo = 0; reintentarTiempo(); });
// tras recalcular, la hoja dice si la previsión es ya la de las horas nuevas
function notaTiempo() {
  const el = $("recalculo-tiempo"); if (!el) return;
  const g = tiempos()[rutaId];
  el.textContent = consultandoTiempo ? "🌦 Actualizando la previsión con las horas nuevas…"
    : !tiempoPendiente() ? (g ? `🌦 Previsión actualizada a las ${diaHora(new Date(g.hora))}.` : "")
    : (g ? "🌦 No se ha podido actualizar la previsión: la que ves es de las horas de antes." : "🌦 No se ha podido consultar la previsión.") + " Se actualizará sola al recuperar la cobertura.";
}
// ventanas del mapa: un punto de la ruta o un sitio del track, con la hora de paso (con horario), el tiempo previsto
// (el último consultado) y el enlace a Street View
function extraMapa(lat, lon, km) {
  return `<div class="caja-extra">${VenBTiempo.corto(tiempos()[rutaId], km)}${VenBTiempo.streetView(lat, lon)}</div>`;
}
function lineaPaso(km) {
  const pp = pasoPrevisto();
  return pp ? `<br>paso hacia las ${hhmm(pp.hora(km))} h` : "";
}
function ventanaPunto(p) {
  return `<div class="caja-extra"><b>${esc((p.control ? p.control + " " : "") + p.nombre)}</b><br>km ${kmTxt(p.km)}`
    + `${p.alt != null ? ` · ${Math.round(p.alt)} m` : ""}${lineaPaso(p.km)}</div>` + extraMapa(p.lat, p.lon, p.km);
}
function ventanaTrack(e) {
  L.DomEvent.stopPropagation(e);
  let mejor = 0, dmin = Infinity;
  D.trazo.forEach((t, i) => { const d = (t[0] - e.latlng.lat) ** 2 + ((t[1] - e.latlng.lng) * Math.cos(t[0] * Math.PI / 180)) ** 2; if (d < dmin) { dmin = d; mejor = i; } });
  ventanaEn(D.trazo[mejor]);
}
function ventanaEn(t) {      // t: [lat, lon, km] de D.trazo
  const km = t[2];
  L.popup({ maxWidth: 300 }).setLatLng([t[0], t[1]])
    .setContent(`<div class="caja-extra"><b>km ${kmTxt(km)}</b> · ${Math.round(interp(KM_TR, ELE_TR, km))} m${lineaPaso(km)}</div>` + extraMapa(t[0], t[1], km))
    .openOn(mapa);
}

// rótulos fijos del tiempo en el mapa, con la última previsión guardada: uno junto a cada punto de la ruta y, donde los
// puntos quedan lejos (más de UMBRAL_TIEMPO km), entre medias. Al alejar el mapa se dejan solo los que caben sin pisarse
let capaTiempo = null, rotulosTiempo = [];
let UMBRAL_TIEMPO = 25;      // km: entre dos puntos más separados que esto se añaden rótulos, a no más de esa distancia
function enTrazo(km, R = D) { const t = R.trazo; let i = 0; while (i < t.length - 1 && t[i + 1][2] <= km) i++; return t[i]; }
function kmsTiempo(R = D) {
  const pts = [...new Set(R.puntos.map(p => +p.km).filter(k => k >= 0 && k <= R.total_km))].sort((a, b) => a - b);
  const anclas = [...new Set([0, ...pts, R.total_km])].sort((a, b) => a - b), kms = [...pts];
  for (let i = 1; i < anclas.length; i++) {
    const hueco = anclas[i] - anclas[i - 1], n = Math.ceil(hueco / UMBRAL_TIEMPO - 0.05) - 1;
    for (let j = 1; j <= n; j++) kms.push(anclas[i - 1] + hueco * j / (n + 1));
  }
  return kms.sort((a, b) => a - b);
}
function pintarTiempo() {
  if (!capaTiempo) return;
  capaTiempo.clearLayers(); rotulosTiempo = [];
  const prev = D && tiempos()[rutaId];
  if (!prev) return;
  kmsTiempo().forEach(km => {
    const html = VenBTiempo.rotulo(prev, km);
    if (!html) return;
    const t = enTrazo(km), m = L.marker([t[0], t[1]], { zIndexOffset: 500 }).on("click", () => ventanaEn([t[0], t[1], km]));
    const pr = VenBTiempo.enKm(prev, km);
    m.html = html; m.km = km; m.trazo = D.trazo; m.hora = pr ? hhmm(new Date(pr.t)) : "";
    m.enPunto = D.puntos.some(p => Math.abs(p.km - km) < .05);      // ahí ya hay un icono: sin punto propio
    rotulosTiempo.push(m);
  });
  aclararTiempo();
}
// cada rótulo va unido a su punto exacto con una línea (4.29). Prueba varios sitios alrededor y se queda en el que menos
// track tapa: tapar otro tramo (la vuelta, si es de la ida) cuenta el triple, porque parecería de ese. No pisa los puntos de la
// ruta ni otros rótulos; si no cabe, no se pone (al acercar el mapa, sí). Donde otro tramo pasa tan cerca que no se
// distingue a cuál se refiere, lleva también la hora de paso
const ANCHOS = new Map();               // html → ancho real, en px
function anchoRotulo(html, clase) {
  const k = clase + html;
  if (!ANCHOS.has(k)) {
    if (ANCHOS.size > 2000) ANCHOS.clear();
    const e = document.createElement("div");
    e.className = clase; e.style.cssText = "position:absolute;visibility:hidden;left:0;top:0"; e.innerHTML = html;
    document.body.appendChild(e); ANCHOS.set(k, Math.ceil(e.getBoundingClientRect().width)); e.remove();
  }
  return ANCHOS.get(k);
}
// el track alrededor de un punto (px del mapa), con una muestra cada 6 px como mucho: [x, y, km]
function trazoCerca(pts, p, mx = 260, my = 100) {
  const x0 = p.x - mx, x1 = p.x + mx, y0 = p.y - my, y1 = p.y + my, res = [];
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1], b = pts[k];
    if (Math.max(a[0], b[0]) < x0 || Math.min(a[0], b[0]) > x1 || Math.max(a[1], b[1]) < y0 || Math.min(a[1], b[1]) > y1) continue;
    const n = Math.min(400, Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6)));
    for (let i = 1; i <= n; i++) {
      const x = a[0] + (b[0] - a[0]) * i / n, y = a[1] + (b[1] - a[1]) * i / n;
      if (x > x0 && x < x1 && y > y0 && y < y1) res.push([x, y, a[2] + (b[2] - a[2]) * i / n]);
    }
  }
  return res;
}
const LEJOS_KM = 3, CERCA_PX = 24;      // otro tramo: a más de estos km por la ruta; se confunde con él: a menos de estos px
function aclararTiempo() {
  if (!capaTiempo || !mapa._loaded) return;
  capaTiempo.clearLayers();
  // con una ruta abierta, los suyos; en «Ver todas», los de todas, solo con el mapa algo acercado
  const rotulos = rotulosTiempo.concat(mapa.getZoom() >= ZOOM_OTRAS ? rotulosOtras : []);
  if (!rotulos.length) return;
  const choca = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3], h = 24;
  const ocupado = (D ? D.puntos : []).map(p => { const q = mapa.latLngToLayerPoint([p.lat, p.lon]); return [q.x - 15, q.y - 15, q.x + 15, q.y + 15]; });
  const v = mapa.getPixelBounds(), o0 = mapa.getPixelOrigin(), vista0 = [v.min.x - o0.x, v.min.y - o0.y, v.max.x - o0.x, v.max.y - o0.y];
  const puestos = [];                   // los rótulos ya colocados: tampoco los cruza la línea de otro
  const trazos = new Map();             // cada track, en px, una sola vez
  const enPx = t => { if (!trazos.has(t)) trazos.set(t, t.map(v => { const q = mapa.latLngToLayerPoint([v[0], v[1]]); return [q.x, q.y, v[2]]; })); return trazos.get(t); };
  rotulos.forEach(m => {
    const p = mapa.latLngToLayerPoint(m.getLatLng());
    const cerca = trazoCerca(enPx(m.trazo), p);
    const dudoso = m.hora && cerca.some(q => Math.abs(q[2] - m.km) > LEJOS_KM && Math.hypot(q[0] - p.x, q[1] - p.y) < CERCA_PX);
    const html = dudoso ? `<b>${m.hora}</b> ` + m.html : m.html, clase = m.clase || "rotulo-tiempo", w = anchoRotulo(html, clase);
    let mejor = null;
    for (const g of [12, 20, 32, 46]) for (const [dx, dy] of [[1, -1], [-1, -1], [1, 1], [-1, 1], [0, -1], [0, 1], [1, 0], [-1, 0]]) {
      const s = dx && dy ? g * .75 : g, x = dx > 0 ? s : dx < 0 ? -s - w : -w / 2, y = dy > 0 ? s : dy < 0 ? -s - h : -h / 2;
      const caja = [p.x + x - 2, p.y + y - 2, p.x + x + w + 2, p.y + y + h + 2];
      if (ocupado.some(o => choca(caja, o))) continue;
      const fx = Math.max(x, Math.min(0, x + w)), fy = Math.max(y, Math.min(0, y + h));      // el borde más próximo al punto
      const linea = [.2, .4, .6, .8].map(t => [p.x + fx * t - 2, p.y + fy * t - 2, p.x + fx * t + 2, p.y + fy * t + 2]);
      if (linea.some(l => puestos.some(o => choca(l, o)))) continue;
      let pena = g / 8;                 // a igualdad, cuanto más cerca, mejor; y sin salirse de lo que se ve
      if (caja[0] < vista0[0] || caja[1] < vista0[1] || caja[2] > vista0[2] || caja[3] > vista0[3]) pena += 8;
      for (const q of cerca) if (q[0] > caja[0] && q[0] < caja[2] && q[1] > caja[1] && q[1] < caja[3]) pena += Math.abs(q[2] - m.km) > LEJOS_KM ? 3 : 1;
      if (!mejor || pena < mejor.pena) mejor = { pena, caja, x, y, fx, fy, linea };
    }
    if (!mejor) return;
    const { x, y, caja, fx, fy } = mejor;
    const largo = Math.hypot(fx, fy) || 1, r = m.enPunto ? Math.min(14, largo) / largo : 0;      // desde el borde del icono, si lo hay
    const raya = c => `<line x1="${(fx * r).toFixed(1)}" y1="${(fy * r).toFixed(1)}" x2="${fx.toFixed(1)}" y2="${fy.toFixed(1)}" ${c}/>`;
    m.setIcon(L.divIcon({ className: "ancla-tiempo", iconSize: [0, 0], iconAnchor: [0, 0],
      html: `<svg width="1" height="1">${raya('stroke="#fff" stroke-width="5"')}${raya('stroke="#222" stroke-width="2"')}`
        + `${m.enPunto ? "" : '<circle r="5" fill="#fff" stroke="#222" stroke-width="2"/>'}</svg>`
        + `<div class="${clase}" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px">${html}</div>` }));
    capaTiempo.addLayer(m); puestos.push(caja); ocupado.push(caja, [p.x - 6, p.y - 6, p.x + 6, p.y + 6], ...mejor.linea);
  });
}
async function verTiempo() {
  const out = $("tiempo-res"), guardada = tiempos()[rutaId];
  $("tiempo-dlg").showModal();
  const vieja = motivo => guardada
    ? VenBTiempo.html(guardada, { trazo: D.trazo, antiguedad: `${motivo} Es la previsión consultada hace ${hace(guardada.hora)}.` })
    : `<p class="tiempo-aviso">${motivo}</p>`;
  const pp = pasoPrevisto();
  $("tiempo-pdf").hidden = !puedeTiempoPdf(); prepararBoton($("tiempo-pdf"), TXT_TIEMPO, pdfTiempo);
  if (!pp) { out.innerHTML = vieja("Pon la hora de salida (en ⏱ Plan) para saber a qué hora pasarás por cada punto."); return; }
  const desde = pp.desde, pts = puntosTiempo(pp);
  const imp = VenBTiempo.impedimento(pts);
  if (imp) { out.innerHTML = vieja(imp); return; }
  if (!navigator.onLine) { out.innerHTML = vieja("Sin conexión."); return; }
  out.innerHTML = '<p class="suave">Consultando la previsión…</p>';
  try {
    const prev = await VenBTiempo.consultar(pts);
    guardarTiempo(rutaId, prev); pintarTiempo();
    out.innerHTML = (desde ? `<p class="suave">${pp.recalculado ? `Desde el km ${kmTxt(desde)}, donde recalculaste el plan.` : `Desde donde estás (km ${kmTxt(desde)}), con tu adelanto o retraso sobre el plan.`}</p>` : "") + VenBTiempo.html(prev, { trazo: D.trazo });
  } catch (e) { out.innerHTML = vieja("No se ha podido consultar la previsión (mala cobertura)."); }
}
$("ver-tiempo").onclick = verTiempo;

// PDF del tiempo (4.10): el documento del tiempo de VenB de escritorio, con un punto cada 2-5 km; solo con hora de salida
// y dentro del alcance de la previsión (unos 16 días). Con cobertura consulta de nuevo; sin ella, usa la última guardada
function puedeTiempoPdf() {
  const pp = pasoPrevisto();
  return !!pp && !VenBTiempo.impedimento(VenBTiempo.puntos(D.track, D.total_km, pp.hora, { min: 2, max: 60 }));
}
const TXT_TIEMPO = "📄 PDF del tiempo", TXT_INFO = "📄 Infografía (PDF)";
function prepararBoton(b, txt, hacer) { b.textContent = txt; b.disabled = false; b.onclick = () => hacer(b); }
// hace el PDF en el móvil y lo abre en el lector, como los que trae la ruta (4.27). Si el navegador no deja abrirlo solo
// (ha pasado demasiado tiempo desde el toque), el botón pasa a «Abrir el PDF»
async function hacerPdf(b, txt, hacer, html, titulo) {
  b.disabled = true; b.textContent = "Preparando el PDF…";
  try {
    const url = URL.createObjectURL(await VenBImprimir.pdf(html, titulo));
    if (window.open(url, "_blank")) { prepararBoton(b, txt, hacer); return; }
    b.disabled = false; b.textContent = "📄 Abrir el PDF";
    b.onclick = () => { window.open(url, "_blank"); prepararBoton(b, txt, hacer); };
  } catch (e) { prepararBoton(b, txt, hacer); alert("No se ha podido hacer el PDF: " + (e.message || e)); }
}
// capa del mapa para los documentos y el recorrido animado: los zooms que guardó la ruta y, con cobertura, otros más generales
function fondoRuta(D) {
  const c = CAPAS[D.base] ? CAPAS[D.base] : CAPAS.topo, z = D.total_km > 400 ? [10, 11, 12, 13] : [11, 12, 13, 14];
  return { url: c.url, tms: c.tms, atrib: c.atrib, guardados: z, zooms: navigator.onLine ? [6, 7, 8, 9, 10].filter(x => x < z[0]).concat(z) : z };
}
async function pdfTiempo(b) {
  const { salida } = horario(); if (!salida) return;
  const res = planRuta(salida), hora = km => horaEnKm(res, km);
  const pts = VenBTiempo.puntos(D.track, D.total_km, hora, { min: 2, max: 60 });
  let prev = null;
  if (navigator.onLine) {
    b.disabled = true; b.textContent = "Consultando…";
    try { prev = await VenBTiempo.consultar(pts); } catch (e) {}
  }
  prev = prev || tiempos()[rutaId];
  if (!prev) { prepararBoton(b, TXT_TIEMPO, pdfTiempo); alert("Sin conexión y sin previsión guardada: inténtalo con cobertura."); return; }
  await hacerPdf(b, TXT_TIEMPO, pdfTiempo, VenBImprimir.tiempo(D, prev, hora, VenBTiempo.noches(D.track, D.total_km, hora), fondoRuta(D)), "Tiempo - " + D.nombre);
}
// infografía (4.10): la de VenB de escritorio (el PDF que trae la ruta, guardado en el móvil) o, en las rutas creadas en el
// móvil, una sencilla sin mapa para imprimir
// abre un PDF que trae la ruta (guardado en el móvil o, con conexión, de la web); false si no se puede
async function abrirPdfRuta(pdf) {
  const rm = meta().rutas[rutaId], clave = claveDatos(rutaId, rm);
  if (!pdf || !/^https?:/.test(clave)) return false;
  const u = new URL(pdf, clave).href;
  let r = null;
  try { r = await (await caches.open(CACHE_DATOS)).match(u); } catch (e) {}
  if (r) {
    const b = await r.blob(), url = URL.createObjectURL(new Blob([b], { type: "application/pdf" }));
    if (!window.open(url, "_blank")) entregar(pdf, b, "application/pdf");
    return true;
  }
  if (navigator.onLine) { window.open(u, "_blank", "noopener"); return true; }
  return false;
}
async function pdfInfografia(b) { if (!await abrirPdfRuta(D.infografia)) await infografiaSencilla(b); }
prepararBoton($("infografia-pdf"), TXT_INFO, pdfInfografia);
// ficha «versión club» (4.19): solo en las rutas de VenB de escritorio que la llevan
$("ficha-pdf").onclick = async () => {
  if (!await abrirPdfRuta(D.ficha_club)) alert("La ficha no está guardada en el móvil: ábrela con conexión.");
};
async function infografiaSencilla(b) {
  const { salida, conLimite } = horario(), s0 = salida || new Date(2000, 0, 1, 0, 0), res = planRuta(s0);
  const ns = salida ? VenBTiempo.noches(D.track, D.total_km, km => horaEnKm(res, km)) : [];
  await hacerPdf(b, TXT_INFO, pdfInfografia, VenBImprimir.infografia(D, res, !!salida, conLimite && !!salida, ns, ICONOS), "Infografía - " + D.nombre);
}
$("ver-animado").onclick = () => { if (D) VenBAnimado.abrir(D, fondoRuta(D), ICONOS); };
// vídeo 3D (4.35): la pantalla video3d.html lee de aquí la ruta abierta
$("ver-video3d").onclick = () => {
  if (!D) return;
  const { salida } = horario(), res = salida ? planRuta(salida) : null, ruta = D;
  const previstas = res ? Array.from({ length: 201 }, (_, i) => { const k = ruta.total_km * i / 200; return { km: k, t: horaEnKm(res, k).getTime() / 1000 }; }) : null;
  abrirVideo3D({ D: ruta, previstas, fecha: salida ? salida.toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric" }) : "" });
};
function abrirVideo3D(datos) {
  if (!navigator.onLine) { alert("El vídeo 3D necesita conexión para descargar las imágenes del mapa."); return; }
  const dlg = $("video3d-dlg"); window.VenBVideo3D = () => ({ ...datos, cerrar: () => dlg.close() });
  const f = document.createElement("iframe"); f.title = "Vídeo 3D de la ruta"; f.allow = "fullscreen; web-share; screen-wake-lock; autoplay"; f.src = "video3d.html"; dlg.replaceChildren(f); dlg.showModal();
}
// de una ruta ya hecha (4.36): la pantalla pide el GPX grabado, sin crear ninguna ruta
$("ir-video3d").onclick = () => abrirVideo3D({ hecha: true });
// un GPX compartido o elegido en «Añadir una ruta»: si trae horas puede ser una ruta ya hecha, y se pregunta
function usarGPX(texto, nombre) {
  const crear = () => { abrirCarga(); cargarGPX(texto, nombre); };
  if (!/<trkpt[^>]*>(?:(?!<\/trkpt>)[\s\S])*?<time>/.test(texto)) return crear();
  const dlg = $("gpx-dlg"); $("gpx-nombre").textContent = nombre;
  $("gpx-ruta").onclick = () => { dlg.close(); crear(); }; $("gpx-video").onclick = () => { dlg.close(); abrirVideo3D({ hecha: true, gpx: texto }); }; dlg.showModal();
}
// «Atrás» con el vídeo a medias: la pantalla pide confirmarlo con su botón «Cerrar»
$("video3d-dlg").addEventListener("cancel", e => { const f = e.target.firstChild, v = f && f.contentWindow && f.contentWindow.VenBV3D; if (v && v.aMedias()) { e.preventDefault(); f.contentDocument.getElementById("cerrar").click(); } });
$("video3d-dlg").addEventListener("close", e => e.target.replaceChildren());

// ---------- 4.1: fila de botones, eventos y propuestas, y «Cargar tu propio track»
const durHM = min => { min = Math.max(0, Math.round(min)); return `${Math.floor(min / 60)}h${String(min % 60).padStart(2, "0")}m`; };
const irA = id => { const el = $(id); if (el && !el.hidden) { if (el.tagName === "DETAILS") el.open = true; el.scrollIntoView({ behavior: "smooth", block: "start" }); } };
// 4.31: «Mis rutas» y «Rutas propuestas» se pliegan con su triángulo; el móvil recuerda cómo se dejaron
const PLEGADOS = "venb-plegados";
for (const id of ["panel-mis", "panel-propuestas"]) {
  const leer = () => { try { return JSON.parse(localStorage.getItem(PLEGADOS)) || {}; } catch (e) { return {}; } }, el = $(id);
  if (leer()[id]) el.open = false;
  el.addEventListener("toggle", () => { const g = leer(); if (el.open) delete g[id]; else g[id] = 1; try { localStorage.setItem(PLEGADOS, JSON.stringify(g)); } catch (e) {} });
}
$("ir-mis").onclick = () => irA("panel-mis");
const irAPanel = (id, que) => {
  if (!$(id).hidden) irA(id);
  else avisar($("aviso"), navigator.onLine ? `Ahora no hay ${que} sin guardar.` : `Sin conexión no se pueden ver ${que}.`, "");
};
$("ir-eventos").onclick = () => irAPanel("panel-proximos", "próximos eventos");
$("ir-propuestas").onclick = () => irAPanel("panel-propuestas", "rutas propuestas");
$("ir-cargar").onclick = () => abrirCarga();

// Eventos y propuestas: las carpetas de rutas/propuestas/ del blog, que lista propuestas/listado.php. 4.15: en tres grupos,
// como la página del blog: próximos eventos (salida futura o hace menos de 24 h, el más cercano primero), eventos pasados
// (el más reciente primero) y rutas genéricas propuestas (sin fecha). Las ya guardadas no se repiten aquí: están arriba,
// en «Mis rutas», que son las activas. Cada fila: nombre y datos, infografía y ficha, «Guardar» y su miniatura animada.
// 4.21: el enlace a su página web (pensada para pantallas grandes) sale solo si no hay infografía ni ficha para verla antes.
const PROPUESTAS = RUTAS_URL + "propuestas/";
async function pintarPropuestas(m) {
  let lista = [];
  try { const r = await fetch(PROPUESTAS + "listado.php", { cache: "no-cache" }); if (r.ok) lista = await r.json(); } catch (e) { return; }
  const ayer = Date.now() - 864e5;
  // el mismo id que «Llevar en el móvil» de su página (?ruta=carpeta): una sola entrada en Mis rutas (4.10; antes, "p-"…)
  const idDe = r => m.rutas["p-" + r.carpeta] ? "p-" + r.carpeta : r.carpeta;
  lista = (Array.isArray(lista) ? lista : []).filter(r => r && r.carpeta && r.nombre && !m.rutas[idDe(r)]);
  const t = r => new Date(r.salida).getTime();
  const grupos = {
    proximos: lista.filter(r => r.salida && t(r) >= ayer).sort((a, b) => t(a) - t(b)),
    pasados: lista.filter(r => r.salida && t(r) < ayer).sort((a, b) => t(b) - t(a)),
    propuestas: lista.filter(r => !r.salida).sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
  };
  for (const [g, filas] of Object.entries(grupos)) {
    const ul = $(g); ul.innerHTML = "";
    for (const r of filas) {
      const base = PROPUESTAS + encodeURIComponent(r.carpeta) + "/", id = idDe(r);
      const li = document.createElement("li");
      li.className = "propuesta" + (g === "pasados" ? " pasada" : "");
      li.innerHTML = logoPromotor(r.logo, r.promotor, webPromotor(r.web)) + `<div class="info"><b>${esc(r.nombre)}</b>`
        + (r.salida ? `<span class="fecha">📅 ${fechaTxt(new Date(r.salida))}</span>` : "")
        + `<span class="suave">${kmTxt(+r.km || 0)} km · +${mTxt(+r.desnivel || 0)} m</span>`
        + `<span class="acciones-fila">${r.pagina && !r.pdf && !r.ficha ? `<a class="ver-web" href="${base}" target="_blank" rel="noopener">Ver en la web ↗</a>` : ""}`
        + (r.pdf ? `<a class="boton discreto" href="${base + encodeURIComponent(r.pdf)}" target="_blank" rel="noopener">📄 Infografía</a>` : "")
        + (r.ficha ? `<a class="boton discreto" href="${base + encodeURIComponent(r.ficha)}" target="_blank" rel="noopener">📄 Ficha</a>` : "")
        + `<button type="button" class="boton principal">Guardar</button></span></div>${MINI}`;
      li.querySelector("button").onclick = () => proponerGuardar({ id, url: base + "ruta.json" });
      ul.appendChild(li);
      ponerMini(li.querySelector(".mini"), "e|" + r.carpeta + "|" + r.modificada, () => datosDeWeb(base + "ruta.json"));
    }
    if (g === "propuestas") { $("titulo-propuestas").hidden = !filas.length; panelPropuestas(); }
    else { $("panel-" + g).hidden = !filas.length; ponerCuenta(g, filas.length); }
  }
}

// ---------- carga de rutas: track GPX + hoja de ruta opcional → ruta de VenB móvil (planifica.js)
let C = null;        // {T, puntos, hoja, avisos, editId}
const CF = ["c-dia", "c-mes", "c-anio", "c-h", "c-m"];
function ponerFecha(ids, valor) {
  const d = valor ? new Date(valor) : null, anio = new Date().getFullYear();
  opciones($(ids[0]), 1, 31, 1, null); opciones($(ids[1]), 1, 12, 1, null);
  opciones($(ids[2]), Math.min(anio, d ? d.getFullYear() : anio), Math.max(anio + 1, d ? d.getFullYear() : anio), 1, null);
  opciones($(ids[3]), 0, 23, 1, null); opciones($(ids[4]), 0, 55, 5, d ? d.getMinutes() : null);
  const vals = d ? [d.getDate(), d.getMonth() + 1, d.getFullYear(), d.getHours(), d.getMinutes()] : ["", "", "", "", ""];
  ids.forEach((id, i) => { $(id).value = String(vals[i]); });
}
function leerFecha(ids) {
  const v = ids.map(id => $(id).value);
  if (v.some(x => x === "")) return "";
  const [dd, mm, aa, h, mi] = v.map(Number), d = new Date(aa, mm - 1, dd, h, mi);
  return d.getDate() === dd ? aLocal(d) : "";
}
function abrirCarga(D, id) {
  $("pantalla-lista").hidden = true; $("pie").hidden = true; $("pantalla-carga").hidden = false;
  if (!history.state || !history.state.carga) history.pushState({ carga: true }, "", location.pathname);
  window.scrollTo(0, 0);
  C = null;
  $("c-titulo").textContent = D ? "Editar la ruta" : "Cargar tu propio track";
  $("c-gpx-info").textContent = ""; $("c-firme").textContent = ""; $("c-hoja-info").innerHTML = ""; $("c-quitar-hoja").hidden = true;
  $("c-datos").hidden = $("c-puntos-caja").hidden = $("c-resumen").hidden = true; $("c-crear").disabled = true;
  $("c-crear").textContent = D ? "Guardar los cambios" : "Crear la ruta";
  if (D && D.movil) {          // editar una ruta creada en el móvil
    const P = D.movil.P;
    C = { T: VenBPlan.trackDe(D), puntos: JSON.parse(JSON.stringify(P.puntos)), hoja: P.hoja || null, avisos: [], editId: id };
    $("c-gpx-info").textContent = `${D.movil.nombre_gpx || D.nombre}: ${kmTxt(D.total_km)} km.`;
    if (C.hoja) { $("c-hoja-info").textContent = `Hoja: ${C.hoja}`; $("c-quitar-hoja").hidden = false; }
    ponerDatos(P);
  }
}
function cerrarCarga() {
  $("pantalla-carga").hidden = true; $("pantalla-lista").hidden = false; $("pie").hidden = false; C = null;
}
$("c-volver").onclick = () => { if (history.state && history.state.carga) history.back(); else cerrarCarga(); };
async function cargarGPX(texto, nombreFichero) {
  const info = $("c-gpx-info"), barra = $("c-barra");
  info.textContent = "Leyendo el track…"; barra.hidden = true;
  try {
    const T = await VenBPlan.prepararTrack(texto, f => { barra.hidden = false; barra.value = f * 100; info.textContent = "El GPX no trae altitudes: consultándolas…"; });
    barra.hidden = true;
    C = { T, puntos: VenBPlan.puntosDeWaypoints(T), hoja: null, avisos: [], editId: C && C.editId };
    const sube = VenBPlan.ascenso(T, 0, T.total_km);
    info.innerHTML = `<b>${esc(T.nombre || nombreFichero)}</b>: ${kmTxt(T.total_km)} km · +${mTxt(sube)} m. <span class="suave">Altitud: ${esc(T.fuente)}.`
      + (C.puntos.length ? ` ${C.puntos.length} waypoints del GPX como puntos.` : "")
      + (C.puntos.lejos && C.puntos.lejos.length ? ` No se usa${C.puntos.lejos.length > 1 ? "n" : ""}, por estar a más de 1 km del track: ${esc(C.puntos.lejos.join(", "))}.` : "") + "</span>";
    $("c-hoja-info").innerHTML = ""; $("c-quitar-hoja").hidden = true;
    const nombre = (T.nombre || nombreFichero.replace(/\.[^.]*$/, "")).replace(/_WP$/i, "").replace(/_/g, " ").trim();
    const m = nombre.match(/\b(?:BRM|SB)\s*(\d{3,4})\b/i), dist = m && VenBPlan.LIMITES_BRM[+m[1]] ? +m[1] : null;
    // firme (4.10), de OpenStreetMap, mientras se rellenan los datos; sin conexión, la ruta queda sin firme
    if (navigator.onLine) {
      const fi = $("c-firme"); fi.textContent = "Consultando el firme (asfalto o tierra) en OpenStreetMap…";
      VenBPlan.firme(T).then(f => {
        if (!C || C.T !== T) return;
        T.firme = f;
        fi.textContent = f ? `Firme: asfalto ${Math.round(f.km.asfalto || 0)} km · tierra ${Math.round(f.km.tierra || 0)} km`
          + (f.km["?"] >= 0.5 ? ` · sin dato ${Math.round(f.km["?"])} km` : "") + ". La información del firme sale de OpenStreetMap y puede estar incompleta."
          : "No se ha podido consultar el firme en OpenStreetMap: la ruta se crea sin él.";
        resumenCarga();
      });
    }
    ponerDatos({ nombre, salida: "", modalidad: dist ? "brm" : T.total_km >= VenBPlan.KM_SR && (VenBPlan.esSR(nombre) || VenBPlan.esSR(nombreFichero)) ? "sr" : "libre", distancia: dist || VenBPlan.distanciaNominal(T.total_km) || 200,
      ritmo: "media", media: 20, objetivo_h: null, parada: 10 });
  } catch (e) { barra.hidden = true; info.innerHTML = `<span class="mal">${esc(e.message || e)}</span>`; }
}
function ponerDatos(P) {
  $("c-nombre").value = P.nombre || "";
  $("c-modalidad").value = P.modalidad || "libre";
  $("c-distancia").innerHTML = Object.keys(VenBPlan.LIMITES_BRM).map(d => `<option value="${d}">${d} km</option>`).join("");
  $("c-distancia").value = String(P.distancia || 200);
  ponerFecha(CF, P.salida || "");
  $("c-ritmo").value = P.ritmo || "media";
  $("c-media").value = P.media || 20; C.mediaPropia = P.media_propia ?? (!!P.media && P.media !== 20);
  const o = +P.objetivo_h || 0; $("c-obj-h").value = o ? Math.floor(o) : ""; $("c-obj-m").value = o ? Math.round((o % 1) * 60) : "";
  $("c-parada").value = P.parada ?? 10;
  $("c-datos").hidden = $("c-puntos-caja").hidden = false;
  verModalidad(); pintarPuntosCarga(); resumenCarga();
}
function leerDatos() {
  const oh = (+$("c-obj-h").value || 0) + (+$("c-obj-m").value || 0) / 60;
  return { nombre: $("c-nombre").value.trim(), salida: leerFecha(CF), modalidad: $("c-modalidad").value, distancia: +$("c-distancia").value,
    ritmo: $("c-ritmo").value, media_propia: !!(C && C.mediaPropia), media: +String($("c-media").value).replace(",", ".") || 20, objetivo_h: oh || null,
    parada: +$("c-parada").value || 0, hoja: C && C.hoja,
    puntos: C.puntos.filter(p => isFinite(p.km) && p.km >= 0 && String(p.nombre || "").trim()).map(p => Object.assign({}, p, { nombre: String(p.nombre).trim() })) };
}
function verModalidad() {
  $("c-dist-caja").hidden = $("c-modalidad").value !== "brm";
  const obj = $("c-ritmo").value === "objetivo";
  $("c-media-caja").hidden = obj; $("c-obj-caja").hidden = !obj;
}
$("c-media").addEventListener("input", () => { if (C) C.mediaPropia = true; });      // antes que «change»: la escrita manda
$("c-modalidad").addEventListener("change", () => { if (C && !C.mediaPropia && $("c-modalidad").value !== "sr") $("c-media").value = 20; });
["c-modalidad", "c-ritmo"].forEach(id => $(id).addEventListener("change", verModalidad));
["c-nombre", "c-modalidad", "c-distancia", "c-ritmo", "c-media", "c-obj-h", "c-obj-m", "c-parada", ...CF].forEach(id => $(id).addEventListener("change", () => resumenCarga()));
$("c-sin-salida").onclick = () => { ponerFecha(CF, ""); resumenCarga(); };

// lista de puntos: km, nombre y quitar; tipo, control y parada debajo
function pintarPuntosCarga() {
  const ol = $("c-puntos"); ol.innerHTML = "";
  C.puntos.sort((a, b) => (isFinite(a.km) ? a.km : 1e9) - (isFinite(b.km) ? b.km : 1e9));
  const tipos = Object.entries(VenBPlan.TIPOS);
  C.puntos.forEach((p, i) => {
    const li = document.createElement("li");
    li.innerHTML = `<div class="fila-a"><label>km <input type="number" class="km" min="0" step="0.1" inputmode="decimal" value="${isFinite(p.km) ? +(+p.km).toFixed(2) : ""}"></label>`
      + `<input type="text" class="nombre" placeholder="Nombre" value="${esc(p.nombre || "")}"><button type="button" class="quitar" aria-label="Quitar el punto">✕</button></div>`
      + `<div class="fila-b"><select class="tipo" aria-label="Tipo">${tipos.map(([k, t]) => `<option value="${k}">${k && ICONOS[k] ? ICONOS[k] + " " : ""}${t}</option>`).join("")}</select>`
      + `<label class="ctrl"><input type="checkbox" class="control"${p.control ? " checked" : ""}> Control${p.control && p.control !== "?" ? " " + esc(p.control) : ""}</label>`
      + `<label>parada <input type="number" class="parada" min="0" max="600" step="5" inputmode="numeric" value="${p.parada ?? ""}" placeholder="${p.control ? $("c-parada").value : 0}"> min</label></div>`;
    li.querySelector(".tipo").value = p.tipo || "";
    const km = li.querySelector(".km");
    km.onchange = () => { const v = parseFloat(km.value.replace(",", ".")); p.km = p.km_hoja = isFinite(v) ? Math.min(v, C.T.total_km) : NaN; p.gps = true; pintarPuntosCarga(); resumenCarga(); };
    li.querySelector(".nombre").onchange = e => { p.nombre = e.target.value; resumenCarga(); };
    li.querySelector(".tipo").onchange = e => { p.tipo = e.target.value; resumenCarga(); };
    li.querySelector(".control").onchange = e => { p.control = e.target.checked ? "?" : ""; numerarControles(); pintarPuntosCarga(); resumenCarga(); };
    li.querySelector(".parada").onchange = e => { const v = e.target.value; p.parada = v === "" ? null : Math.max(0, +v); resumenCarga(); };
    li.querySelector(".quitar").onclick = () => { C.puntos.splice(i, 1); pintarPuntosCarga(); resumenCarga(); };
    ol.appendChild(li);
  });
  pintarMapaCarga();
}
// mapa de la carga de rutas (con conexión): el track y los puntos; al tocar el track se añade un punto en ese km
let cMapa = null, cBase = null, cCapa = null, cTrazo = null;
function pintarMapaCarga() {
  if (!C) return;
  if (!cMapa) {
    cMapa = L.map("c-mapa", { zoomSnap: 0.25, tap: true });
    cCapa = L.layerGroup().addTo(cMapa);
    cMapa.on("click", e => anadirEnMapa(e.latlng));
  }
  const base = CAPAS[VenBPlan.espana(C.T) ? "ign_mtn" : "topo"];
  if (!cBase || cBase._url !== base.url) {
    if (cBase) cMapa.removeLayer(cBase);
    cBase = L.tileLayer(base.url, { tms: base.tms, maxZoom: 18, maxNativeZoom: base.max, attribution: base.atrib }).addTo(cMapa);
  }
  cCapa.clearLayers();
  const linea = C.T.trazo.map(t => [t[0], t[1]]);
  L.polyline(linea, { color: "#111", weight: 9, opacity: .35 }).addTo(cCapa);
  L.polyline(linea, { color: "#d81b60", weight: 5 }).addTo(cCapa);
  C.puntos.forEach((p, i) => {
    if (!isFinite(p.km)) return;
    const [lat, lon] = VenBPlan.enKm(C.T, p.km), ic = p.tipo && ICONOS[p.tipo];
    const mk = ic ? L.marker([lat, lon], { icon: L.divIcon({ className: "wpt", html: ic, iconSize: [26, 26] }) })
      : L.circleMarker([lat, lon], { radius: p.control ? 8 : 6, color: "#111", weight: 3, fillColor: "#fff", fillOpacity: 1 });
    mk.bindTooltip(esc((p.control && p.control !== "?" ? p.control + " " : "") + (p.nombre || "(sin nombre)") + " · km " + kmTxt(p.km)), { direction: "top" })
      .on("click", ev => { L.DomEvent.stopPropagation(ev); const li = $("c-puntos").children[i]; if (li) { li.scrollIntoView({ block: "center" }); li.querySelector(".nombre").focus(); } })
      .addTo(cCapa);
  });
  if (cTrazo !== C.T.trazo) {        // track nuevo: encuadrarlo
    cTrazo = C.T.trazo;
    setTimeout(() => { cMapa.invalidateSize(); cMapa.fitBounds(L.latLngBounds(linea), { padding: [16, 16] }); }, 50);
  }
}
// el punto del track más cercano al toque (a menos de 40 px en pantalla)
function anadirEnMapa(ll) {
  if (!C) return;
  const q = cMapa.latLngToContainerPoint(ll);
  // proyección del toque sobre cada tramo del track (en las rectas, los vértices del trazo quedan muy separados)
  const pts = C.T.trazo.map(t => cMapa.latLngToContainerPoint([t[0], t[1]]));
  let kmT = null, dmin = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
    const f = l2 ? Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / l2)) : 0;
    const d = (a.x + f * dx - q.x) ** 2 + (a.y + f * dy - q.y) ** 2;
    if (d < dmin) { dmin = d; kmT = C.T.trazo[i - 1][2] + f * (C.T.trazo[i][2] - C.T.trazo[i - 1][2]); }
  }
  if (kmT == null || dmin > 40 * 40) return;
  const km = +kmT.toFixed(2);
  C.puntos.push({ nombre: "", km, km_hoja: km, control: "", tipo: "", parada: null, cierre: null, gps: true });
  pintarPuntosCarga(); resumenCarga();
  const i = C.puntos.findIndex(p => p.km === km && !p.nombre), li = $("c-puntos").children[i];
  if (li) { li.scrollIntoView({ block: "center" }); li.querySelector(".nombre").focus(); li.classList.add("nuevo"); }
}
// controles C1, C2… por orden de km (los de la hoja con otro nombre, como «CF», se conservan)
function numerarControles() {
  const c = C.puntos.filter(p => p.control);
  if (c.every(p => /^(C\d+|\?)$/.test(p.control))) c.forEach((p, i) => { p.control = "C" + (i + 1); });
  else { let n = 0; const usados = new Set(c.map(p => p.control)); c.forEach(p => { if (p.control === "?") { while (usados.has("C" + (++n))); p.control = "C" + n; } }); }
}
$("c-anadir").onclick = () => {
  if (!C) return;
  C.puntos.push({ nombre: "", km: NaN, km_hoja: NaN, control: "", tipo: "", parada: null, cierre: null, gps: true });
  pintarPuntosCarga();
  const li = $("c-puntos").lastElementChild; if (li) { li.scrollIntoView({ block: "center" }); li.querySelector(".km").focus(); }
};
$("c-gpx").onchange = async e => {
  const f = e.target.files && e.target.files[0]; e.target.value = "";
  if (f) cargarGPX(await f.text(), f.name);
};
$("c-hoja").onchange = async e => {
  const f = e.target.files && e.target.files[0]; e.target.value = "";
  if (!f) return;
  if (!C) { $("c-hoja-info").innerHTML = `<span class="mal">Elige primero el track.</span>`; return; }
  try {
    const pts = await VenBPlan.leerHoja(f);
    const avisos = [...(pts.avisos || []), ...VenBPlan.ajustarKm(C.T, pts)];
    if ((pts.sr || VenBPlan.esSR(f.name)) && C.T.total_km >= VenBPlan.KM_SR && $("c-modalidad").value === "libre") { $("c-modalidad").value = "sr"; verModalidad(); }
    pts.forEach(p => { p.km = +p.km.toFixed(2); });
    C.puntos = pts; C.hoja = f.name; C.avisos = avisos;
    const nc = pts.filter(p => p.control).length;
    $("c-hoja-info").innerHTML = `<b>${esc(f.name)}</b>: ${pts.length} puntos${nc ? `, ${nc} controles` : ""}.` + avisos.map(a => `<br><span class="suave">${esc(a)}</span>`).join("");
    $("c-quitar-hoja").hidden = false;
    if (pts.some(p => p.cierre) && $("c-modalidad").value === "libre") $("c-hoja-info").innerHTML += `<br><span class="suave">La hoja trae horas de cierre: se usan en la ruta libre.</span>`;
    pintarPuntosCarga(); resumenCarga();
  } catch (err) { $("c-hoja-info").innerHTML = `<span class="mal">No se ha podido leer la hoja «${esc(f.name)}»: ${esc(err.message || err)}.</span><br>La ruta sigue con los puntos que tenía. Elige otro archivo o prepara uno como el del ejemplo.`; $("c-ejemplo").open = true; }
};
$("c-modelo").onclick = e => { e.currentTarget.href = "data:text/csv;charset=utf-8," + encodeURIComponent("\ufeff" + $("c-ejemplo").querySelector("pre").textContent + "\n"); };
$("c-quitar-hoja").onclick = () => {
  if (!C) return;
  C.puntos = VenBPlan.puntosDeWaypoints(C.T); C.hoja = null; C.avisos = [];
  $("c-hoja-info").innerHTML = ""; $("c-quitar-hoja").hidden = true; pintarPuntosCarga(); resumenCarga();
};
// resumen: tiempo en movimiento, paradas, llegada y avisos; habilita «Crear la ruta»
function resumenCarga() {
  if (!C) return null;
  const el = $("c-resumen");
  try {
    let P = leerDatos(), r = VenBPlan.construir(C.T, P);
    // una SR se hace más despacio que un brevet (4.38): si no has escrito la media, la de la tabla para este perfil, con un 5 % menos
    if (P.modalidad === "sr" && P.ritmo !== "objetivo" && !C.mediaPropia && Math.abs(P.media - r.media_sr) > 0.06) {
      $("c-media").value = Math.round(r.media_sr * 10) / 10; P = leerDatos(); r = VenBPlan.construir(C.T, P);
    }
    const D = r.D;
    const fin = (r.mov + r.paradas) * 60;
    let h = `<b>${kmTxt(D.total_km)} km · +${mTxt(D.total_asc)} m · ${D.puntos.length} puntos</b><br>`
      + `Tiempo previsto: <b>${durHM(fin)}</b> (${durHM(r.mov * 60)} en movimiento a ${kmTxt(D.total_km / r.mov)} km/h${r.paradas ? ` + ${durHM(r.paradas * 60)} de paradas` : ""})`;
    if (P.salida) h += `<br>Llegada prevista: <b>${fechaTxt(new Date(new Date(P.salida).getTime() + fin * 60e3))}</b>`;
    if (P.modalidad === "brm") h += `<br>Tiempo límite del BRM ${P.distancia}: ${durHM(VenBPlan.limiteOficial(P.distancia) * 60)}`;
    if (P.modalidad === "sr") h += `<br>Tiempo límite de la Super Randonnée: ${durHM(VenBPlan.LIMITE_SR * 60)}<br><span class="suave">Una SR se hace más despacio que un brevet: la velocidad propuesta es un 5 % menor. Si llevas alforjas o mucho peso, bájala más.</span>`;
    const descartados = C.puntos.length - P.puntos.length;
    if (descartados) r.avisos.push(`${descartados === 1 ? "Un punto sin" : descartados + " puntos sin"} km o sin nombre: no se incluye${descartados === 1 ? "" : "n"}.`);
    h += r.avisos.filter(a => !/ajustad|proporci/.test(a)).map(a => `<br><span class="mal">${esc(a)}</span>`).join("");
    avisar(el, h, "bien"); $("c-crear").disabled = false;
    return r;
  } catch (e) { avisar(el, esc(e.message || e), "mal"); $("c-crear").disabled = true; return null; }
}
$("c-crear").onclick = async () => {
  const r = resumenCarga();
  if (!r) return;
  // al editar una SR, sus fotos siguen: cada una, con el control más cercano a su km (los controles se renumeran)
  if (C.editId && r.D.sr) try {
    const fs = (await datosGuardados(C.editId)).fotos || [], cs = r.D.puntos.filter(p => p.control);
    if (fs.length) r.D.fotos = fs.map(f => {
      const cerca = cs.reduce((a, b) => !a || Math.abs(b.km - f.km) < Math.abs(a.km - f.km) ? b : a, null), p = cs.find(p => p.nombre === f.nombre && p.control === f.control) || (cerca && Math.abs(cerca.km - f.km) < 1 ? cerca : cs.find(p => p.nombre === f.nombre));
      return p && f.control ? Object.assign({}, f, { control: p.control, nombre: p.nombre }) : Object.assign({}, f, { control: "" });
    });
  } catch (e) {}
  const D = r.D, id = C.editId || "m-" + slug(D.nombre) + "-" + hash(D.nombre + "|" + Date.now());
  const clave = new URL("movil/" + id + ".json", location.href).href;
  if (history.state && history.state.carga) history.back();
  cerrarCarga();
  proponerGuardar({ id, D, clave });
};

// ---------- exportar cualquier ruta: GPX con waypoints y el archivo de la ruta (.venb.json); editar las creadas aquí
async function entregar(nombre, texto, tipo) {
  const f = new File([texto], nombre, { type: tipo });
  if (navigator.canShare && navigator.canShare({ files: [f] })) {
    try { await navigator.share({ files: [f], title: nombre }); return; } catch (e) { if (e && e.name === "AbortError") return; }
  }
  const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = nombre;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}
$("bajar-gpx").onclick = () => { if (!D) return; const g = VenBPlan.gpxConWaypoints(D); entregar(g.nombre, g.texto, "application/gpx+xml"); };
// 4.15: el mismo GPX, para abrirlo con Garmin Connect (no hay forma de enviarlo directamente desde una app web).
// Garmin corta los nombres de waypoint a 15 letras: antes, los largos se acortan (propuesta editable).
function enviarGarmin(nombres) {
  const g = VenBPlan.gpxConWaypoints(D, nombres), f = new File([g.texto], g.nombre, { type: "application/gpx+xml" });
  const ay = $("ayuda-garmin");
  ay.textContent = navigator.canShare && navigator.canShare({ files: [f] })
    ? "En el menú de compartir, elige Garmin Connect: la importa como recorrido, con los waypoints. Después, en Garmin Connect, «Enviar al dispositivo» (y «Sincronizar» para que llegue ya)."
    : "Se descarga el GPX: ábrelo con Garmin Connect (o impórtalo en connect.garmin.com, Entrenamiento › Recorridos › Importar) y envíalo a tu dispositivo.";
  ay.hidden = false;
  entregar(g.nombre, g.texto, "application/gpx+xml");
}
$("enviar-garmin").onclick = () => {
  if (!D) return;
  const largos = [...new Set(VenBPlan.nombresWaypoints(D).filter(t => t.length > VenBPlan.MAX_GARMIN))];
  $("ayuda-garmin").hidden = true;
  if (!largos.length) { $("nombres-garmin").hidden = true; enviarGarmin(); return; }
  $("lista-nombres-garmin").innerHTML = largos.map(t => `<label class="nombre-garmin"><span>${esc(t)}</span>`
    + `<input type="text" maxlength="${VenBPlan.MAX_GARMIN}" data-original="${esc(t)}" value="${esc(VenBPlan.nombreCorto(t))}"></label>`).join("");
  $("nombres-garmin").hidden = false;
  $("nombres-garmin").scrollIntoView({ block: "nearest", behavior: "smooth" });
};
$("compartir-garmin").onclick = () => {
  const nombres = {};
  $("lista-nombres-garmin").querySelectorAll("input").forEach(c => {
    const o = c.dataset.original;
    nombres[o] = c.value.trim().slice(0, VenBPlan.MAX_GARMIN) || VenBPlan.nombreCorto(o);
  });
  $("nombres-garmin").hidden = true;
  enviarGarmin(nombres);
};
// compartir (4.27): por WhatsApp, un texto con un enlace que abre la ruta en VenB móvil (solo las publicadas en una web:
// una aplicación web no puede adjuntar ficheros en WhatsApp); el archivo .venb.json, con el menú de compartir del teléfono
function enlaceRuta() {
  const r = meta().rutas[rutaId], clave = claveDatos(rutaId, r), u = new URL(DIR_APP);
  if (/^[fmw]-/.test(rutaId) || !/^https?:/.test(clave)) return null;      // archivo, creada en el móvil o recibida de una página
  if (/^u-/.test(rutaId)) u.searchParams.set("url", clave); else u.searchParams.set("ruta", rutaId);
  const s = r && (r.salidaOficial || r.salida);
  if (s) u.searchParams.set("salida", aLocal(new Date(s)));
  if (r && r.media) u.searchParams.set("media", r.media);
  return u.href;
}
function textoCompartir(enlace) {
  const r = meta().rutas[rutaId] || {}, s = r.salidaOficial || r.salida;
  return `🚴 ${D.nombre}\n${kmTxt(D.total_km)} km · +${mTxt(D.total_asc)} m` + (s ? `\nSalida: ${fechaTxt(new Date(s))}` : "")
    + (r.media ? `\nVelocidad media: ${String(r.media).replace(".", ",")} km/h` : "")
    + `\n\nMapa, perfil y horas de paso, también sin cobertura, en VenB móvil:\n${enlace}`;
}
$("compartir-ruta").onclick = () => {
  if (!D) return;
  const enlace = enlaceRuta();
  $("wa-caja").hidden = !enlace; $("wa-no").hidden = !!enlace;
  if (enlace) { const t = textoCompartir(enlace); $("wa-texto").textContent = t; $("wa-abrir").href = "https://wa.me/?text=" + encodeURIComponent(t); }
  $("compartir-dlg").showModal();
};
$("wa-abrir").onclick = () => setTimeout(() => $("compartir-dlg").close(), 300);
$("compartir-archivo").onclick = () => {
  const copia = Object.assign({}, D), r = meta().rutas[rutaId] || {}, s = r.salidaOficial || r.salida;
  if (s) copia.salida = aLocal(new Date(s)) + ":00";      // con la hora de salida y la velocidad elegidas aquí
  if (r.media) copia.velocidades = Object.assign({}, D.velocidades, { factor: (D.velocidades.factor || 1) * r.media / mediaOriginal(D) });
  $("compartir-dlg").close();
  entregar(slug(D.nombre) + ".venb.json", JSON.stringify(copia), "application/json");
};
// un enlace compartido trae la hora de salida y la velocidad de quien lo mandó
function datosEnlace(q) {
  const s = q.get("salida"), v = parseFloat(q.get("media")), d = /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(s || "") ? new Date(s) : null;
  return { salida: d && !isNaN(d) ? d.toISOString() : null, media: v >= 5 && v <= 45 ? Math.round(v * 10) / 10 : null };
}
function abrirCompartida(id, enl) {      // ya estaba en el móvil: no se cambian sus datos sin preguntar
  const m = meta(), r = m.rutas[id];
  const otra = (enl.salida && (!r.salida || +new Date(enl.salida) !== +new Date(r.salidaOficial || r.salida))) || (enl.media && enl.media !== r.media);
  if (otra && confirm(`Ya tienes «${r.nombre}» en el móvil. ¿Usar ${[enl.salida && "la hora de salida (" + fechaTxt(new Date(enl.salida)) + ")", enl.media && "la velocidad (" + String(enl.media).replace(".", ",") + " km/h)"].filter(Boolean).join(" y ")} del enlace?`)) {
    if (enl.salida) { r.salida = enl.salida; delete r.salidaOficial; delete r.empezada; delete r.recalculo; }
    if (enl.media) r.media = enl.media;
    guardarMeta(m);
  }
  abrirRuta(id);
}
$("editar-ruta").onclick = () => { if (!D || !D.movil) return; const d = D, id = rutaId; cerrarHoja(); setTimeout(() => { cerrarRuta(); abrirCarga(d, id); }, 50); };
// contador anónimo (4.10): una instalación la primera vez y una apertura cada vez; sin datos del móvil, sin respuesta visible
(function () {
  if (!navigator.onLine || location.protocol !== "https:") return;
  const url = RUTAS_URL + "contador/contador.php?e=";
  const enviar = e => { try { fetch(url + e, { method: "POST", cache: "no-store", keepalive: true, credentials: "omit" }).catch(() => {}); } catch (x) {} };
  try { if (!localStorage.getItem("venb-instalada")) { localStorage.setItem("venb-instalada", "1"); enviar("instalacion"); } } catch (x) {}
  enviar("apertura");
})();
window.VENB_OK = true;      // index.html avisa si no se llega aquí

// ---------- arranque: ?ruta=carpeta (de esta web), ?recibir=1 (la página de la ruta la manda), ?url=… (web de un
// promotor, páginas anteriores a la 4.02) o ?compartido=1 (archivo compartido)
(async () => {
  const q = new URLSearchParams(location.search);
  const lista = pintarLista();
  if (q.get("recibir")) recibirDeLaPagina(q.get("url"), lista);      // enseguida: la página espera
  await lista;
  const id = q.get("ruta"), url = q.get("url"), enl = datosEnlace(q);
  if (id || url || q.get("compartido") || q.get("recibir")) history.replaceState(null, "", location.pathname);
  if (q.get("recibir")) {
    // ya escuchando
  } else if (q.get("compartido") && SEGURA) {
    try {
      const c = await caches.open("venb-compartido"), r = await c.match("compartido.json");
      if (r) {
        const t = await r.text(), nombre = decodeURIComponent(r.headers.get("X-Nombre") || "") || "El archivo compartido";
        await c.delete("compartido.json");
        desdeTexto(t, nombre);
      }
    } catch (e) {}
  } else if (url) {
    let u = null;
    try { u = new URL(url); } catch (e) {}
    if (u && /^https?:$/.test(u.protocol)) {
      if (!/\.json$/i.test(u.pathname)) u = new URL("ruta.json", u.href.endsWith("/") ? u.href : u.href + "/");
      const rid = "u-" + slug(u.pathname.split("/").slice(-2, -1)[0] || u.hostname) + "-" + hash(u.href);
      if (meta().rutas[rid]) abrirCompartida(rid, enl); else proponerGuardar({ id: rid, url: u.href, ...enl });
    }
  } else if (id) {
    if (meta().rutas[id]) abrirCompartida(id, enl); else proponerGuardar({ id, url: urlDatos(id), otra: PROPUESTAS + encodeURIComponent(id) + "/ruta.json", ...enl });
  }
})();
