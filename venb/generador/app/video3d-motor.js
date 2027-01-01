// Motor del vídeo 3D: cámara sobre la ortofoto con relieve (MapLibre), rótulos y fotos en un lienzo, y MP4 con WebCodecs (Mediabunny).
// VenB © José A. Jiménez (https://www.vivirenbici.es). Licencia CC BY-NC-SA 4.0.
import * as ML from "./video3d-mapa.js";
import * as MB from "./video3d-mp4.js";
import { reintentar } from "./video3d-copias.js";
import { componer, ajustar, mezclar } from "./video3d-musica.js";
import { horaDeKm } from "./video3d-fotos.js";
ML.setWorkerUrl(new URL("./video3d-mapa-worker.js", import.meta.url).href);

export const MAX_CLIP = 5;                       // s de cada vídeo insertado
const S_FOTO = 2.8, INTRO = 4, FINAL = 5, FUNDE = .35;   // s
// «#v3d» no llega al servidor: le dice a sw.js que estas imágenes no se guardan (son miles)
const PNOA = "https://tms-pnoa-ma.idee.es/1.0.0/pnoa-ma/{z}/{x}/{y}.jpeg#v3d";
const GEOPF = "https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&FORMAT=image/jpeg&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}#v3d";
const EOX = "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2020_3857/default/GoogleMapsCompatible/{z}/{y}/{x}.jpg#v3d";
// ortofotos libres: España, Francia y, en el resto, satélite (10 m por píxel: la cámara no se acerca tanto)
const ORTOS = {
  es: { url: PNOA, tms: true, lejos: 13, cerca: 16, atrib: "Ortofoto PNOA: © Instituto Geográfico Nacional de España (CC BY 4.0, scne.es)" },
  fr: { url: GEOPF, lejos: 13, cerca: 17, atrib: "Ortofoto: © IGN Francia, Géoplateforme (licencia abierta Etalab)" },
  mundo: { url: EOX, lejos: 14, cerca: 0, atrib: "Sentinel-2 cloudless 2020 de EOX (CC BY-NC-SA 4.0), con datos de Copernicus Sentinel" } };
const RELIEVE = "Relieve: Terrain Tiles (Mapzen, AWS)";
const CAB = "#072a30", ROJO = "#c20a14", CIERRE = 4.2;
const AMBAR = "#ffb800", EXAG = 1.5;
const ICONOS = { cafe: "☕", comida: "🍽", dormir: "🛏", agua: "🚰", salida: "🚩", llegada: "🏁", puerto: "⛰", panoramica: "👁", peligro: "⚠" };
const TAM = { horizontal: [16, 9], vertical: [9, 16], cuadrado: [1, 1] };
const coma = (v, d = 0) => v.toLocaleString("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: "always" });
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), suave = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, mezcla = (a, b, t) => a + (b - a) * t;
const MX = lon => (lon + 180) / 360, MY = lat => { const r = lat * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2; };
const LAT = y => Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180 / Math.PI;

export function medidas(formato, lado) { const [a, b] = TAM[formato], m = Math.min(a, b); return [a, b].map(v => Math.round(lado * v / m / 2) * 2); }

// media móvil repetida (casi gaussiana) sobre una lista regular
function alisar(v, r, veces = 3) {
  for (let k = 0; k < veces; k++) {
    const ac = [0]; v.forEach(x => ac.push(ac[ac.length - 1] + x));
    v = v.map((_, i) => { const q = Math.min(r, i, v.length - 1 - i); return (ac[i + q + 1] - ac[i - q]) / (2 * q + 1); });
  }
  return v;
}

export const GRUPO_KM = 1;
// medios colocados, en orden, por grupos: los que están a menos de GRUPO_KM del primero del grupo; dentro, por hora si todos la tienen
export function grupos(medios) {
  const G = [];
  for (const m of medios.filter(m => m.km != null).sort((a, b) => a.km - b.km || (a.t || 0) - (b.t || 0))) { const g = G[G.length - 1]; if (g && m.km - g[0].km < GRUPO_KM) g.push(m); else G.push([m]); }
  return G.map(g => { const k = g[0].km; if (g.every(m => m.t && m.origen !== "a mano")) g.sort((a, b) => a.t - b.t); return Object.assign(g, { km: k }); });
}
export class Motor {
  constructor(R, medios, op) {
    this.R = R; this.op = op; [this.W, this.H] = medidas(op.formato, op.lado); this.u = Math.min(this.W, this.H) / 720; this.total = R.total_km;
    this.medios = medios.filter(m => m.km != null).sort((a, b) => a.km - b.km || (a.t || 0) - (b.t || 0));
    this.preparar(); this.guion();
  }
  preparar() {
    const N = this.N = Math.round(clamp(this.total * 25, 2000, 8000)), { trazo, track } = this.R, X = [], Y = [], E = [], H = []; let j = 0, q = 0;
    for (let i = 0; i <= N; i++) {
      const k = i / N * this.total; while (j < trazo.length - 2 && trazo[j + 1][2] < k) j++; while (q < track.length - 2 && track[q + 1][3] < k) q++;
      const a = trazo[j], b = trazo[j + 1], f = clamp((k - a[2]) / Math.max(1e-9, b[2] - a[2]), 0, 1), c = track[q], d = track[q + 1], h = clamp((k - c[3]) / Math.max(1e-9, d[3] - c[3]), 0, 1);
      X.push(MX(mezcla(a[1], b[1], f))); Y.push(MY(mezcla(a[0], b[0], f))); E.push(mezcla(c[2], d[2], h)); H.push(horaDeKm(this.R.horas, k));
    }
    Object.assign(this, { X, Y, E, Hr: H });
    let s = 0; this.sube = E.map((e, i) => s += i ? Math.max(0, e - E[i - 1]) : 0); this.fSube = s ? this.R.total_asc / s : 0;
    // cámara: centro y rumbo muy alisados, para que no siga cada curva
    const seg = this.op.segundos, r = Math.max(4, Math.round(N / seg * 1.1));
    this.cx = alisar(X, r); this.cy = alisar(Y, r); this.ce = alisar(E, r * 2);
    const v = Math.round(N / seg * 2.5); let prev = null;
    const rumbo = this.cx.map((_, i) => {
      const a = Math.max(0, i - v), b = Math.min(N, i + v); let g = Math.atan2(this.cx[b] - this.cx[a], -(this.cy[b] - this.cy[a])) * 180 / Math.PI;
      if (prev !== null) while (g - prev > 180) g -= 360; if (prev !== null) while (g - prev < -180) g += 360; return prev = g;
    });
    this.rumbo = alisar(rumbo, Math.round(N / seg * 3));
    // zoom según lo que se recorre por segundo
    const kmS = this.total / seg; this.zoom = clamp(13.5 - Math.log2(Math.max(.2, kmS)) * .8, 10.6, 14.6);
    // el IGN da satélite hasta el zoom 13 y foto aérea desde el 14: en ruta, solo una de las dos, para que no se vea el corte
    const o = this.orto = ORTOS[this.op.orto || "es"]; this.aerea = !!o.cerca && this.zoom >= 12.3; if (!this.aerea) this.zoom = Math.min(this.zoom, o.cerca ? 12 : 12.8);
  }
  en(v, k) { const f = clamp(k / this.total, 0, 1) * this.N, i = Math.min(this.N - 1, Math.floor(f)); return mezcla(v[i], v[i + 1], f - i); }
  // guion: entrada, tramos entre fotos, cada foto o clip, y final
  guion() {
    const G = []; let t = 0; const pon = (tipo, d, x = {}) => { G.push({ tipo, t0: t, t1: t + d, ...x }); t += d; };
    pon("intro", INTRO);
    let k = 0; const kmS = this.total / this.op.segundos;
    // las hechas en menos de GRUPO_KM van seguidas, sin volver al mapa entre una y otra (4.37)
    for (const g of grupos(this.medios)) { if (g.km - k > 1e-3) { pon("ruta", Math.max(.5, (g.km - k) / kmS), { k0: k, k1: g.km }); k = g.km; } g.forEach((m, i) => pon("medio", m.video ? Math.min(MAX_CLIP, m.dur || MAX_CLIP) : S_FOTO, { m, k, une: i > 0, sigue: i < g.length - 1 })); }
    if (this.total - k > 1e-3) pon("ruta", Math.max(.5, (this.total - k) / kmS), { k0: k, k1: this.total });
    pon("final", FINAL); pon("cierre", CIERRE); this.G = G; this.dur = t;
  }
  // la ortofoto que cubre toda la ruta (se mira en unos cuantos sitios, al zoom que se va a usar)
  static async elegirOrto(R) {
    const pts = Array.from({ length: 7 }, (_, i) => R.den[Math.round(i / 6 * (R.den.length - 1))]), n = 2 ** 14;
    const mira = async (o, min) => (await Promise.all(pts.map(async p => { const x = Math.floor(MX(p[1]) * n), y = Math.floor(MY(p[0]) * n); const r = await reintentar(() => fetch(o.url.replace("{z}", 14).replace("{x}", x).replace("{y}", o.tms ? n - 1 - y : y))); return r.ok && (await r.blob()).size > min; }))).every(Boolean);
    if (await mira(ORTOS.es, 5000)) return "es"; if (await mira(ORTOS.fr, 3000).catch(() => false)) return "fr"; return "mundo";
  }
  async abrir(caja) {
    const { W, H } = this; caja.style.width = W + "px"; caja.style.height = H + "px";
    const line = { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: this.X.map((x, i) => [x * 360 - 180, LAT(this.Y[i])]) } };
    this.map = new ML.Map({
      container: caja, interactive: false, attributionControl: false, fadeDuration: 0, pixelRatio: 1, maxPitch: 80, maxTileCacheSize: 400, centerClampedToGround: false,
      canvasContextAttributes: { preserveDrawingBuffer: true, antialias: true }, center: line.geometry.coordinates[0], zoom: 11, transformRequest: this.op.transformRequest,
      style: { version: 8, sources: {
          orto: { type: "raster", tiles: [this.orto.url], scheme: this.orto.tms ? "tms" : "xyz", tileSize: 256, maxzoom: this.orto.lejos },
          cerca: { type: "raster", tiles: [this.orto.url], scheme: this.orto.tms ? "tms" : "xyz", tileSize: 160, maxzoom: this.orto.cerca || 14 },
          mdt: { type: "raster-dem", tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png#v3d"], encoding: "terrarium", tileSize: 256, maxzoom: 13 },
          ruta: { type: "geojson", data: line, lineMetrics: true, tolerance: .1 } },
        layers: [{ id: "f", type: "background", paint: { "background-color": "#3a4636" } },
          { id: "orto", type: "raster", source: "orto", paint: { "raster-fade-duration": 0, "raster-saturation": .05 } },
          { id: "cerca", type: "raster", source: "cerca", layout: { visibility: "none" }, paint: { "raster-fade-duration": 0, "raster-opacity": 0, "raster-saturation": .2, "raster-contrast": .05, "raster-brightness-min": .05 } },
          { id: "toda", type: "line", source: "ruta", layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "rgba(255,255,255,.45)", "line-width": 2.5 * this.u } },
          { id: "borde", type: "line", source: "ruta", layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-width": 8 * this.u, "line-gradient": this.hasta(0, "rgba(0,0,0,.55)") } },
          { id: "hecha", type: "line", source: "ruta", layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-width": 5 * this.u, "line-gradient": this.hasta(0, AMBAR) } }],
        terrain: { source: "mdt", exaggeration: EXAG },
        sky: { "sky-color": "#6fa4d6", "horizon-color": "#d5e3ee", "fog-color": "#d5e3ee", "sky-horizon-blend": .6, "horizon-fog-blend": .6, "fog-ground-blend": .85 } } });
    this.errores = 0; this.fallidas = new Map();
    this.map.on("error", e => { const c = e.tile && e.tile.tileID && e.tile.tileID.canonical; if (c && e.sourceId) this.fallidas.set(e.sourceId + c.z + "/" + c.x + "/" + c.y, { s: e.sourceId, t: { x: c.x, y: c.y, z: c.z } }); this.errores++; this.ultimoError = String(e.error && e.error.message || e); });
    await new Promise((ok, mal) => { this.map.once("load", ok); setTimeout(() => mal(new Error("el mapa no ha cargado en 40 s: " + (this.ultimoError || ""))), 40000); });
    this.map.setSourceTileLodParams(1, 1, "cerca"); this.map.setSourceTileLodParams(3, 1.5, "orto");
    this.logo = await createImageBitmap(await (await fetch(new URL("./video3d-logo.png", import.meta.url))).blob());
    this.cv = Object.assign(document.createElement("canvas"), { width: W, height: H }); this.g = this.cv.getContext("2d", { alpha: false });
    this.foto = Object.assign(document.createElement("canvas"), { width: W, height: H }); this.esperas = 0;
  }
  hasta(f, color) { f = clamp(f, 0, 1); return f <= 0 ? ["step", ["line-progress"], "rgba(0,0,0,0)", 1, "rgba(0,0,0,0)"] : f >= 1 ? ["step", ["line-progress"], color, 2, color] : ["step", ["line-progress"], color, f, "rgba(0,0,0,0)"]; }
  general() {       // vista de toda la ruta
    if (this._gen) return this._gen;
    const x0 = Math.min(...this.X), x1 = Math.max(...this.X), y0 = Math.min(...this.Y), y1 = Math.max(...this.Y);
    const z = Math.log2(Math.min(this.W * .72 / (x1 - x0), this.H * .62 / (y1 - y0)) / 512);
    return this._gen = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, zoom: z, pitch: 42, rumbo: 0, e: this.ce.reduce((a, b) => a + b) / this.ce.length };
  }
  sobre(k) { return { x: this.en(this.cx, k), y: this.en(this.cy, k), zoom: this.zoom, pitch: 54, rumbo: this.en(this.rumbo, k), e: this.en(this.ce, k) }; }
  entre(a, b, t) { const r = ((b.rumbo - a.rumbo + 540) % 360 + 360) % 360 - 180, o = { rumbo: a.rumbo + r * t }; for (const c of ["x", "y", "zoom", "pitch", "e"]) o[c] = mezcla(a[c], b[c], t);
    const q = Math.abs(a.zoom - b.zoom) < .1 ? t : (2 ** -a.zoom - 2 ** -o.zoom) / (2 ** -a.zoom - 2 ** -b.zoom); o.x = mezcla(a.x, b.x, q); o.y = mezcla(a.y, b.y, q); return o; }
  async mapa(c, k) {
    this.map.jumpTo({ center: [c.x * 360 - 180, LAT(c.y)], zoom: c.zoom, pitch: c.pitch, bearing: c.rumbo, elevation: c.e * EXAG });
    const op = this.aerea ? suave((c.zoom - this.zoom + .7) / .6) : 0;
    this.map.setLayoutProperty("cerca", "visibility", op > 0 ? "visible" : "none"); this.map.setPaintProperty("cerca", "raster-opacity", op);
    this.map.setPaintProperty("borde", "line-gradient", this.hasta(k / this.total, "rgba(0,0,0,.55)")); this.map.setPaintProperty("hecha", "line-gradient", this.hasta(k / this.total, AMBAR));
    this.map.redraw();
    const t = performance.now();
    for (let vez = 1; ; vez++) {
      const t1 = performance.now(); let tarde = false;
      while (!this.map.loaded() || !this.map.areTilesLoaded()) { if (performance.now() - t1 > 15000) { tarde = true; break; } await new Promise(r => setTimeout(r, 4)); this.map.redraw(); }
      if (!this.fallidas.size || vez > 4) { if (tarde || this.fallidas.size) this.incompletos = (this.incompletos || 0) + 1; this.fallidas.clear(); break; }
      // imágenes del mapa que no han llegado (mala cobertura): se piden otra vez, con una espera cada vez mayor
      const porFuente = {}; for (const f of this.fallidas.values()) (porFuente[f.s] = porFuente[f.s] || []).push(f.t); this.fallidas.clear(); this.repetidas = (this.repetidas || 0) + 1;
      await new Promise(r => setTimeout(r, 500 * vez)); for (const [f, l] of Object.entries(porFuente)) this.map.refreshTiles(f, l); this.map.redraw();
    }
    this.esperas += performance.now() - t; this.cam = c; this.foto.getContext("2d").drawImage(this.map.getCanvas(), 0, 0, this.W, this.H);
  }
  // punto de pantalla de una posición, o null si queda detrás de la cámara o fuera
  punto(x, y) {
    const c = this.cam, r = c.rumbo * Math.PI / 180, esc = 512 * 2 ** c.zoom, ade = ((x - c.x) * Math.sin(r) - (y - c.y) * Math.cos(r)) * esc;
    if (ade < -this.H * .55) return null;
    const p = this.map.project([x * 360 - 180, LAT(y)]);
    return p.x > -200 && p.x < this.W + 200 && p.y > 0 && p.y < this.H + 100 ? { x: p.x, y: p.y, ade } : null;
  }
  texto(s, x, y, px, { ancla = "left", color = "#fff", peso = 700, borde = true } = {}) {
    const g = this.g; g.font = `${peso} ${px}px system-ui, "Noto Sans", sans-serif`; g.textAlign = ancla; g.textBaseline = "alphabetic"; g.lineJoin = "round";
    if (borde) { g.strokeStyle = "rgba(0,0,0,.6)"; g.lineWidth = px * .18; g.strokeText(s, x, y); } g.fillStyle = color; g.fillText(s, x, y); return g.measureText(s).width;
  }
  pildora(x, y, w, h, r, color) { const g = this.g; g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = color; g.fill(); }
  lineas(s, px, largo, max = 2) {
    const g = this.g; g.font = `700 ${px}px system-ui, "Noto Sans", sans-serif`; const L = []; let a = "";
    for (const p of s.split(/\s+/)) { const q = a ? a + " " + p : p; if (g.measureText(q).width <= largo || !a) a = q; else { L.push(a); a = p; } } L.push(a);
    if (L.length > max) { L.length = max; L[max - 1] += "…"; } return L;
  }
  rotulos(k) {
    const g = this.g, u = this.u, puestos = [];
    const cart = this.R.puntos.map(p => ({ p, q: this.punto(MX(p.lon), MY(p.lat)) })).filter(c => c.q && c.q.y < this.H * .96).sort((a, b) => (b.p.control ? 1 : 0) - (a.p.control ? 1 : 0) || a.q.ade - b.q.ade);
    for (const { p, q } of cart) {
      const lejos = clamp(1 - q.ade / (this.H * 3.2), .5, 1), px = 21 * u * lejos; g.font = `700 ${px}px system-ui, "Noto Sans", sans-serif`;
      const s = (p.control ? p.control + " · " : ICONOS[p.tipo] ? ICONOS[p.tipo] + " " : "") + p.nombre, w = g.measureText(s).width + px * 1.1, h = px * 1.6, x = q.x - w / 2, y = q.y - h - 34 * u * lejos;
      if (y < 100 * u || puestos.some(r => x < r[0] + r[2] && x + w > r[0] && y < r[1] + r[3] && y + h > r[1])) continue;
      puestos.push([x, y, w, h]); g.globalAlpha = clamp(lejos * 1.6 - .5, .3, 1);
      g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = 2 * u; g.beginPath(); g.moveTo(q.x, y + h); g.lineTo(q.x, q.y); g.stroke();
      this.pildora(x, y, w, h, 5 * u, p.control ? "#c62828" : "#1f7f8c"); this.texto(s, q.x, y + h * .7, px, { ancla: "center", borde: false }); g.globalAlpha = 1;
    }
    for (const m of this.medios) {
      const q = this.punto(this.en(this.X, m.km), this.en(this.Y, m.km)); if (!q) continue;
      const r = 15 * u * clamp(1 - q.ade / (this.H * 3.2), .5, 1), ya = k >= m.km - 1e-6, y = q.y - 2.1 * r;
      g.beginPath(); g.moveTo(q.x - r * .5, y + r * .8); g.lineTo(q.x, q.y); g.lineTo(q.x + r * .5, y + r * .8); g.fillStyle = ya ? AMBAR : "#fff"; g.fill();
      g.beginPath(); g.arc(q.x, y, r, 0, 7); g.fill(); g.strokeStyle = "rgba(0,0,0,.4)"; g.lineWidth = u; g.stroke();
      g.fillStyle = "#333"; g.beginPath(); if (m.video) { g.moveTo(q.x - r * .3, y - r * .45); g.lineTo(q.x + r * .5, y); g.lineTo(q.x - r * .3, y + r * .45); } else { g.roundRect(q.x - r * .55, y - r * .32, r * 1.1, r * .76, r * .12); g.rect(q.x - r * .2, y - r * .5, r * .4, r * .2); } g.fill();
      if (!m.video) { g.beginPath(); g.arc(q.x, y + r * .06, r * .22, 0, 7); g.fillStyle = ya ? AMBAR : "#fff"; g.fill(); }
    }
  }
  ciclista(k) { const q = this.punto(this.en(this.X, k), this.en(this.Y, k)), g = this.g, u = this.u; if (!q) return; g.beginPath(); g.ellipse(q.x, q.y, 11 * u, 8 * u, 0, 0, 7); g.fillStyle = "#d81b60"; g.fill(); g.lineWidth = 3 * u; g.strokeStyle = "#fff"; g.stroke(); }
  panel(k) {
    const { g, u, W } = this, x = 26 * u, y = 24 * u, w = Math.min(W * .52, 430 * u), h = 54 * u, lo = Math.min(...(this._e || (this._e = this.E.filter((_, i) => i % 10 === 0)))), hi = Math.max(...this._e);
    const px = i => x + i / (this._e.length - 1) * w, py = e => y + h * .86 - (e - lo) / Math.max(60, hi - lo) * h * .8;
    const perfil = new Path2D(); perfil.moveTo(x, y + h); this._e.forEach((e, i) => perfil.lineTo(px(i), py(e))); perfil.lineTo(x + w, y + h); perfil.closePath();
    g.shadowColor = "rgba(0,0,0,.5)"; g.shadowBlur = 6 * u; g.fillStyle = "rgba(255,255,255,.62)"; g.fill(perfil); g.shadowBlur = 0;
    g.save(); g.beginPath(); g.rect(x, y - 5, w * k / this.total, h + 10); g.clip(); g.fillStyle = AMBAR; g.fill(perfil); g.restore();
    const b = y + h + 30 * u; let a = x + this.texto(coma(k, 1) + " km", x, b, 23 * u) + 20 * u;
    a += this.texto("+" + coma(this.en(this.sube, k) * this.fSube) + " m", a, b, 23 * u) + 20 * u;
    const ih = Math.min(this.N, Math.round(k / this.total * this.N)), t = this.Hr[ih]; if (t != null && isFinite(t)) this.texto(new Date(t * 1000).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }), a, b, 23 * u);
  }
  pie() {        // la atribución de los mapas y la mosca de VenB, abajo a la izquierda
    const { g, u, H } = this, l = 74 * u, x = 20 * u, y = H - l - 20 * u, m = 5 * u;
    this.texto(this.orto.atrib + " · " + RELIEVE, this.W - 10 * u, H - 9 * u, 10 * u, { ancla: "right", peso: 400 });
    this.pildora(x, y, l, l, 14 * u, "#fff"); g.imageSmoothingQuality = "high"; g.drawImage(this.logo, x + m, y + m, l - 2 * m, l - 2 * m);
  }
  // como en los videotutoriales: el logotipo crece desde el centro, con la dirección y los créditos debajo, y fundido a negro
  cierre(q) {
    const { g, u, W, H } = this, t = clamp(q / .9, 0, 1), e = 1 - (1 - t) ** 3, al = suave(q / .45), yb = H - 172 * u, w = W * e, h = yb * e;
    g.fillStyle = `rgba(0,0,0,${.35 * t})`; g.fillRect(0, 0, W, H); g.fillStyle = "#fff"; g.fillRect((W - w) / 2, (yb - h) / 2, w, h);
    const l = Math.min(W * .86, yb * .94) * e; g.imageSmoothingQuality = "high"; g.drawImage(this.logo, (W - l) / 2, (yb - l) / 2, l, l);
    g.globalAlpha = al; g.fillStyle = CAB; g.fillRect(0, yb, W, H - yb); g.fillStyle = ROJO; g.fillRect(0, yb, W, 5 * u);
    this.texto("www.vivirenbici.es", W / 2, yb + 66 * u, 46 * u, { ancla: "center", borde: false });
    const cred = ["Vídeo creado con VenB, © José A. Jiménez", this.orto.atrib + " · " + RELIEVE, this.op.creditoMusica, this.op.creditoNombres].filter(Boolean);
    cred.forEach((c, i) => { let px = (i ? 12.5 : 17) * u; g.font = `400 ${px}px system-ui, "Noto Sans", sans-serif`; px *= Math.min(1, W * .95 / g.measureText(c).width); this.texto(c, W / 2, yb + (98 + i * 22) * u, px, { ancla: "center", borde: false, peso: 400, color: "#a9cdca" }); });
    g.globalAlpha = 1;
  }
  titulo(alfa) {
    if (alfa <= 0) return; const { g, u, W, H } = this, px = 46 * u, L = this.lineas(this.op.titulo || this.R.nombre, px, W * .8), y = H * .5 - L.length * px * .6; g.globalAlpha = alfa;
    g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect(0, 0, W, H); L.forEach((l, i) => this.texto(l, W / 2, y + i * px * 1.2, px, { ancla: "center" }));
    this.texto([this.R.fecha, coma(this.total, 1) + " km", "+" + coma(this.R.total_asc) + " m"].filter(Boolean).join("  ·  "), W / 2, y + L.length * px * 1.2, 23 * u, { ancla: "center" }); g.globalAlpha = 1;
  }
  resumen(alfa) {
    if (alfa <= 0) return; const { g, u, W, H, R } = this, d = [[coma(this.total, 1) + " km", "distancia"], ["+" + coma(R.total_asc) + " m", "desnivel"]];
    if (R.horas && R.horas.length && R.cubre > .9) { const m = Math.round((R.horas[R.horas.length - 1].t - R.horas[0].t) / 60); d.push([Math.floor(m / 60) + "h" + String(m % 60).padStart(2, "0") + "m", "tiempo total"]); }
    const col = W < H ? 2 : d.length, cw = Math.min(W * .9 / col, 260 * u), ch = 84 * u, fil = Math.ceil(d.length / col), y0 = H - fil * ch - (W < H ? 130 : 46) * u; g.globalAlpha = alfa;
    this.pildora(W / 2 - cw * col / 2 - 12 * u, y0 - 8 * u, cw * col + 24 * u, fil * ch + 8 * u, 14 * u, "rgba(0,0,0,.55)");
    d.forEach(([a, b], i) => { const x = W / 2 + (i % col - col / 2 + .5) * cw, y = y0 + Math.floor(i / col) * ch; this.texto(a, x, y + 40 * u, 33 * u, { ancla: "center", borde: false }); this.texto(b, x, y + 66 * u, 17 * u, { ancla: "center", borde: false, peso: 400 }); }); g.globalAlpha = 1;
  }
  medio(s, t) {       // t: s desde que empieza; la foto, con su marco fino sobre el mapa oscurecido, crece un poco
    const { g, u, W, H, im } = this, d = s.t1 - s.t0, alfa = clamp(Math.min(1, s.une ? 1 : t / FUNDE, s.sigue ? 1 : (d - t) / FUNDE), 0, 1), sub = s.m.subtitulo ? 80 * u : 0, m = 22 * u;
    g.save(); g.globalAlpha = alfa * .72; g.fillStyle = "#000"; g.fillRect(0, 0, W, H); g.globalAlpha = alfa;
    const e = Math.min((W - 2 * m) / im.width, (H - 2 * m - sub) / im.height) * (s.m.video ? 1 : mezcla(.95, 1, t / d)), w = im.width * e, h = im.height * e, x = (W - w) / 2, y = m + (H - 2 * m - sub - h) / 2;
    g.save(); g.beginPath(); g.roundRect(x, y, w, h, 12 * u); g.clip(); g.imageSmoothingQuality = "high"; g.drawImage(im, x, y, w, h); g.restore();
    g.lineWidth = 3 * u; g.strokeStyle = "#fff"; g.beginPath(); g.roundRect(x, y, w, h, 12 * u); g.stroke();
    if (s.m.subtitulo) { let px = 30 * u; g.font = `700 ${px}px system-ui, "Noto Sans", sans-serif`; const a = g.measureText(s.m.subtitulo).width; if (a > W * .88) px *= W * .88 / a; const l = Math.min(a, W * .88) + 40 * u, yc = Math.min(y + h + 14 * u, H - 70 * u); this.pildora((W - l) / 2, yc, l, 50 * u, 25 * u, "rgba(0,0,0,.65)"); this.texto(s.m.subtitulo, W / 2, yc + 35 * u, px, { ancla: "center", borde: false }); }
    g.restore();
  }
  async abrirMedio(s) {
    this.cerrarMedio(); const f = s.m.copia || s.m.f;
    try { await reintentar(async () => {
      if (!s.m.video) { this.im = await createImageBitmap(f); return; }
      const inp = new MB.Input({ source: new MB.BlobSource(f), formats: MB.ALL_FORMATS }), v = await inp.getPrimaryVideoTrack();
      if (!v || !await v.canDecode()) throw new Error("el navegador no puede leer este vídeo");
      const ini = await v.getFirstTimestamp(), n = Math.ceil((s.t1 - s.t0) * this.op.fps) + 2, tiempos = Array.from({ length: n }, (_, i) => ini + i / this.op.fps);
      this.clip = new MB.CanvasSink(v, { poolSize: 2 }).canvasesAtTimestamps(tiempos)[Symbol.asyncIterator]();
    }); } catch (e) { this.saltar(s, e); }
  }
  saltar(s, e) { this.cerrarMedio(); this.avisos.push(`No se ha podido incluir ${s.m.f.name}: ${e && e.message || e}`); }
  cerrarMedio() { if (this.im && this.im.close) this.im.close(); if (this.clip && this.clip.return) this.clip.return().catch(() => {}); this.im = this.clip = null; }
  async fotograma(t) {
    const s = this.G.find(x => t < x.t1) || this.G[this.G.length - 1], q = t - s.t0, d = s.t1 - s.t0; let k = 0;
    if (s.tipo === "medio") {
      if (this.act !== s) { this.act = s; if (s.une) this.copiar(); await this.mapa(this.sobre(s.k), s.k); await this.abrirMedio(s); }
      if (this.clip) try { const r = await this.clip.next(); if (r.value) this.im = r.value.canvas; } catch (e) { this.saltar(s, e); }
      k = s.k;
    } else if (s.tipo === "cierre") {
      if (this.act !== s) { this.act = s; this.cerrarMedio(); this.copiar(); }
      this.g.drawImage(this.ultimo, 0, 0); this.cierre(q); this.fundir(t); return;
    } else { if (this.act !== s) this.cerrarMedio(); this.act = s; let c;
      if (s.tipo === "ruta") { k = mezcla(s.k0, s.k1, q / d); c = this.sobre(k); }
      else if (s.tipo === "intro") c = this.entre(this.general(), this.sobre(0), suave((q - 1.2) / (d - 1.2)));
      else { k = this.total; const a = this.general(); c = this.entre(this.sobre(k), { ...a, rumbo: a.rumbo + 12 * q / d }, suave(q / (d * .6))); }
      await this.mapa(c, k); }
    this.g.drawImage(this.foto, 0, 0); this.rotulos(k); if (s.tipo !== "final") this.ciclista(k);
    if (s.tipo === "intro") this.titulo(Math.min(1, (d - 1 - q) / .7)); else if (s.tipo === "final") this.resumen(suave((q - 1.5) / 1)); else this.panel(k);
    this.pie(); if (s.tipo === "medio" && this.im) this.medio(s, q);
    if (s.une && q < FUNDE) { this.g.globalAlpha = 1 - q / FUNDE; this.g.drawImage(this.ultimo, 0, 0); this.g.globalAlpha = 1; }      // de una foto a la siguiente
    this.fundir(t);
  }
  copiar() { this.ultimo = this.ultimo || Object.assign(document.createElement("canvas"), { width: this.W, height: this.H }); this.ultimo.getContext("2d").drawImage(this.cv, 0, 0); }
  fundir(t) { const negro = clamp(1 - Math.min(1, t / .5, (this.dur - t) / .8), 0, 1); if (negro > 0) { this.g.fillStyle = `rgba(0,0,0,${negro})`; this.g.fillRect(0, 0, this.W, this.H); } }
  async generar(progreso = () => {}) {
    const { W, H } = this, fps = this.op.fps, t0 = performance.now(); this.avisos = [];
    const bit = Math.round(W * H * fps * .14), v = await MB.getFirstEncodableVideoCodec(["avc", "hevc", "vp9", "av1"], { width: W, height: H, bitrate: bit });
    if (!v) throw new Error("este navegador no puede crear vídeos (le falta WebCodecs)");
    let audio = null, ca = null; if (this.fase) { this.fase(this.op.musica ? "Preparando la música…" : "Preparando el vídeo…"); await new Promise(r => setTimeout(r, 50)); }
    const clips = this.op.sonido ? this.G.filter(x => x.tipo === "medio" && x.m.sonido).map(x => ({ t: x.t0, dur: x.t1 - x.t0, sonido: x.m.sonido })) : [];
    if (this.op.musica || clips.length) { ca = await MB.getFirstEncodableAudioCodec(["aac", "opus"], { numberOfChannels: 2, sampleRate: 48000, bitrate: 160000 }); if (ca) { const mu = !this.op.musica ? null : this.op.musica instanceof Blob ? await ajustar(this.op.musica, this.dur, this.op.desde || 0) : await componer(this.op.musica, this.dur); audio = clips.length ? await mezclar(mu, clips, this.dur) : mu; } else this.avisos.push("Sin sonido: este navegador no puede codificarlo"); }
    const out = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: "in-memory" }), target: new MB.BufferTarget() }), vs = new MB.CanvasSource(this.cv, { codec: v, bitrate: bit, keyFrameInterval: 2 });
    out.addVideoTrack(vs, { frameRate: fps }); let as = null; if (audio) { as = new MB.AudioBufferSource({ codec: ca, bitrate: 160000 }); out.addAudioTrack(as); }
    await out.start(); if (as) { await as.add(audio); as.close(); }
    const n = Math.round(this.dur * fps); if (this.fase) this.fase("Descargando los mapas del principio… es lo que más tarda.");
    for (let i = 0; i < n; i++) {
      if (this.cancelado) { await out.cancel(); return null; }
      await this.fotograma(i / fps); await vs.add(i / fps, 1 / fps);
      if (i % 10 === 0) { progreso(i / n, this.cv, (performance.now() - t0) / 1000); await new Promise(r => setTimeout(r)); }
    }
    vs.close(); await out.finalize(); progreso(1, this.cv, (performance.now() - t0) / 1000);
    return { blob: new Blob([out.target.buffer], { type: "video/mp4" }), codec: v, audio: ca, segundos: (performance.now() - t0) / 1000, espera: this.esperas / 1000, fotogramas: n, errores: this.errores, error: this.ultimoError, incompletos: this.incompletos || 0, repetidas: this.repetidas || 0, avisos: this.avisos };
  }
  cerrar() { this.cerrarMedio(); if (this.map) this.map.remove(); }
}
