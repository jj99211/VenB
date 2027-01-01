// Vídeo 3D de la ruta (4.35). Fecha y posición de fotos (EXIF) y vídeos (cajas mvhd y ©xyz del MP4/MOV), y su sitio en la ruta.
// VenB © José A. Jiménez (https://www.vivirenbici.es). Licencia CC BY-NC-SA 4.0.
import exifr from "./video3d-exif.js";

const num = (s, a, n) => parseInt(s.slice(a, a + n), 10);
// «20261228_110601» en el nombre: hora local del móvil
function horaDelNombre(nombre) {
  const m = /(20\d{2})[-_]?(\d{2})[-_]?(\d{2})[-_ T]?(\d{2})[-_.:]?(\d{2})[-_.:]?(\d{2})/.exec(nombre);
  return m ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime() / 1000 : null;
}
async function deFoto(f) {
  const out = { t: null, lat: null, lon: null };
  try {
    const x = await exifr.parse(f, { reviveValues: false, translateValues: false, pick: ["DateTimeOriginal", "OffsetTimeOriginal", "OffsetTime"] });
    const d = x && x.DateTimeOriginal, z = x && (x.OffsetTimeOriginal || x.OffsetTime);
    if (d && /^\d{4}:\d\d:\d\d \d\d:\d\d:\d\d/.test(d)) {
      const iso = d.slice(0, 10).replace(/:/g, "-") + "T" + d.slice(11, 19);
      out.t = Date.parse(iso + (/^[+-]\d\d:\d\d$/.test(z || "") ? z : "")) / 1000;
    }
  } catch (e) {}
  try { const g = await exifr.gps(f); if (g && isFinite(g.latitude) && (g.latitude || g.longitude)) { out.lat = g.latitude; out.lon = g.longitude; } } catch (e) {}
  return out;
}
async function deVideo(f) {
  const out = { t: null, lat: null, lon: null };
  let p = 0;
  while (p + 16 <= f.size) {
    const v = new DataView(await f.slice(p, p + 16).arrayBuffer());
    let n = v.getUint32(0); const tipo = String.fromCharCode(v.getUint8(4), v.getUint8(5), v.getUint8(6), v.getUint8(7));
    if (n === 1) n = Number(v.getBigUint64(8)); else if (n === 0) n = f.size - p;
    if (n < 8) break;
    if (tipo === "moov" && n < 60e6) {
      const b = new Uint8Array(await f.slice(p, p + n).arrayBuffer()), d = new DataView(b.buffer), s = new TextDecoder("latin1").decode(b);
      const i = s.indexOf("mvhd");
      if (i > 0) { const c = b[i + 4] === 1 ? Number(d.getBigUint64(i + 8)) : d.getUint32(i + 8); if (c > 2082844800) out.t = c - 2082844800; }
      const m = /([+-]\d{1,2}\.\d+)([+-]\d{1,3}\.\d+)/.exec(s.slice(Math.max(0, s.search(/\xa9xyz|location\.ISO6709/))));
      if (m && /\xa9xyz|location\.ISO6709/.test(s) && (+m[1] || +m[2])) { out.lat = +m[1]; out.lon = +m[2]; }
      break;
    }
    p += n;
  }
  return out;
}
const metros = (a, b, c, d) => Math.hypot((a - c) * 111200, (b - d) * 111200 * Math.cos(a * Math.PI / 180));
// la ruta, con un punto cada 50 m como mucho (el trazo de VenB quita los de las rectas)
export function densificar(trazo) {
  const s = [];
  trazo.forEach((p, i) => { if (i) { const a = trazo[i - 1], n = Math.ceil((p[2] - a[2]) / .05); for (let k = 1; k < n; k++) s.push([0, 1, 2].map(c => a[c] + (p[c] - a[c]) * k / n)); } s.push(p); });
  return s;
}
// track grabado [[lat, lon, t]] → [{t, km}] de la ruta, siguiéndola hacia delante (sirve también si pasa dos veces por un sitio)
export function encajar(G, den) {
  const s = []; let j = -1, ant = null, hecho = 0, dentro = 0, n = 0;
  for (const [la, lo, t] of G) {
    if (ant && t - ant[2] < 10) continue;
    if (ant) hecho += metros(la, lo, ant[0], ant[1]) / 1000; ant = [la, lo, t]; n++;
    const a = j < 0 ? 0 : Math.max(0, j - 6), tope = j < 0 ? 1e9 : den[j][2] + hecho * 1.6 + .6; let d0 = 250, k = -1;
    for (let i = a; i < den.length && den[i][2] <= tope; i++) { const d = metros(la, lo, den[i][0], den[i][1]); if (d < d0) { d0 = d; k = i; } else if (j < 0 && k >= 0 && i - k > 20) break; }
    if (k >= 0) { j = Math.max(j, k); hecho = 0; dentro++; s.push({ t, km: den[j][2] }); }
  }
  return { horas: s, parte: n ? dentro / n : 0, cubre: s.length ? (s[s.length - 1].km - s[0].km) / den[den.length - 1][2] : 0 };
}
function kmDeHora(H, t, margen) {
  if (!H || !H.length || !t || t < H[0].t - margen || t > H[H.length - 1].t + margen) return null;
  let a = 0, b = H.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (H[m].t <= t) a = m; else b = m; }
  const f = Math.max(0, Math.min(1, (t - H[a].t) / Math.max(1, H[b].t - H[a].t))); return H[a].km + (H[b].km - H[a].km) * f;
}
export function horaDeKm(H, km) { if (!H || !H.length || km < H[0].km - .5 || km > H[H.length - 1].km + .5) return null; let i = H.findIndex(h => h.km >= km); if (i < 0) i = H.length - 1; if (!i) return H[0].t; const a = H[i - 1], b = H[i]; return a.t + (b.t - a.t) * (km - a.km) / Math.max(1e-9, b.km - a.km); }
// km de la ruta: por el GPS (si pasa varias veces, el paso más cercano a la hora) y, si no, por la hora real o la prevista
export function ubicar(m, R) {
  const real = kmDeHora(R.horas, m.t, 900), prev = kmDeHora(R.previstas, m.t, 3600), esperado = real ?? prev;
  if (m.lat != null) {
    let pasos = [], a = null;
    R.den.forEach((p, i) => { const d = metros(m.lat, m.lon, p[0], p[1]); if (d < 400) { if (!a || i - a.fin > 10) pasos.push(a = { i, d, fin: i }); else { a.fin = i; if (d < a.d) { a.d = d; a.i = i; } } } });
    if (pasos.length) {
      const min = Math.min(...pasos.map(p => p.d)); pasos = pasos.filter(p => p.d < min + 150);
      if (esperado != null) pasos.sort((x, y) => Math.abs(R.den[x.i][2] - esperado) - Math.abs(R.den[y.i][2] - esperado)); else pasos.sort((x, y) => x.d - y.d);
      return { km: R.den[pasos[0].i][2], origen: "GPS", dudosa: pasos.length > 1 && esperado == null };
    }
  }
  if (real != null) return { km: real, origen: "hora" };
  if (prev != null && m.lat == null) return { km: prev, origen: "hora prevista" };
  return { km: null, origen: m.lat != null ? "lejos" : "sin datos" };
}
export async function leer(f) {
  const video = /^video\//.test(f.type) || /\.(mp4|mov|m4v|webm)$/i.test(f.name);
  const m = video ? await deVideo(f) : await deFoto(f);
  m.fuenteHora = m.t ? "metadatos" : null;
  if (!m.t && (m.t = horaDelNombre(f.name))) m.fuenteHora = "nombre";
  return { video, ...m };
}
