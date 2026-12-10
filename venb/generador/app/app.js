// VenB móvil: rutas de VenB guardadas en el móvil (datos y mapa a lo largo del track) y «Dónde estoy» a demanda.
// Todo se calcula en el móvil: la posición no se envía a ningún sitio.
// Las rutas llegan de cuatro formas: de esta misma web (?ruta=<carpeta>), de la página de la ruta en cualquier web, que
// abre la aplicación con ?recibir=1 y le pasa la ruta con postMessage (desde la 4.02), de un archivo .venb.json (botón
// «Añadir una ruta» o «Compartir» en Android) o, en páginas anteriores a la 4.02, de la web de un promotor
// (?url=<…/ruta.json>, que debe permitir la lectura desde aquí con un .htaccess).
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
  ign_mtn: { url: "https://tms-mapa-raster.ign.es/1.0.0/mapa-raster/{z}/{x}/{y}.jpeg", tms: true, max: 17, atrib: "© IGN España (CC BY 4.0)" },
  topo: { url: "https://a.tile.opentopomap.org/{z}/{x}/{y}.png", tms: false, max: 17, atrib: "© OpenStreetMap, OpenTopoMap (CC BY-SA)" },
};
// ortofoto (4.06): solo con cobertura, en directo y solo lo que se ve; no se guarda con la ruta (pesaría decenas de MB).
// sw.js guarda las últimas teselas vistas (MAX_ORTO) para cortes breves y borra las más antiguas. PNOA: solo España.
const ORTO = { url: "https://tms-pnoa-ma.idee.es/1.0.0/pnoa-ma/{z}/{x}/{y}.jpeg", tms: true, max: 19, atrib: "Ortofoto PNOA © IGN España (CC BY 4.0)" };
const FONDO = "venb-fondo";            // "orto" o "mapa": lo último que eligió el usuario
const ANDROID = /Android/i.test(navigator.userAgent), IOS = /iPhone|iPad|iPod/.test(navigator.userAgent);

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
$("instalar").onclick = async () => { if (!aviso_instalar) return; aviso_instalar.prompt(); await aviso_instalar.userChoice; aviso_instalar = null; $("instalar").hidden = true; };
if (IOS && !navigator.standalone) $("ios").hidden = false;
$("ver-acerca").onclick = e => { e.preventDefault(); $("acerca").showModal(); };

// ---------- lista de rutas
// de dónde es una ruta sin promotor: su web (si no es esta) o «archivo»
function origen(id, r) {
  if (r.web) return " · " + esc(r.web);
  if (id.startsWith("f-")) return " · archivo";
  if (id.startsWith("m-")) return " · creada en el móvil";
  try { const h = new URL(r.datos || "", location.href).hostname; return h && h !== location.hostname ? " · " + esc(h.replace(/^www\./, "")) : ""; } catch (e) { return ""; }
}

async function pintarLista() {
  const m = meta(), ids = Object.keys(m.rutas).sort((a, b) => (m.rutas[b].guardada || 0) - (m.rutas[a].guardada || 0));
  const ul = $("mis-rutas");
  ul.innerHTML = "";
  const viejas = [];
  for (const id of ids) {
    const r = m.rutas[id];
    const li = document.createElement("li");
    li.innerHTML = (r.promotor && r.promotor.logo ? `<img class="promotor" src="${esc(r.promotor.logo)}" alt="">` : "")
      + `<div class="info"><b>${esc(r.nombre)}</b><span class="suave">${kmTxt(r.km)} km · +${mTxt(r.desnivel || 0)} m · ${mb(r.bytes || 0)}`
      + (r.promotor && r.promotor.nombre ? ` · ${esc(r.promotor.nombre)}` : origen(id, r)) + `</span>`
      + (r.faltan ? `<span class="falta">Faltan ${r.faltan} imágenes del mapa. <button type="button" class="enlace completar">Completar ahora</button></span>` : "") + `</div>`
      + `<div class="acciones"><button type="button" class="boton principal">Abrir</button><button type="button" class="boton discreto">Borrar</button></div>`;
    const [abrir, borrar] = li.querySelectorAll("button");
    abrir.onclick = () => abrirRuta(id);
    const comp = li.querySelector(".completar");
    if (comp) comp.onclick = () => completar(id);
    borrar.onclick = async () => { if (confirm(`¿Borrar «${r.nombre}» del móvil (datos y mapa, ${mb(r.bytes || 0)})?`)) { await borrarRuta(id); pintarLista(); } };
    ul.appendChild(li);
    if (r.salida && Date.now() - new Date(r.salida) > DIAS_LIMPIEZA * 864e5) viejas.push(id);
  }
  $("sin-rutas").hidden = ids.length > 0;
  $("borrar-todo").hidden = ids.length === 0;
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

async function pintarPublicadas(m) {
  let lista = [];
  try { lista = await (await fetch(RUTAS_URL + "rutas.json", { cache: "no-cache" })).json(); } catch (e) { return; }
  const nuevas = (Array.isArray(lista) ? lista : []).filter(r => r && r.carpeta && !m.rutas[r.carpeta]);
  $("titulo-publicadas").hidden = !nuevas.length;
  const ul = $("publicadas");
  ul.innerHTML = "";
  for (const r of nuevas) {
    const li = document.createElement("li");
    li.innerHTML = `<div class="info"><b>${esc(r.nombre)}</b><span class="suave">${kmTxt(+r.km || 0)} km · +${mTxt(+r.desnivel || 0)} m</span></div>`
      + `<div class="acciones"><button type="button" class="boton">Guardar</button></div>`;
    li.querySelector("button").onclick = () => proponerGuardar({ id: r.carpeta, url: urlDatos(r.carpeta) });
    ul.appendChild(li);
  }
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
  if (/^\s*</.test(texto)) { abrirCarga(); cargarGPX(texto, nombre || "track.gpx"); return; }      // un track (4.1)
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
      let r = await fetch(fuente.url, { cache: "no-cache" });
      // una ruta de la carpeta de propuestas abierta con «Llevar en el móvil» de su página (?ruta=carpeta)
      if (r.status === 404 && fuente.otra) { r = await fetch(fuente.otra, { cache: "no-cache" }); if (r.ok) fuente.url = fuente.otra; }
      if (!r.ok) throw { http: r.status };
      D = await r.json();
      if (!rutaValida(D)) throw { formato: true };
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
  // la infografía de VenB de escritorio (PDF junto a ruta.json), para verla también sin conexión (4.10)
  if (D.infografia && /^https?:/.test(clave)) {
    try { const u = new URL(D.infografia, clave).href, r = await fetch(u, { cache: "no-cache" }); if (r.ok) await (await caches.open(CACHE_DATOS)).put(u, r); } catch (e) {}
  }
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
                  bytes, teselas: urls.length - fallos, faltan: fallos, zmax, salida: conSalida ? D.salida : null, datos: clave,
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
function calcular(D, salida) {
  const V = D.velocidades, total = D.total_km, n = D.puntos.length;
  const velBase = p => { const t = V.tramos; for (let i = 0; i < t.length; i++) if (p < t[i][0] || (i === t.length - 1 && p <= t[i][0])) return t[i][1]; return V.resto; };
  const fatiga = f => 1 - Math.min(Math.floor(f / (V.fatiga_cada || 1) + 1e-6) * V.fatiga_pct, V.fatiga_max_pct) / 100;
  let ant = null;
  return D.puntos.map((p, i) => {
    const r = Object.assign({}, p);
    if (!ant) { r.llegada = r.salida = salida; r.parada = 0; }
    else {
      const v = velBase(p.pendiente) * fatiga(p.km / total) * (V.factor || 1);
      r.llegada = new Date(ant.salida.getTime() + p.km_tramo / v * 3600e3);
      const par = p.parada === null ? ((p.control && i < n - 1) ? D.parada_defecto : 0) : p.parada;
      r.parada = par; r.salida = new Date(r.llegada.getTime() + par * 60e3);
    }
    r.cierre = p.cierre_hoja ? new Date(p.cierre_hoja) : p.cierre_h != null ? new Date(salida.getTime() + p.cierre_h * 3600e3)
      : new Date(salida.getTime() + p.km / total * D.limite_h * 3600e3);
    ant = r; return r;
  });
}
// momento previsto (según el plan) en un km cualquiera
function horaEnKm(res, km) {
  let i = 1; while (i < res.length - 1 && res[i].km < km) i++;
  const a = res[i - 1], b = res[i], f = Math.max(0, Math.min(1, (km - a.km) / Math.max(b.km - a.km, 1e-9)));
  return new Date(a.salida.getTime() + f * (b.llegada - a.salida));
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
  D = await r.json(); rutaId = id; ultimo = null; libre = false; vista = null; marcaKm = null; if (marca && mapa) mapa.removeLayer(marca);
  ultimoKm = rm && rm.ultimoKm != null && Date.now() - (rm.ultimoT || 0) < 12 * 3600e3 ? rm.ultimoKm : null;
  prepararPerfil();
  $("pantalla-lista").hidden = true; $("pie").hidden = true; $("pantalla-ruta").hidden = false; $("hoja").hidden = true;
  if (apilar) history.pushState({ ruta: id }, "", "?ruta=" + encodeURIComponent(id));
  ponerSalida(rm && rm.salida ? aLocal(new Date(rm.salida)) : "");
  $("seg-nombre").textContent = D.nombre;
  const logo = D.promotor && D.promotor.logo;
  $("seg-logo").hidden = !logo; if (logo) $("seg-logo").src = logo;
  if (!mapa) {
    mapa = L.map("mapa", { zoomSnap: 0.25, attributionControl: true });
    capasRuta = L.layerGroup().addTo(mapa);
    capaTiempo = L.layerGroup().addTo(mapa);
    mapa.on("zoomend", aclararTiempo);
    mapa.on("dragstart", () => { libre = true; });
  }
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
  pintarSeguimiento(); pintarPlan(); pintarInfoRuta(); tiempoAlAbrir();
  setTimeout(() => { mapa.invalidateSize(); mapa.fitBounds(L.latLngBounds(trazo), { padding: [24, 24] }); dibujarPerfil(); pintarTiempo(); }, 50);
}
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
window.addEventListener("online", () => { if (D && localStorage.getItem(FONDO) === "orto") ponerFondo(true, true); });

function cerrarRuta() {
  pararSeguir(); quiereSeguir = false;
  $("pantalla-ruta").hidden = true; $("pantalla-lista").hidden = false; $("pie").hidden = false;
  D = null; rutaId = null; pintarLista();
}
$("volver").onclick = () => { if (history.state && history.state.ruta) history.go(history.state.hoja ? -2 : -1); else cerrarRuta(); };
window.addEventListener("popstate", e => {
  const s = e.state || {};
  if (s.ruta && s.ruta === rutaId) { $("hoja").hidden = !s.hoja; if (s.hoja) pintarPlan(); return; }
  if (s.carga) return;
  if (!$("pantalla-carga").hidden) cerrarCarga();
  if (s.ruta) abrirRuta(s.ruta, false); else if (D) cerrarRuta();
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
$("salida").onchange = () => {
  const m = meta(); if (!m.rutas[rutaId]) return;
  m.rutas[rutaId].salida = $("salida").value ? new Date($("salida").value).toISOString() : null; guardarMeta(m);
  if (ultimo) ubicar(ultimo.pos, true); else pintarPlan();
  dibujarPerfil(); pintarInfoRuta();
};
// en la hoja del plan: el firme y los tramos de noche (4.10)
function pintarInfoRuta() {
  if (!D) return;
  const out = [], pp = pasoPrevisto();
  if (pp) {
    const ns = nochesRuta(pp);
    if (ns.length) out.push("🌙 De noche (sombreado en el perfil): " + ns.map(([a, b]) => `km ${kmTxt(a)}–${kmTxt(b)} (${hhmm(pp.hora(a))}–${hhmm(pp.hora(b))})`).join(", ") + ".");
    else out.push("☀️ Toda la ruta de día.");
  }
  if (D.firme && D.firme.km) {
    const k = D.firme.km, n = v => Math.round(v || 0);
    out.push(`Firme: asfalto ${n(k.asfalto)} km · tierra ${n(k.tierra)} km (en el mapa, la tierra con bordes marrones y el asfalto con línea discontinua blanca)` + (k["?"] >= 0.5 ? ` · sin dato ${n(k["?"])} km` : "")
      + ". La información del firme sale de OpenStreetMap y puede estar incompleta.");
  }
  $("ruta-info").innerHTML = out.map(t => esc(t)).join("<br>");
}
window.addEventListener("resize", () => { if (D) dibujarPerfil(); });

// hoja del plan: solo con el botón; se cierra con ✕, el botón o «atrás»
function abrirHoja() { pintarPlan(); $("hoja").hidden = false; history.pushState({ ruta: rutaId, hoja: true }, "", location.href); }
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
const horario = () => ({ salida: (meta().rutas[rutaId] || {}).salida ? new Date(meta().rutas[rutaId].salida) : null,
  conLimite: !D.ficha && (!D.horario || D.horario.limite !== false) && !(D.horario && D.horario.objetivo) && !D.puerto });

function ubicar(pos, recalcular) {
  if (!D) return;
  const lat = pos.coords.latitude, lon = pos.coords.longitude, ahora = recalcular && ultimo ? ultimo.ahora : new Date();
  const { salida } = horario();
  const { min, candidatos } = enTrack(lat, lon);
  const res = calcular(D, salida || ahora);
  const { c, dudosa } = elegirPasada(candidatos, salida, res, ahora);
  ultimoKm = c.km; ultimo = { pos, ahora, min, km: c.km, res, pasos: candidatos.map(x => x.km) };
  const m = meta(); if (m.rutas[rutaId]) { m.rutas[rutaId].ultimoKm = c.km; m.rutas[rutaId].ultimoT = Date.now(); guardarMeta(m); }
  if (yo) capasRuta.removeLayer(yo);
  yo = L.marker([lat, lon], { icon: L.divIcon({ className: "yo" + (marcaKm != null ? " parpadea" : ""), iconSize: [22, 22] }), zIndexOffset: 2000 }).addTo(capasRuta);
  if (!libre) mapa.setView([lat, lon], Math.max(mapa.getZoom(), 14));
  dibujarPerfil(); pintarSeguimiento(); pintarPlan();
  if (dudosa && min <= 500) preguntarPasada();
}

// Tramos de ida y vuelta (4.06): la ruta pasa varias veces por aquí. Orden:
// 1) lo que eligió el usuario hace poco (sigue en esa pasada mientras avance por ella);
// 2) el registro anterior, solo si es evidente: ya se pasó por alguna de ellas → la siguiente;
// 3) la hora del plan, si separa claramente las pasadas (30 min o más);
// 4) si no, se pregunta (y la elección se recuerda). En la hoja del plan, siempre se puede cambiar.
// No sirve el sentido de la marcha: se consulta parado y sin «Seguirme».
const ELECCION_MS = 3 * 3600e3, SEPARA_MIN = 30;
function elegirPasada(cands, salida, res, ahora) {
  if (cands.length < 2) return { c: cands[0], dudosa: false };
  const rm = meta().rutas[rutaId] || {}, el = rm.pasada;
  if (el && Date.now() - el.t < ELECCION_MS) {
    const sigue = cands.filter(x => x.km >= el.km - 0.5 && x.km <= el.km + 8);
    if (sigue.length) return { c: sigue[0], dudosa: false };
  }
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
  const m = meta(); if (m.rutas[rutaId]) { m.rutas[rutaId].pasada = { km, t: Date.now() }; guardarMeta(m); }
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
    x.onclick = () => { $("pasada-dlg").close(); cambiarPasada(km); }; b.appendChild(x);
  }
  if (!$("pasada-dlg").open) $("pasada-dlg").showModal();
}

// botón y hoja del plan: retraso, próximo punto, cierre y margen, final, hora de salida
function pintarPlan() {
  const b = $("plan");
  const { salida, conLimite } = horario();
  $("lbl-salida").hidden = false;
  if (!ultimo) {
    b.className = "neutro"; b.textContent = "⏱ Plan";
    $("hoja-texto").innerHTML = `<p class="grande">Plan</p><p>Pulsa <b>📍 Dónde estoy</b> para ver en qué punto del plan vas.</p>`
      + (salida ? `<p class="suave">Salida: ${fechaTxt(salida)}</p>` : `<p class="suave">Pon la <b>hora de salida</b> (abajo) para saber si vas adelantado o retrasado.</p>`);
    return;
  }
  const { ahora, min, km, res, pos } = ultimo;
  const previsto = horaEnKm(res, km), delta = (ahora - previsto) / 60e3;      // >0: retraso
  const llegaA = p => new Date(ahora.getTime() + (p.llegada - previsto));       // al ritmo del plan desde aquí
  const sig = res.find(p => p.km > km + 0.05), fin = res[res.length - 1];
  const ctrl = conLimite && salida ? res.find(p => p.control && p.km > km + 0.05) : null;
  const margen = ctrl ? (ctrl.cierre - llegaA(ctrl)) / 60e3 : null;
  let h = "";
  if (min > 60) h += `<p class="${min > 500 ? "mal" : "suave"}">Estás a ${min < 1000 ? Math.round(min) + " m" : kmTxt(min / 1000) + " km"} del track.</p>`;
  if (salida && Math.abs(ahora - salida) > 2 * 864e5)
    h += `<p class="suave">La hora de salida guardada es del <b>${fechaTxt(salida)}</b>. Si sales otro día, cámbiala abajo.</p>`;
  if (min <= 500 && ultimo.pasos && ultimo.pasos.length > 1)
    h += `<p class="suave">La ruta pasa ${ultimo.pasos.length === 2 ? "dos" : ultimo.pasos.length} veces por aquí: se toma el <b>km ${kmTxt(km)}</b>. ¿No es esa? Toca la tuya:</p><p class="pasadas">`
      + ultimo.pasos.filter(x => Math.abs(x - km) > 0.05).map(x => `<button type="button" class="boton discreto" data-pasada="${x}">${textoPasada(x)}</button>`).join(" ") + "</p>";
  if (min > 500) {        // lejos del track: el adelanto o el retraso no tienen sentido (se medirían en el punto más cercano)
    h += `<p>El adelanto o el retraso sobre el plan se calculan cuando estés en la ruta.</p>`;
    b.className = "neutro"; b.textContent = "⏱ Plan";
    $("hoja-texto").innerHTML = h;
    return;
  }
  if (salida) {
    const txt = Math.abs(delta) < 2 ? "Vas justo como el plan" : delta < 0 ? `${dur(-delta)} de adelanto` : `${dur(delta)} de retraso`;
    const malo = margen != null ? margen < -TOLERANCIA : delta > TOLERANCIA;
    h += `<p class="grande ${malo ? "mal" : "bien"}">${txt}</p>`;
    b.className = malo ? "mal" : "bien";
    b.textContent = "⏱ " + (Math.abs(delta) < 2 ? "En plan" : (delta < 0 ? "−" : "+") + dur(Math.abs(delta)));
  } else {
    h += `<p class="grande">km ${kmTxt(km)}</p><p class="suave">Pon la <b>hora de salida</b> (abajo) para saber si vas adelantado o retrasado.</p>`;
    b.className = "neutro"; b.textContent = "⏱ Plan";
  }
  h += "<table>";
  if (sig) h += `<tr><td>Próximo: ${sig.tipo && ICONOS[sig.tipo] ? ICONOS[sig.tipo] + " " : ""}${esc((sig.control ? sig.control + " " : "") + sig.nombre)}<br><span class="suave">en ${kmTxt(sig.km - km)} km</span></td>`
    + (salida ? `<td>${hhmm(llegaA(sig))}<br><span class="suave">(en ${dur((llegaA(sig) - ahora) / 60e3)} h)</span></td></tr>` : `<td>${dur((sig.llegada - previsto) / 60e3)} h</td></tr>`);
  if (ctrl) h += `<tr><td>Cierre de ${esc(ctrl.control + " " + ctrl.nombre)}: ${hhmm(ctrl.cierre)}</td><td class="${margen < -TOLERANCIA ? "mal" : "bien"}">margen ${dur(margen, true)} h</td></tr>`;
  if (sig !== fin) h += `<tr><td>Final (${kmTxt(Math.max(0, D.total_km - km))} km)</td><td>${salida ? hhmm(llegaA(fin)) : dur((fin.llegada - previsto) / 60e3) + " h"}</td></tr>`;
  h += `</table><p class="suave">Posición: ±${Math.round(pos.coords.accuracy)} m · ${hhmm(ahora)}</p>`;
  $("hoja-texto").innerHTML = h;
  $("hoja-texto").querySelectorAll("[data-pasada]").forEach(x => { x.onclick = () => cambiarPasada(+x.dataset.pasada); });
}

function errorPos(e) {
  if (e && e.code === 1) { pararSeguir(); quiereSeguir = false; $("seguirme").checked = false; }
  const t = { 1: "Sin permiso para usar la ubicación.", 2: "No hay señal de GPS (¿ubicación desactivada en el móvil?).",
              3: "El GPS tarda demasiado: inténtalo de nuevo al aire libre." }[e && e.code] || "No se ha podido obtener la posición.";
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
// Solo se acepta lo que manda esa ventana y si es una ruta válida; los datos de una ruta no son secretos.
function recibirDeLaPagina() {
  const madre = window.opener;
  if (!madre) {
    avisar($("aviso"), "No ha llegado ninguna ruta: vuelve a la página de la ruta y pulsa otra vez «Abrir en VenB móvil». Si sigue sin llegar, usa allí «Descarga el archivo de la ruta» y aquí «＋ Añadir una ruta».", "mal");
    return;
  }
  let hecho = false;
  window.addEventListener("message", e => {
    if (hecho || e.source !== madre || !e.data || e.data.tipo !== "venb-datos-ruta" || e.data.version !== 1) return;
    const D = e.data.datos;
    if (!rutaValida(D)) return;
    hecho = true;
    try { madre.postMessage({ tipo: "venb-app", version: 1, estado: "recibida" }, e.origin); } catch (err) {}
    let web = ""; try { web = new URL(e.origin).hostname.replace(/^www\./, ""); } catch (err) {}
    const id = "w-" + slug(D.nombre) + "-" + hash(e.origin + "|" + D.nombre);
    proponerGuardar({ id, D, web, clave: new URL("web/" + id + ".json", location.href).href });
  });
  const lista = () => { try { madre.postMessage({ tipo: "venb-app", version: 1, estado: "lista" }, "*"); } catch (e) {} };
  lista();
  const t = setInterval(() => { if (hecho) clearInterval(t); else lista(); }, 1000);
  setTimeout(() => clearInterval(t), 60000);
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
  const res = calcular(D, salida);
  if (ultimo && ultimo.min <= 500 && Date.now() - ultimo.ahora < 30 * 60e3) {
    const dif = ultimo.ahora - horaEnKm(res, ultimo.km);
    return { hora: km => new Date(horaEnKm(res, km).getTime() + dif), desde: ultimo.km };
  }
  return { hora: km => horaEnKm(res, km), desde: 0 };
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
async function tiempoAlAbrir() {
  const id = rutaId, g = tiempos()[id], pp = pasoPrevisto();
  if (!pp || !navigator.onLine || (g && Date.now() - g.hora < 3600e3)) return;
  const pts = puntosTiempo(pp);
  if (VenBTiempo.impedimento(pts)) return;
  try { const prev = await VenBTiempo.consultar(pts); if (rutaId === id) { guardarTiempo(id, prev); pintarTiempo(); } } catch (e) {}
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
function enTrazo(km) { const t = D.trazo; let i = 0; while (i < t.length - 1 && t[i + 1][2] <= km) i++; return t[i]; }
function kmsTiempo() {
  const pts = [...new Set(D.puntos.map(p => +p.km).filter(k => k >= 0 && k <= D.total_km))].sort((a, b) => a - b);
  const anclas = [...new Set([0, ...pts, D.total_km])].sort((a, b) => a - b), kms = [...pts];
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
    m.html = html; m.ancho = 104 + (html.includes("💧") ? 42 : 0);      // ancho aproximado del rótulo, en px
    rotulosTiempo.push(m);
  });
  aclararTiempo();
}
// cada rótulo prueba cuatro sitios alrededor de su punto (arriba a la derecha, arriba a la izquierda, abajo…) y se queda en
// el primero que no pise un punto de la ruta ni otro rótulo; si no cabe en ninguno, no se pone (al acercar el mapa, sí)
function aclararTiempo() {
  if (!capaTiempo || !rotulosTiempo.length) return;
  capaTiempo.clearLayers();
  const choca = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  const ocupado = D.puntos.map(p => { const q = mapa.latLngToLayerPoint([p.lat, p.lon]); return [q.x - 15, q.y - 15, q.x + 15, q.y + 15]; });
  rotulosTiempo.forEach(m => {
    const p = mapa.latLngToLayerPoint(m.getLatLng()), w = m.ancho, h = 26;
    for (const [ax, ay] of [[-8, h + 16], [w + 8, h + 16], [-8, -18], [w + 8, -18]]) {
      const caja = [p.x - ax, p.y - ay, p.x - ax + w, p.y - ay + h];
      if (ocupado.some(o => choca(caja, o))) continue;
      m.setIcon(L.divIcon({ className: "rotulo-tiempo", html: m.html, iconSize: null, iconAnchor: [ax, ay] }));
      capaTiempo.addLayer(m); ocupado.push(caja);
      return;
    }
  });
}
async function verTiempo() {
  const out = $("tiempo-res"), guardada = tiempos()[rutaId];
  $("tiempo-dlg").showModal();
  const vieja = motivo => guardada
    ? VenBTiempo.html(guardada, { antiguedad: `${motivo} Es la previsión consultada hace ${hace(guardada.hora)}.` })
    : `<p class="tiempo-aviso">${motivo}</p>`;
  const pp = pasoPrevisto();
  $("tiempo-pdf").hidden = !puedeTiempoPdf();
  if (!pp) { out.innerHTML = vieja("Pon la hora de salida (en ⏱ Plan, abajo) para saber a qué hora pasarás por cada punto."); return; }
  const desde = pp.desde, pts = puntosTiempo(pp);
  const imp = VenBTiempo.impedimento(pts);
  if (imp) { out.innerHTML = vieja(imp); return; }
  if (!navigator.onLine) { out.innerHTML = vieja("Sin conexión."); return; }
  out.innerHTML = '<p class="suave">Consultando la previsión…</p>';
  try {
    const prev = await VenBTiempo.consultar(pts);
    guardarTiempo(rutaId, prev); pintarTiempo();
    out.innerHTML = (desde ? `<p class="suave">Desde donde estás (km ${kmTxt(desde)}), con tu adelanto o retraso sobre el plan.</p>` : "") + VenBTiempo.html(prev);
  } catch (e) { out.innerHTML = vieja("No se ha podido consultar la previsión (mala cobertura)."); }
}
$("ver-tiempo").onclick = verTiempo;

// PDF del tiempo (4.10): el documento del tiempo de VenB de escritorio, con un punto cada 2-5 km; solo con hora de salida
// y dentro del alcance de la previsión (unos 16 días). Con cobertura consulta de nuevo; sin ella, usa la última guardada
function puedeTiempoPdf() {
  const pp = pasoPrevisto();
  return !!pp && !VenBTiempo.impedimento(VenBTiempo.puntos(D.track, D.total_km, pp.hora, { min: 2, max: 60 }));
}
$("tiempo-pdf").onclick = async () => {
  const { salida } = horario(), res = calcular(D, salida), hora = km => horaEnKm(res, km);
  const pts = VenBTiempo.puntos(D.track, D.total_km, hora, { min: 2, max: 60 });
  let prev = null;
  if (navigator.onLine) {
    $("tiempo-pdf").textContent = "Consultando…";
    try { prev = await VenBTiempo.consultar(pts); } catch (e) {}
    $("tiempo-pdf").textContent = "🖨 PDF del tiempo";
  }
  prev = prev || tiempos()[rutaId];
  if (!prev) { alert("Sin conexión y sin previsión guardada: inténtalo con cobertura."); return; }
  // de fondo, las teselas del mapa que guardó la ruta (los zooms de teselas())
  const c = CAPAS[D.base] ? CAPAS[D.base] : CAPAS.topo, fondo = { url: c.url, tms: c.tms, atrib: c.atrib, zooms: D.total_km > 400 ? [10, 11, 12, 13] : [11, 12, 13, 14] };
  VenBImprimir.imprimir(VenBImprimir.tiempo(D, prev, hora, VenBTiempo.noches(D.track, D.total_km, hora), fondo), "Tiempo - " + D.nombre);
};
// infografía (4.10): la de VenB de escritorio (el PDF que trae la ruta, guardado en el móvil) o, en las rutas creadas en el
// móvil, una sencilla sin mapa para imprimir
$("infografia-pdf").onclick = async () => {
  const rm = meta().rutas[rutaId], clave = claveDatos(rutaId, rm);
  if (D.infografia && /^https?:/.test(clave)) {
    const u = new URL(D.infografia, clave).href;
    let r = null;
    try { r = await (await caches.open(CACHE_DATOS)).match(u); } catch (e) {}
    if (r) {
      const b = await r.blob(), url = URL.createObjectURL(new Blob([b], { type: "application/pdf" }));
      if (!window.open(url, "_blank")) entregar(D.infografia, b, "application/pdf");
      return;
    }
    if (navigator.onLine) { window.open(u, "_blank", "noopener"); return; }
  }
  infografiaSencilla();
};
function infografiaSencilla() {
  const { salida, conLimite } = horario(), s0 = salida || new Date(2000, 0, 1, 0, 0), res = calcular(D, s0);
  const ns = salida ? VenBTiempo.noches(D.track, D.total_km, km => horaEnKm(res, km)) : [];
  VenBImprimir.imprimir(VenBImprimir.infografia(D, res, !!salida, conLimite && !!salida, ns, ICONOS), "Infografía - " + D.nombre);
};

// «← Web»: vuelve a la web desde la que se abrió la aplicación (se recuerda en la pestaña); si no se sabe, vivirenbici.es
(() => {
  try {
    const ref = document.referrer ? new URL(document.referrer) : null;
    const propia = ref && ref.origin === location.origin && ref.pathname.startsWith(location.pathname.replace(/[^/]*$/, ""));
    if (ref && /^https?:$/.test(ref.protocol) && !propia) sessionStorage.setItem("venb-volver", ref.href);
    const v = sessionStorage.getItem("venb-volver");
    if (v) $("volver-web").href = v;
  } catch (e) {}
})();
// ---------- 4.1: fila de botones, eventos y propuestas, y «Cargar tu propio track»
const durHM = min => { min = Math.max(0, Math.round(min)); return `${Math.floor(min / 60)}h${String(min % 60).padStart(2, "0")}m`; };
const irA = id => { const el = $(id); if (el && !el.hidden) el.scrollIntoView({ behavior: "smooth", block: "start" }); };
$("ir-mis").onclick = () => irA("mis-rutas-titulo");
$("ir-propuestas").onclick = () => {
  if (!$("titulo-propuestas").hidden) irA("titulo-propuestas");
  else if (!$("titulo-publicadas").hidden) irA("titulo-publicadas");
  else avisar($("aviso"), navigator.onLine ? "Ahora no hay rutas propuestas." : "Sin conexión no se pueden ver las rutas propuestas.", "");
};
$("ir-cargar").onclick = () => abrirCarga();

// Eventos y propuestas: las carpetas de rutas/propuestas/ del blog, que lista propuestas/listado.php (los eventos por
// fecha, después las rutas sin fecha). Cada fila: nombre y datos, «Ver» (su página), «Guardar» y su vídeo si lo trae.
const PROPUESTAS = RUTAS_URL + "propuestas/";
async function pintarPropuestas(m) {
  let lista = [];
  try { const r = await fetch(PROPUESTAS + "listado.php", { cache: "no-cache" }); if (r.ok) lista = await r.json(); } catch (e) { return; }
  const ayer = Date.now() - 864e5;
  lista = (Array.isArray(lista) ? lista : []).filter(r => r && r.carpeta && r.nombre && !(r.salida && new Date(r.salida) < ayer));
  lista.sort((a, b) => (a.salida ? 0 : 1) - (b.salida ? 0 : 1) || (a.salida ? new Date(a.salida) - new Date(b.salida) : a.nombre.localeCompare(b.nombre, "es")));
  $("titulo-propuestas").hidden = !lista.length;
  const ul = $("propuestas"); ul.innerHTML = "";
  for (const r of lista) {
    // el mismo id que «Llevar en el móvil» de su página (?ruta=carpeta): una sola entrada en Mis rutas (4.10; antes, "p-"…)
    const base = PROPUESTAS + encodeURIComponent(r.carpeta) + "/", id = m.rutas["p-" + r.carpeta] ? "p-" + r.carpeta : r.carpeta, ya = !!m.rutas[id];
    const li = document.createElement("li");
    li.className = "propuesta";
    li.innerHTML = (r.logo ? `<img class="promotor" src="${esc(r.logo)}" alt="${esc(r.promotor || "")}">` : "") + `<div class="info"><b>${esc(r.nombre)}</b>`
      + (r.salida ? `<span class="fecha">📅 ${fechaTxt(new Date(r.salida))}</span>` : "")
      + `<span class="suave">${kmTxt(+r.km || 0)} km · +${mTxt(+r.desnivel || 0)} m</span>`
      + `<span class="acciones-fila">${r.pagina ? `<a class="boton discreto" href="${base}" target="_blank" rel="noopener">Ver</a>` : ""}`
      + `<button type="button" class="boton${ya ? "" : " principal"}">${ya ? "Abrir" : "Guardar"}</button></span></div>`
      + (r.video ? `<video src="${base + encodeURIComponent(r.video)}" autoplay muted loop playsinline preload="metadata"></video>` : "");
    li.querySelector("button").onclick = () => ya ? abrirRuta(id) : proponerGuardar({ id, url: base + "ruta.json" });
    ul.appendChild(li);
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
    ponerDatos({ nombre, salida: "", modalidad: dist ? "brm" : "libre", distancia: dist || VenBPlan.distanciaNominal(T.total_km) || 200,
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
  $("c-media").value = P.media || 20;
  const o = +P.objetivo_h || 0; $("c-obj-h").value = o ? Math.floor(o) : ""; $("c-obj-m").value = o ? Math.round((o % 1) * 60) : "";
  $("c-parada").value = P.parada ?? 10;
  $("c-datos").hidden = $("c-puntos-caja").hidden = false;
  verModalidad(); pintarPuntosCarga(); resumenCarga();
}
function leerDatos() {
  const oh = (+$("c-obj-h").value || 0) + (+$("c-obj-m").value || 0) / 60;
  return { nombre: $("c-nombre").value.trim(), salida: leerFecha(CF), modalidad: $("c-modalidad").value, distancia: +$("c-distancia").value,
    ritmo: $("c-ritmo").value, media: +String($("c-media").value).replace(",", ".") || 20, objetivo_h: oh || null,
    parada: +$("c-parada").value || 0, hoja: C && C.hoja,
    puntos: C.puntos.filter(p => isFinite(p.km) && p.km >= 0 && String(p.nombre || "").trim()).map(p => Object.assign({}, p, { nombre: String(p.nombre).trim() })) };
}
function verModalidad() {
  $("c-dist-caja").hidden = $("c-modalidad").value !== "brm";
  const obj = $("c-ritmo").value === "objetivo";
  $("c-media-caja").hidden = obj; $("c-obj-caja").hidden = !obj;
}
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
    const avisos = VenBPlan.ajustarKm(C.T, pts);
    pts.forEach(p => { p.km = +p.km.toFixed(2); });
    C.puntos = pts; C.hoja = f.name; C.avisos = avisos;
    const nc = pts.filter(p => p.control).length;
    $("c-hoja-info").innerHTML = `<b>${esc(f.name)}</b>: ${pts.length} puntos${nc ? `, ${nc} controles` : ""}.` + avisos.map(a => `<br><span class="suave">${esc(a)}</span>`).join("");
    $("c-quitar-hoja").hidden = false;
    if (pts.some(p => p.cierre) && $("c-modalidad").value === "libre") $("c-hoja-info").innerHTML += `<br><span class="suave">La hoja trae horas de cierre: se usan en la ruta libre.</span>`;
    pintarPuntosCarga(); resumenCarga();
  } catch (err) { $("c-hoja-info").innerHTML = `<span class="mal">No se ha podido leer la hoja: ${esc(err.message || err)}.</span>`; }
};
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
    const P = leerDatos(), r = VenBPlan.construir(C.T, P), D = r.D;
    const fin = (r.mov + r.paradas) * 60;
    let h = `<b>${kmTxt(D.total_km)} km · +${mTxt(D.total_asc)} m · ${D.puntos.length} puntos</b><br>`
      + `Tiempo previsto: <b>${durHM(fin)}</b> (${durHM(r.mov * 60)} en movimiento a ${kmTxt(D.total_km / r.mov)} km/h${r.paradas ? ` + ${durHM(r.paradas * 60)} de paradas` : ""})`;
    if (P.salida) h += `<br>Llegada prevista: <b>${fechaTxt(new Date(new Date(P.salida).getTime() + fin * 60e3))}</b>`;
    if (P.modalidad === "brm") h += `<br>Tiempo límite del BRM ${P.distancia}: ${durHM(VenBPlan.limiteOficial(P.distancia) * 60)}`;
    const descartados = C.puntos.length - P.puntos.length;
    if (descartados) r.avisos.push(`${descartados === 1 ? "Un punto sin" : descartados + " puntos sin"} km o sin nombre: no se incluye${descartados === 1 ? "" : "n"}.`);
    h += r.avisos.filter(a => !/ajustad|proporci/.test(a)).map(a => `<br><span class="mal">${esc(a)}</span>`).join("");
    avisar(el, h, "bien"); $("c-crear").disabled = false;
    return r;
  } catch (e) { avisar(el, esc(e.message || e), "mal"); $("c-crear").disabled = true; return null; }
}
$("c-crear").onclick = () => {
  const r = resumenCarga();
  if (!r) return;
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
$("compartir-ruta").onclick = () => {
  if (!D) return;
  const copia = Object.assign({}, D), rm = meta().rutas[rutaId];
  if (rm && rm.salida) copia.salida = aLocal(new Date(rm.salida)) + ":00";      // con la hora de salida elegida aquí
  entregar(slug(D.nombre) + ".venb.json", JSON.stringify(copia), "application/json");
};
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
  if (q.get("recibir")) recibirDeLaPagina();      // enseguida: la página espera
  await pintarLista();
  const id = q.get("ruta"), url = q.get("url");
  if (id || url || q.get("compartido") || q.get("recibir")) history.replaceState(null, "", location.pathname);
  if (q.get("recibir")) {
    // ya escuchando
  } else if (q.get("compartido") && SEGURA) {
    try {
      const c = await caches.open("venb-compartido"), r = await c.match("compartido.json");
      if (r) {
        const t = await r.text(), nombre = decodeURIComponent(r.headers.get("X-Nombre") || "") || "El archivo compartido";
        await c.delete("compartido.json");
        if (/^\s*</.test(t)) { abrirCarga(); cargarGPX(t, nombre); } else desdeTexto(t, nombre);
      }
    } catch (e) {}
  } else if (url) {
    let u = null;
    try { u = new URL(url); } catch (e) {}
    if (u && /^https?:$/.test(u.protocol)) {
      if (!/\.json$/i.test(u.pathname)) u = new URL("ruta.json", u.href.endsWith("/") ? u.href : u.href + "/");
      const rid = "u-" + slug(u.pathname.split("/").slice(-2, -1)[0] || u.hostname) + "-" + hash(u.href);
      if (meta().rutas[rid]) abrirRuta(rid); else proponerGuardar({ id: rid, url: u.href });
    }
  } else if (id) {
    if (meta().rutas[id]) abrirRuta(id); else proponerGuardar({ id, url: urlDatos(id), otra: PROPUESTAS + encodeURIComponent(id) + "/ruta.json" });
  }
})();
