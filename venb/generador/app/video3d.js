// Vídeo 3D de la ruta (4.35): la pantalla. La misma en VenB móvil (dentro de un marco, con los datos de la ruta abierta) y en
// el Planificador (datos.json). Todo se hace en el navegador: las fotos y las canciones no salen del dispositivo.
// VenB © José A. Jiménez (https://www.vivirenbici.es). Licencia CC BY-NC-SA 4.0.
import { Motor, MAX_CLIP } from "./video3d-motor.js";
import { leer, ubicar, densificar, encajar } from "./video3d-fotos.js";
import { copiarFoto, copiarVideo, reintentar } from "./video3d-copias.js";
import { MELODIAS, componer } from "./video3d-musica.js";
import * as MB from "./video3d-mp4.js";

const $ = i => document.getElementById(i), error = e => { $("err").hidden = false; $("err").textContent = "No se ha podido hacer: " + (e && e.message || e); };
window.onunhandledrejection = e => error(e.reason);
const km = v => v.toLocaleString("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 }), ms = s => Math.floor(s / 60) + " min " + String(Math.round(s % 60)).padStart(2, "0") + " s";
const reloj = s => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0"), dia = t => new Date(t * 1000).toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric" });
// los datos: F = {D, previstas, fecha, grabados, grabado(id), guardar(blob), cerrar()}
let F;
if (parent !== window && parent.VenBVideo3D) F = parent.VenBVideo3D();
else {
  const d = await (await fetch("datos.json")).json(); if (d.error) { $("no").hidden = false; $("no-t").textContent = d.error; throw new Error(d.error); }
  F = { ...d, grabado: async id => (await fetch("grabado/" + encodeURIComponent(id) + ".json")).json(), cerrar: () => location.href = d.volver,
    guardar: async b => { const r = await fetch("guardar", { method: "POST", headers: { "Content-Type": "video/mp4" }, body: b }); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "no se ha podido guardar"); } };
}
const D = F.D, R = { nombre: D.nombre, fecha: F.fecha || "", total_km: D.total_km, total_asc: D.total_asc, track: D.track, trazo: D.trazo, puntos: D.puntos, horas: null, previstas: F.previstas || null, den: densificar(D.trazo) };
let M = [], motor = null, url = null;
$("r-nom").textContent = [R.nombre, R.fecha, km(R.total_km) + " km"].filter(Boolean).join(" · "); $("tit").value = R.nombre;
if (!window.VideoEncoder || !window.OffscreenCanvas) { $("no").hidden = false; $("no-t").textContent = "Este navegador no puede crear vídeos. Usa Chrome, Edge o Vivaldi actualizados o, en el iPhone, iOS 16.4 o posterior."; $("gen").disabled = true; }

// ---------- música: las de VenB y las del dispositivo, en una lista para escucharlas antes de elegir
let C = Object.entries(MELODIAS).map(([k, m]) => ({ k, nombre: m.nombre, texto: m.texto })), elegida = "camino", suena = null, sonando = 0;
const au = new Audio(), wav = b => { const n = b.length, d = new DataView(new ArrayBuffer(44 + n * 4)), t = (i, x) => [...x].forEach((c, q) => d.setUint8(i + q, c.charCodeAt(0))); t(0, "RIFF"); d.setUint32(4, 36 + n * 4, true); t(8, "WAVEfmt "); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 2, true); d.setUint32(24, b.sampleRate, true); d.setUint32(28, b.sampleRate * 4, true); d.setUint16(32, 4, true); d.setUint16(34, 16, true); t(36, "data"); d.setUint32(40, n * 4, true); const L = b.getChannelData(0), Q = b.getChannelData(1); for (let i = 0; i < n; i++) { d.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true); d.setInt16(46 + i * 4, Math.max(-1, Math.min(1, Q[i])) * 32767, true); } return new Blob([d], { type: "audio/wav" }); };
const callar = () => { sonando++; au.pause(); suena = null; for (const b of document.querySelectorAll(".oir")) { b.textContent = "▶"; b.disabled = false; } };
au.onended = callar;
async function oir(c, b) {
  if (suena === c) return callar(); callar(); const n = ++sonando; suena = c; b.textContent = "…";
  try { if (!c.url) c.url = URL.createObjectURL(c.f || wav(await componer(c.k, 24))); if (n !== sonando) return; if (au.src !== c.url) au.src = c.url; au.currentTime = c.desde || 0; await au.play(); if (n === sonando) b.textContent = "■"; }
  catch (e) { if (n === sonando) { callar(); $("can-est").innerHTML = ""; $("can-est").textContent = `⚠ No se puede escuchar «${c.nombre}»: este navegador no admite su formato.`; } }
}
function canciones() {
  const L = $("canciones"); L.textContent = "";
  for (const c of [{ k: "", nombre: "Sin música" }, ...C]) {
    const d = document.createElement("label"); d.className = "c" + (c.k === elegida ? " si" : ""); d.innerHTML = '<input type="radio" name="can"><div class="v">🎵</div><div><b></b><span class="s"></span></div><span></span>';
    d.querySelector("b").textContent = c.nombre; d.querySelector(".s").textContent = c.texto || ""; if (c.k === "") d.querySelector(".v").textContent = "🔇"; if (c.caratula) { const i = new Image(); i.alt = ""; i.src = c.caratula; d.querySelector(".v").replaceWith(i); }
    const r = d.querySelector("input"); r.checked = c.k === elegida; r.onchange = () => { elegida = c.k; for (const x of L.children) x.classList.toggle("si", x === d); for (const x of L.querySelectorAll(".ini")) x.hidden = x.parentNode !== d; };
    if (c.k) { const b = document.createElement("button"); b.type = "button"; b.className = "b d oir"; b.textContent = suena === c ? "■" : "▶"; b.setAttribute("aria-label", "Escuchar " + c.nombre); b.onclick = e => { e.preventDefault(); oir(c, b); }; d.lastChild.replaceWith(b); }
    if (c.f && c.dur > 20) { const s = document.createElement("div"); s.className = "ini"; s.hidden = c.k !== elegida; s.innerHTML = '<span class="s"></span><input type="range" min="0" step="1" aria-label="Empezar la canción en">'; const t = s.firstChild, q = s.lastChild; q.max = Math.floor(c.dur - 10); q.value = c.desde || 0; const pinta = () => t.textContent = `Empieza en ${reloj(c.desde || 0)} de ${reloj(c.dur)}`; pinta(); q.oninput = () => { c.desde = +q.value; pinta(); if (suena === c) au.currentTime = c.desde; }; d.append(s); }
    L.append(d);
  }
}
canciones();
$("can").onchange = async e => {
  const L = [...e.target.files].slice(0, 30), malas = []; let n = 0; if (!L.length) return; $("can").disabled = true;
  for (const f of L) {
    $("can-est").textContent = `Leyendo ${++n} de ${L.length}: ${f.name}`;
    try {
      const c = { k: "suya" + C.length + "-" + f.name, nombre: f.name.replace(/\.[^.]+$/, ""), f: new Blob([await reintentar(() => f.arrayBuffer())], { type: f.type }), desde: 0, dur: 0 };
      try {
        const i = new MB.Input({ source: new MB.BlobSource(c.f), formats: MB.ALL_FORMATS }); c.dur = await i.computeDuration(); const t = await i.getMetadataTags();
        if (t.title) c.nombre = t.title; c.artista = t.artist || ""; const g = (t.images || [])[0]; if (g) c.caratula = URL.createObjectURL(new Blob([g.data], { type: g.mimeType }));
      } catch (x) {}
      c.texto = [c.artista, c.dur ? reloj(c.dur) : ""].filter(Boolean).join(" · "); C.push(c); if (n - malas.length === 1) elegida = c.k; canciones();
    } catch (x) { malas.push(f.name); }
  }
  $("can").disabled = false; e.target.value = ""; $("can-est").textContent = (malas.length ? "⚠ No se han podido leer: " + malas.join(", ") + ". " : "") + "Escúchalas con ▶, marca una y, si quieres, elige desde dónde empieza.";
};

// ---------- la hora a la que se pasó por cada sitio: el track grabado (una actividad o un GPX)
function usarGrabado(G, nombre) {
  const e = G && G.length > 1 ? encajar(G, R.den) : null;
  if (!G) { R.horas = null; $("grab-est").textContent = ""; } else if (!e || e.parte < .5 || e.horas.length < 5) { R.horas = null; $("grab-est").textContent = `⚠ «${nombre}» no coincide con esta ruta o no tiene horas.`; }
  else { R.horas = e.horas; R.cubre = e.cubre; R.fecha = dia(e.horas[0].t); $("grab-est").textContent = `✅ ${nombre}: ${R.fecha}, ${Math.round(e.cubre * 100)} % de la ruta.`; }
  if (!R.horas) R.fecha = F.fecha || "";
  for (const m of M) if (m.origen !== "a mano") Object.assign(m, ubicar(m, R)); M.sort((a, b) => (a.km ?? 1e9) - (b.km ?? 1e9)); $("lista").replaceChildren(...M.map(fila)); resumen();
}
if (F.grabados && F.grabados.length) { $("grab-lbl").hidden = false; for (const g of F.grabados) $("grab").add(new Option(`${g.fecha} · ${g.nombre} · ${km(g.km)} km`, g.id)); }
$("grab").onchange = async () => { const o = $("grab").selectedOptions[0]; if (!o.value) return usarGrabado(null); $("grab-est").textContent = "Leyendo…"; try { usarGrabado(await F.grabado(o.value), o.textContent); } catch (e) { $("grab-est").textContent = "⚠ No se ha podido leer esa actividad."; } };
$("gpx").onchange = async e => { const f = e.target.files[0]; if (!f) return; const x = new DOMParser().parseFromString(await f.text(), "text/xml"), G = []; for (const p of x.getElementsByTagNameNS("*", "trkpt")) { const t = p.getElementsByTagNameNS("*", "time")[0], s = t && Date.parse(t.textContent) / 1000; if (s) G.push([+p.getAttribute("lat"), +p.getAttribute("lon"), s]); } $("grab").value = ""; usarGrabado(G, f.name); e.target.value = ""; };

function musica() {
  const c = C.find(x => x.k === elegida), sonido = $("son").checked; if (!c) return { musica: null, sonido };
  return { musica: c.f || c.k, desde: c.desde || 0, sonido, creditoMusica: c.f ? `Música: ${c.nombre}${c.artista ? ", " + c.artista : ""}` : `Música: «${c.nombre}», de VenB` };
}
let orto = null;
const opciones = () => ({ formato: $("for").value, lado: +$("lad").value, fps: 30, segundos: +$("seg").value, titulo: $("tit").value.trim(), orto: orto || "es", ...musica() });
function resumen() { const sin = M.filter(m => m.km == null).length, d = new Motor(R, M, opciones()).dur; $("cuenta").textContent = M.length ? `(${M.length} de 50)` : ""; $("son-lbl").hidden = !M.some(m => m.sonido); $("dur").textContent = `Duración total: ${ms(d)}.` + (sin ? ` ${sin} sin sitio en la ruta: no saldrán hasta que las coloques.` : ""); return d; }
const cerca = k => { const p = R.puntos.reduce((a, b) => Math.abs(b.km - k) < Math.abs(a.km - k) ? b : a); return Math.abs(p.km - k) < 3 ? ` · cerca de ${p.nombre}` : ""; };
const poner = (d, m) => { const v = d.querySelector(".v"); if (v) { const i = new Image(); i.alt = ""; i.src = m.mini; v.replaceWith(i); } };
function cargando(t, n, de) { $("carga").hidden = !t; if (!t) return; $("carga-t").textContent = t; if (de) { $("carga-b").max = de; $("carga-b").value = n; } else $("carga-b").removeAttribute("value"); }
function fila(m) {
  const d = document.createElement("div"); d.className = "m"; 
  d.innerHTML = `${m.video ? '<div class="v">🎥</div>' : '<div class="v">🖼</div>'}<div><button class="q" title="Quitar">✕</button><span class="e"></span> <span class="s p"></span><input type="text" maxlength="70" placeholder="Subtítulo (opcional)"><input type="range" min="0" step="0.05" aria-label="Kilómetro de la ruta"></div>`;
  if (m.mini) poner(d, m); const e = d.querySelector(".e"), p = d.querySelector(".p"), t = d.querySelector("[type=text]"), r = d.querySelector("[type=range]"); r.max = R.total_km; r.value = m.km ?? 0; t.value = m.subtitulo || "";
  const pinta = () => { e.textContent = m.km == null ? "sin ubicación: mueve la barra" : m.origen === "GPS" ? "por GPS" : m.origen === "hora" ? "por la hora" : m.origen === "hora prevista" ? "por la hora prevista" : "a mano"; e.className = "e" + (m.km == null ? " n" : ""); p.textContent = m.km == null ? "" : `km ${km(m.km)}${cerca(m.km)}`; }; pinta();
  t.oninput = () => m.subtitulo = t.value.trim(); r.oninput = () => { m.km = +r.value; m.origen = "a mano"; pinta(); }; r.onchange = resumen;
  d.querySelector(".q").onclick = () => { M = M.filter(x => x !== m); d.remove(); resumen(); }; return d;
}
async function anadir(fs, via) {
  fs = [...fs].filter(f => /^(image|video)\//.test(f.type) || /\.(jpe?g|png|heic|webp|mp4|mov)$/i.test(f.name)); const todas = fs.length, clave = f => f.name + "|" + f.size, ya = new Set(M.map(m => clave(m.f)));
  fs = fs.filter(f => !ya.has(clave(f)) && ya.add(clave(f))); const rep = todas - fs.length, yaEstaban = rep ? ` ${rep === 1 ? "1 ya estaba" : rep + " ya estaban"} en la lista.` : "";
  if (!fs.length) { cargando(rep ? "✅" + yaEstaban : "⚠ No hay fotos ni vídeos entre los archivos elegidos.", 1, 1); return; }
  const libre = 50 - M.length; if (fs.length > libre) alert(`Como máximo, 50: se añaden ${libre}.`);
  const L = fs.slice(0, libre), de = L.length, malos = []; let n = 0;
  $("gen").disabled = true;
  try {
    for (const f of L) {
      cargando(`Preparando ${++n} de ${de}: ${f.name}`, n - 1, de); await new Promise(r => setTimeout(r));
      const m = await leer(f); Object.assign(m, { f, via, subtitulo: "" }, ubicar(m, R));
      // copia reducida: al generar ya no hace falta el original
      try { Object.assign(m, await reintentar(() => m.video ? copiarVideo(f, MAX_CLIP) : copiarFoto(f))); }
      catch (e) { malos.push(`${f.name}: ${e && e.message || e}`); continue; }
      // en su sitio de la lista, sin rehacer las demás (podría estar escribiendo un subtítulo)
      const i = M.findIndex(x => (x.km ?? 1e9) > (m.km ?? 1e9)), d = fila(m), lista = $("lista");
      if (i < 0) { M.push(m); lista.append(d); } else { lista.insertBefore(d, lista.children[i]); M.splice(i, 0, m); } resumen();
    }
    const bien = de - malos.length; cargando((bien ? `✅ ${bien === 1 ? "1 archivo añadido" : bien + " archivos añadidos"}. Revisa el sitio y pon los subtítulos.` : "") + yaEstaban + (malos.length ? ` ⚠ No se han podido leer ${malos.length} (¿están en la nube? Ábrelos antes en la galería): ${malos.join("; ")}` : ""), de, de); if (!malos.length) setTimeout(() => { if (n === de && $("carga-t").textContent[0] === "✅") cargando(""); }, 6000);
  } catch (e) { cargando(""); error(e); } finally { $("gen").disabled = false; }
}
for (const i of ["gal", "arc"]) {
  // entre elegir y recibirlas, el teléfono prepara las fotos (o las baja de la nube) y la página no sabe cuánto falta
  $(i).onclick = () => cargando("Esperando a que el teléfono entregue las fotos… Si son muchas o están en la nube, puede tardar.");
  $(i).oncancel = () => cargando("");
  $(i).onchange = async e => { const fs = [...e.target.files]; if (!fs.length) return cargando(""); for (const k of ["gal", "arc"]) $(k).disabled = true; await anadir(fs, i === "gal" ? "galería" : "archivos"); for (const k of ["gal", "arc"]) { $(k).disabled = false; } e.target.value = ""; };
}
for (const i of ["for", "lad", "seg"]) $(i).onchange = resumen;
// pantalla completa: el móvil es más alargado que 16:9, y lo que sobra lo llena el propio vídeo desenfocado, no franjas negras
const cine = $("cine"), cv = cine.querySelector("canvas"), vc = cine.querySelector("video");
const fuera = () => { if (cine.hidden) return; cine.hidden = true; vc.pause(); $("vid").currentTime = vc.currentTime; vc.removeAttribute("src"); vc.load(); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
$("llena").onclick = async () => {
  $("vid").pause(); cine.hidden = false; vc.src = url; vc.currentTime = $("vid").ended ? 0 : $("vid").currentTime; vc.play().catch(() => {});
  const ancho = vc.dataset.w > vc.dataset.h, e = 48 / Math.max(vc.dataset.w, vc.dataset.h); cv.width = Math.round(vc.dataset.w * e); cv.height = Math.round(vc.dataset.h * e); const g = cv.getContext("2d");
  (function fondo() { if (cine.hidden) return; if (vc.readyState > 1) g.drawImage(vc, 0, 0, cv.width, cv.height); setTimeout(fondo, 90); })();
  try { await cine.requestFullscreen({ navigationUI: "hide" }); await screen.orientation.lock(ancho ? "landscape" : "portrait"); } catch (x) {}
};
cine.querySelector("button").onclick = fuera; document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement) fuera(); });
$("par").onclick = () => { if (motor) motor.cancelado = true; };
$("gen").onclick = async () => {
  callar(); $("gen").disabled = true; $("par").hidden = $("pro").hidden = false; $("fin").hidden = $("inf-d").hidden = $("err").hidden = true; $("inf").textContent = ""; $("gua-est").textContent = ""; $("est").textContent = "Cargando el mapa…"; let luz = null, oculta = 0; const ver = () => { if (document.hidden) oculta++; }; document.addEventListener("visibilitychange", ver);
  try { luz = await navigator.wakeLock.request("screen"); } catch (e) {}
  try {
    $("bar").removeAttribute("value"); if (!orto) orto = await Motor.elegirOrto(R); motor = new Motor(R, M, opciones()); motor.fase = t => $("est").textContent = t; await motor.abrir($("caja")); const v = $("vista"), g = v.getContext("2d"); v.width = motor.W / 2; v.height = motor.H / 2; for (const x of [v, $("vid")]) x.style.setProperty("--p", motor.W / motor.H); vc.dataset.w = motor.W; vc.dataset.h = motor.H;
    const r = await motor.generar((p, c, s) => { $("bar").value = p; g.drawImage(c, 0, 0, v.width, v.height); $("est").textContent = `${Math.round(p * 100)} %` + (p > .03 && p < 1 ? ` · quedan unos ${ms(s / p - s)}` : ""); });
    if (!r) { $("est").textContent = "Cancelado."; return; }
    if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(r.blob); const n = (opciones().titulo || "ruta").normalize("NFD").replace(/[^\w]+/g, "_") + "_3D.mp4", f = new File([r.blob], n, { type: "video/mp4" });
    $("vid").src = url; $("des").href = url; $("des").download = n; $("pro").hidden = true; $("fin").hidden = false; $("com").hidden = !(navigator.canShare && navigator.canShare({ files: [f] })); $("com").onclick = () => navigator.share({ files: [f], title: opciones().titulo }).catch(() => {});
    $("inf-d").hidden = false; if (r.avisos.length) { $("err").hidden = false; $("err").textContent = r.avisos.join(" "); } if (F.guardar) { $("gua").hidden = false; $("gua").onclick = async () => { $("gua").disabled = true; $("gua-est").textContent = "Guardando…"; try { await F.guardar(r.blob); $("gua-est").textContent = "✅ Guardado en los documentos de la ruta."; } catch (x) { $("gua-est").textContent = "⚠ " + (x.message || x); } finally { $("gua").disabled = false; } }; }
    $("inf").textContent = [`Generado en ${ms(r.segundos)}; ${ms(r.espera)} esperando mapas`, `Vídeo de ${ms(motor.dur)}, ${motor.W}×${motor.H}, ${(r.blob.size / 1e6).toFixed(1)} MB, ${r.codec} + ${r.audio || "sin audio"}`, `Mapas: ${r.errores} errores, ${r.repetidas} reintentos, ${r.incompletos} fotogramas incompletos; página oculta ${oculta} veces`, ...M.map(m => `${m.via}: ${m.f.name} · hora ${m.fuenteHora || "no"} · GPS ${m.lat != null ? "sí" : "no"} · ${m.origen}`), ...r.avisos, navigator.userAgent].join("\n");
  } catch (e) { error(e); } finally { if (motor) motor.cerrar(); motor = null; if (luz) luz.release(); document.removeEventListener("visibilitychange", ver); $("gen").disabled = false; $("par").hidden = true; }
};
resumen();
// salir con el vídeo a medias o sin descargar pide una segunda pulsación
let seguro = 0; const aMedias = () => !!motor || (M.length > 0 && !url);
$("cerrar").onclick = () => { if (aMedias() && Date.now() - seguro > 4000) { seguro = Date.now(); $("cerrar").textContent = "¿Salir y perderlo?"; setTimeout(() => $("cerrar").textContent = "✕ Cerrar", 4000); return; } callar(); if (motor) motor.cancelado = true; F.cerrar(); };
window.VenBV3D = { anadir, aMedias };
