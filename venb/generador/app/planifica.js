// VenB móvil 4.1: crear una ruta en el móvil a partir de un track (GPX) y, si se quiere, una hoja de ruta (XLSX, ODS o CSV).
// Es el motor del Planificador de VenB (generador/datos.py) en JavaScript: remuestreo cada 25 m, altitud suavizada, desnivel
// con histéresis de 3 m, velocidad según la pendiente de cada tramo con fatiga, cierres de Randonneurs Mondiaux en los BRM.
// Diferencias con el escritorio: la altitud es la del GPX (si no trae, la del servicio de Open-Meteo), sin el modelo del
// terreno del IGN; las hojas de organizador en PDF solo las lee VenB de escritorio. El resultado son los mismos datos que
// «Llevar en el móvil» (ruta.json), más lo necesario para volver a editarla (D.movil).
// VenB © José A. Jiménez (https://www.vivirenbici.es). Licencia CC BY-NC-SA 4.0.
"use strict";
const VenBPlan = (() => {
  const R = 6371008.8, PASO = 25, VENTANA = 150, UMBRAL = 3;
  const VELOCIDADES = { tramos: [[-0.02, 27], [0, 24], [0.01, 22], [0.02, 20], [0.03, 16], [0.04, 14], [0.05, 12], [0.06, 10]],
    resto: 8, fatiga_pct: 1, fatiga_cada: 0.2, fatiga_max_pct: 5, factor: 1 };
  // reglas de Randonneurs Mondiaux (las de datos.py)
  const LIMITES_BRM = { 200: 13.5, 300: 20, 400: 27, 600: 40, 1000: 75, 1200: 90 };
  const APERTURA = [[200, 34], [400, 32], [600, 30], [1000, 28], [1300, 26]], CIERRE = [[600, 15], [1000, 11.428], [1300, 13.333]];
  const TIPOS = { "": "—", salida: "Salida", cafe: "Café", comida: "Comida", dormir: "Dormir", agua: "Agua", cruce: "Cruce",
    peligro: "Peligro", interes: "Punto de interés", poblacion: "Población", panoramica: "Panorámica", puerto: "Puerto", llegada: "Llegada", otra: "Otra" };
  const RE_CONTROL = /^\s*(?:C|CP|PC|CONTROL)\s*[_\-. ]?\s*0*([0-9]+|[A-Z])(?:[_\-. ]+(.*))?$/i;

  const rad = g => g * Math.PI / 180;
  function dist(a1, o1, a2, o2) {
    const p1 = rad(a1), p2 = rad(a2), dp = p2 - p1, dl = rad(o2 - o1);
    const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  }
  function interp(xs, ys, x) {          // xs creciente
    if (x <= xs[0]) return ys[0];
    const n = xs.length;
    if (x >= xs[n - 1]) return ys[n - 1];
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xs[m] <= x) lo = m; else hi = m; }
    const f = (x - xs[lo]) / Math.max(xs[hi] - xs[lo], 1e-12);
    return ys[lo] + f * (ys[hi] - ys[lo]);
  }
  const norm = s => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const mayus = (t, fichero) => {
    let s = String(t).toUpperCase().replace(/Ñ/g, "\0").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\0/g, fichero ? "N" : "Ñ");
    if (fichero) s = s.replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "");
    return s.replace(/\s+/g, " ").trim();
  };
  const xmlEsc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ---------------------------------------------------------------- GPX
  function leerGPX(texto) {
    const doc = new DOMParser().parseFromString(texto, "application/xml");
    if (doc.getElementsByTagName("parsererror").length) throw new Error("El archivo no es un GPX válido.");
    const hijo = (el, n) => { for (const c of el.children) if (c.localName === n) return c; return null; };
    let pts = [...doc.getElementsByTagNameNS("*", "trkpt")];
    if (!pts.length) pts = [...doc.getElementsByTagNameNS("*", "rtept")];
    const lat = [], lon = [], ele = [];
    for (const p of pts) {
      const a = parseFloat(p.getAttribute("lat")), o = parseFloat(p.getAttribute("lon"));
      if (!isFinite(a) || !isFinite(o)) continue;
      if (lat.length && a === lat[lat.length - 1] && o === lon[lon.length - 1]) continue;      // repetidos
      const e = hijo(p, "ele");
      lat.push(a); lon.push(o); ele.push(e ? parseFloat(e.textContent) : NaN);
    }
    if (lat.length < 2) throw new Error("El GPX no trae ningún track (ni ruta) con puntos.");
    const wpts = [...doc.getElementsByTagNameNS("*", "wpt")].map(w => {
      const n = hijo(w, "name"), t = hijo(w, "type"), y = hijo(w, "sym");
      return { nombre: n ? n.textContent.trim() : "", tipo: t ? t.textContent.trim() : (y ? y.textContent.trim() : ""),
        sym: y ? y.textContent.trim() : "", lat: parseFloat(w.getAttribute("lat")), lon: parseFloat(w.getAttribute("lon")) };
    }).filter(w => isFinite(w.lat) && isFinite(w.lon));
    let nombre = "";
    for (const sel of ["trk", "rte", "metadata"]) {
      const el = doc.getElementsByTagNameNS("*", sel)[0], n = el && hijo(el, "name");
      if (n && n.textContent.trim()) { nombre = n.textContent.trim(); break; }
    }
    return { nombre, lat, lon, ele, wpts };
  }

  // altitudes de Open-Meteo (Copernicus DEM de 90 m) para los GPX sin <ele>: como mucho 100 puntos por consulta
  async function altitudesRed(lats, lons, progreso) {
    const out = new Array(lats.length).fill(NaN);
    const lotes = [];
    for (let i = 0; i < lats.length; i += 100) lotes.push(i);
    let hechos = 0;
    const uno = async i => {
      const la = lats.slice(i, i + 100).map(x => x.toFixed(5)).join(","), lo = lons.slice(i, i + 100).map(x => x.toFixed(5)).join(",");
      for (let intento = 0; intento < 3; intento++) {
        try {
          const r = await fetch(`https://api.open-meteo.com/v1/elevation?latitude=${la}&longitude=${lo}`);
          if (r.ok) { const j = await r.json(); (j.elevation || []).forEach((e, k) => { out[i + k] = e; }); break; }
        } catch (e) {}
        await new Promise(res => setTimeout(res, 800 * (intento + 1)));
      }
      hechos++; if (progreso) progreso(hechos / lotes.length);
    };
    let k = 0;
    await Promise.all(Array.from({ length: 3 }, async () => { while (k < lotes.length) await uno(lotes[k++]); }));
    return out;
  }

  // Douglas-Peucker en metros (proyección local): índices que se conservan
  function simplificar(lat, lon, tol) {
    const n = lat.length;
    if (n < 3) return [...Array(n).keys()];
    let s = 0; for (const a of lat) s += a;
    const c = Math.cos(rad(s / n));
    const x = lon.map(o => rad(o) * R * c), y = lat.map(a => rad(a) * R);
    const queda = new Uint8Array(n); queda[0] = queda[n - 1] = 1;
    const pila = [[0, n - 1]];
    while (pila.length) {
      const [a, b] = pila.pop();
      if (b - a < 2) continue;
      const dx = x[b] - x[a], dy = y[b] - y[a], l2 = dx * dx + dy * dy;
      let dmax = -1, k = -1;
      for (let i = a + 1; i < b; i++) {
        const px = x[i] - x[a], py = y[i] - y[a];
        let d;
        if (l2 < 1e-12) d = Math.hypot(px, py);
        else { const t = Math.max(0, Math.min(1, (px * dx + py * dy) / l2)); d = Math.hypot(px - t * dx, py - t * dy); }
        if (d > dmax) { dmax = d; k = i; }
      }
      if (dmax > tol) { queda[k] = 1; pila.push([a, k], [k, b]); }
    }
    const idx = []; queda.forEach((v, i) => { if (v) idx.push(i); });
    return idx;
  }

  function suavizar(e, ventana, paso) {
    const n = Math.max(1, Math.round(ventana / paso));
    if (n <= 1) return e.slice();
    const izq = n >> 1, der = n - 1 - izq, N = e.length, out = new Array(N);
    const v = i => e[Math.max(0, Math.min(N - 1, i))];
    let suma = 0;
    for (let j = -izq; j <= der; j++) suma += v(j);
    for (let i = 0; i < N; i++) { out[i] = suma / n; suma += v(i + der + 1) - v(i - izq); }
    return out;
  }

  // track listo para calcular: {nombre, trazo [[lat, lon, km]], ele (cada 25 m, suavizada), total_km, wpts, fuente}
  async function prepararTrack(texto, progreso) {
    const g = leerGPX(texto);
    const d = [0];
    for (let i = 1; i < g.lat.length; i++) d.push(d[i - 1] + dist(g.lat[i - 1], g.lon[i - 1], g.lat[i], g.lon[i]));
    const total = d[d.length - 1];
    if (total < 100) throw new Error("El track es demasiado corto.");
    const dr = []; for (let x = 0; x < total; x += PASO) dr.push(x); dr.push(total);
    const conEle = g.ele.filter(isFinite).length;
    let fuente, ele;
    if (conEle >= g.ele.length * 0.5) {
      const xs = [], ys = []; g.ele.forEach((e, i) => { if (isFinite(e)) { xs.push(d[i]); ys.push(e); } });
      ele = dr.map(x => interp(xs, ys, x)); fuente = "las del GPX";
    } else {
      if (!navigator.onLine) throw new Error("El GPX no trae altitudes y sin conexión no se pueden consultar. Inténtalo con cobertura.");
      const paso = Math.max(100, total / 8000), dm = []; for (let x = 0; x < total; x += paso) dm.push(x); dm.push(total);
      const em = await altitudesRed(dm.map(x => interp(d, g.lat, x)), dm.map(x => interp(d, g.lon, x)), progreso);
      const xs = [], ys = []; em.forEach((e, i) => { if (isFinite(e)) { xs.push(dm[i]); ys.push(e); } });
      if (xs.length < em.length * 0.5) throw new Error("El GPX no trae altitudes y no se han podido consultar en Internet. Inténtalo más tarde.");
      ele = dr.map(x => interp(xs, ys, x)); fuente = "las del modelo del terreno de Open-Meteo (el GPX no las trae)";
    }
    ele = suavizar(ele, VENTANA, PASO);
    const idx = simplificar(g.lat, g.lon, 1.5);
    const trazo = idx.map(i => [+g.lat[i].toFixed(6), +g.lon[i].toFixed(6), +(d[i] / 1000).toFixed(3)]);
    return { nombre: g.nombre, trazo, ele: ele.map(e => Math.round(e * 10) / 10), total_km: total / 1000, wpts: g.wpts, fuente };
  }

  // ---------------------------------------------------------------- utilidades sobre el track preparado
  function enKm(T, km) {         // [lat, lon, alt]
    const ks = T.trazo.map(t => t[2]);
    return [interp(ks, T.trazo.map(t => t[0]), km), interp(ks, T.trazo.map(t => t[1]), km), altEn(T, km)];
  }
  function altEn(T, km) {
    const f = km * 1000 / PASO, i = Math.max(0, Math.min(T.ele.length - 1, Math.floor(f)));
    const j = Math.min(T.ele.length - 1, i + 1);
    return T.ele[i] + (T.ele[j] - T.ele[i]) * Math.max(0, Math.min(1, f - i));
  }
  function kmMuestra(T, i) { return Math.min(i * PASO / 1000, T.total_km); }
  function ascenso(T, km0, km1) {
    const i0 = Math.ceil(km0 * 1000 / PASO - 1e-9), i1 = Math.min(T.ele.length - 1, Math.floor(km1 * 1000 / PASO + 1e-9));
    let sube = 0, ref = null;
    for (let i = i0; i <= i1; i++) {
      const v = T.ele[i];
      if (ref === null) { ref = v; continue; }
      if (v - ref >= UMBRAL) { sube += v - ref; ref = v; } else if (ref - v >= UMBRAL) ref = v;
    }
    return sube;
  }
  // km del track más cercano a un sitio, el primero a partir de `desde` (tramos de ida y vuelta); null si está a más de radio_m
  function kmCercano(T, lat, lon, desde = -1, radio = 300) {
    const t = T.trazo, cerca = [];
    for (let i = 0; i < t.length; i++) {
      const dd = dist(lat, lon, t[i][0], t[i][1]);
      if (dd < radio) cerca.push([t[i][2], dd]);
    }
    if (!cerca.length) {
      let m = Infinity, k = null;
      for (const p of t) { const dd = dist(lat, lon, p[0], p[1]); if (dd < m) { m = dd; k = p[2]; } }
      return { km: null, m, cercano: k };
    }
    const grupos = [];       // pasadas: puntos cercanos separados más de 2 km
    for (const c of cerca) { const g = grupos[grupos.length - 1]; if (g && c[0] - g[g.length - 1][0] <= 2) g.push(c); else grupos.push([c]); }
    const cands = grupos.map(g => g.reduce((a, b) => b[1] < a[1] ? b : a)[0]);
    const km = cands.find(k => k > desde);
    return { km: km ?? cands[0], m: 0, pasadas: cands };
  }

  // ---------------------------------------------------------------- hoja de ruta (XLSX, ODS o CSV)
  async function unzip(buf) {
    const v = new DataView(buf), u8 = new Uint8Array(buf);
    let e = -1;
    for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 70000); i--) if (v.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error("no es un ZIP");
    const n = v.getUint16(e + 10, true); let p = v.getUint32(e + 16, true);
    const td = new TextDecoder(), ficheros = {};
    for (let k = 0; k < n; k++) {
      const met = v.getUint16(p + 10, true), comp = v.getUint32(p + 20, true), ln = v.getUint16(p + 28, true),
        lx = v.getUint16(p + 30, true), lc = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
      const nombre = td.decode(u8.subarray(p + 46, p + 46 + ln));
      ficheros[nombre] = { met, comp, off };
      p += 46 + ln + lx + lc;
    }
    return async nombre => {
      const f = ficheros[nombre];
      if (!f) return null;
      const ini = f.off + 30 + v.getUint16(f.off + 26, true) + v.getUint16(f.off + 28, true);
      const datos = u8.subarray(ini, ini + f.comp);
      if (f.met === 0) return td.decode(datos);
      if (typeof DecompressionStream === "undefined") throw new Error("este navegador no sabe abrir hojas XLSX u ODS: usa CSV o actualiza el navegador");
      const s = new Blob([datos]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      return await new Response(s).text();
    };
  }
  const xml = t => new DOMParser().parseFromString(t, "application/xml");
  const porNombre = (el, n) => [...el.getElementsByTagNameNS("*", n)];
  function fechaExcel(n) { const d = new Date(Math.round((n - 25569) * 864e5)); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes()); }

  async function filasXLSX(buf) {
    const leer = await unzip(buf);
    const comp = [];
    const ss = await leer("xl/sharedStrings.xml");
    if (ss) for (const si of porNombre(xml(ss), "si")) comp.push(porNombre(si, "t").map(t => t.textContent).join(""));
    // fechas: estilos con formato de fecha (14–22, 45–47 o propios con d/m/y/h)
    const fechas = new Set();
    const st = await leer("xl/styles.xml");
    if (st) {
      const doc = xml(st), propios = {};
      porNombre(doc, "numFmt").forEach(f => { propios[f.getAttribute("numFmtId")] = f.getAttribute("formatCode") || ""; });
      const xfs = porNombre(doc, "cellXfs")[0];
      if (xfs) [...xfs.children].forEach((xf, i) => {
        const id = +xf.getAttribute("numFmtId");
        if ((id >= 14 && id <= 22) || (id >= 45 && id <= 47) || (propios[id] && /[dmyh]/i.test(propios[id].replace(/"[^"]*"|\[[^\]]*\]/g, "")))) fechas.add(i);
      });
    }
    let ruta = "xl/worksheets/sheet1.xml";
    const wb = await leer("xl/workbook.xml"), rels = await leer("xl/_rels/workbook.xml.rels");
    if (wb && rels) {
      const hs = porNombre(xml(wb), "sheet"), s1 = hs.find(h => !/hidden/i.test(h.getAttribute("state") || "")) || hs[0];      // la primera visible
      const rid = s1 && (s1.getAttribute("r:id") || s1.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id"));
      const rel = porNombre(xml(rels), "Relationship").find(r => r.getAttribute("Id") === rid);
      if (rel) { const t = rel.getAttribute("Target"); ruta = t.startsWith("/") ? t.slice(1) : "xl/" + t; }
    }
    const hoja = await leer(ruta);
    if (!hoja) throw new Error("no se encuentra la primera hoja");
    const filas = [];
    const col = ref => { let n = 0; for (const c of ref.replace(/[0-9]/g, "")) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
    for (const row of porNombre(xml(hoja), "row")) {
      const fila = [];
      for (const c of porNombre(row, "c")) {
        const i = col(c.getAttribute("r") || "A"), t = c.getAttribute("t"), vEl = porNombre(c, "v")[0], fEl = porNombre(c, "f")[0];
        let val = vEl ? vEl.textContent : "";
        if (t === "s") val = comp[+val] ?? "";
        else if (t === "inlineStr") val = porNombre(c, "t").map(x => x.textContent).join("");
        else if (t === "b") val = val === "1" ? "Sí" : "";
        else if (val !== "" && t !== "str" && t !== "e") { const num = +val; val = fechas.has(+(c.getAttribute("s") || 0)) && num > 1 ? fechaExcel(num) : num; }
        if (fEl && val === "") val = "=" + fEl.textContent;
        fila[i] = val;
      }
      filas.push(Array.from(fila, x => x ?? ""));
    }
    return filas;
  }
  async function filasODS(buf) {
    const leer = await unzip(buf), c = await leer("content.xml");
    if (!c) throw new Error("no es una hoja ODS");
    const doc = xml(c), tablas = porNombre(doc, "table");
    const todas = [];
    for (const t of tablas) {
      const filas = [];
      for (const row of porNombre(t, "table-row")) {
        const fila = [];
        for (const cel of [...row.children].filter(x => x.localName === "table-cell" || x.localName === "covered-table-cell")) {
          const rep = Math.min(+(cel.getAttributeNS("*", "number-columns-repeated") || cel.getAttribute("table:number-columns-repeated") || 1), 50);
          const tipo = cel.getAttribute("office:value-type");
          let v = porNombre(cel, "p").map(p => p.textContent).join("\n");
          if (tipo === "float" || tipo === "percentage") v = +cel.getAttribute("office:value");
          else if (tipo === "date") { const s = cel.getAttribute("office:date-value"); v = s ? new Date(s.length <= 10 ? s + "T00:00" : s) : v; }
          for (let k = 0; k < rep; k++) fila.push(v);
        }
        filas.push(fila);
      }
      if (filas.some(f => f.some(c => c !== "" && c != null))) todas.push(filas);
    }
    return todas;
  }
  function filasCSV(texto) {
    texto = texto.replace(/^﻿/, "");
    const muestra = texto.slice(0, 2048);
    const sep = [";", "\t", ","].map(s => [s, muestra.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
    const filas = []; let fila = [], campo = "", comillas = false;
    for (let i = 0; i < texto.length; i++) {
      const ch = texto[i];
      if (comillas) {
        if (ch === '"') { if (texto[i + 1] === '"') { campo += '"'; i++; } else comillas = false; } else campo += ch;
      } else if (ch === '"') comillas = true;
      else if (ch === sep) { fila.push(campo); campo = ""; }
      else if (ch === "\n" || ch === "\r") { if (ch === "\r" && texto[i + 1] === "\n") i++; fila.push(campo); filas.push(fila); fila = []; campo = ""; }
      else campo += ch;
    }
    if (campo || fila.length) { fila.push(campo); filas.push(fila); }
    return filas;
  }
  const SI_CONTROL = new Set(["si", "s", "x", "1", "yes", "y", "true", "verdadero", "control", "c"]);
  function idControl(t) {
    const s = String(t ?? "").trim();
    if (!s) return "";
    const m = s.match(/^(?:c|cp|pc|control)\s*[_\-. ]?\s*0*([0-9]+|[a-z])\b/i);
    if (m) return "C" + m[1].toUpperCase();
    if (/^[0-9]+$/.test(s)) return "C" + (+s);
    return s.toUpperCase().slice(0, 6);
  }
  function aFecha(v) {
    if (v instanceof Date) return isNaN(v) ? null : v;
    if (typeof v === "number") return v > 1 ? fechaExcel(v) : null;
    const m = String(v || "").match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})\D+(\d{1,2})[:h.](\d{2})/);
    if (!m) return null;
    const a = +m[3] < 100 ? 2000 + +m[3] : +m[3];
    return new Date(a, +m[2] - 1, +m[1], +m[4], +m[5]);
  }
  // hoja sencilla: Control, Ubicación y km (y Cierre, opcional); los títulos pueden ir tras unas filas de cabecera
  function puntosDeFilas(filas) {
    filas = filas.filter(f => f.some(c => c !== "" && c != null));
    if (!filas.length) throw new Error("la hoja está vacía");
    for (let n = 0; n < Math.min(10, filas.length); n++) {
      const ns = filas[n].map(norm);
      if (ns.some(c => /^(ubicacion|nombre|lugar|localidad|poblacion|punto)/.test(c)) && ns.some(c => /^(km|pk|kilometro)/.test(c))) { filas = filas.slice(n); break; }
    }
    const cab = filas[0].map(norm);
    const col = (...claves) => { for (const k of claves) { const i = cab.findIndex(c => c.startsWith(k)); if (i >= 0) return i; } return -1; };
    // «Nombre de la vía» solo en las filas sin población (4.38)
    const vias = cab.map((c, i) => /\b(via|carretera|calle)\b/.test(c) ? i : -1).filter(i => i >= 0);
    const nombres = ["ubicacion", "nombre", "lugar", "localidad", "poblacion", "punto"].flatMap(k => cab.map((c, i) => c.startsWith(k) && !vias.includes(i) ? i : -1).filter(i => i >= 0)).concat(vias);
    const iC = col("control", "cp"), iN = nombres.length ? nombres[0] : -1, saltados = [], km = k => String(k).replace(".", ","),
      iK = col("km totales", "km total", "pk", "km", "kilometro"), iX = col("cierre");
    if (iN < 0 || iK < 0) { const o = puntosDeOrganizador(filas); if (o) return o; }
    if (iN < 0 || iK < 0) throw new Error("necesita columnas de nombre (Ubicación) y de km; la primera fila dice: " + filas[0].filter(Boolean).join(", "));
    const puntos = [];
    for (const f of filas.slice(1)) {
      const k = parseFloat(String(f[iK] ?? "").replace(",", "."));
      const nombre = nombres.map(i => String(f[i] ?? "").trim()).find(Boolean);
      if (!isFinite(k) || !nombre) continue;
      const bruto = iC >= 0 ? f[iC] : "";
      let ctrl = SI_CONTROL.has(norm(bruto)) ? "?" : idControl(bruto);
      if (["no", "n", "0", "false", "falso"].includes(norm(bruto))) ctrl = "";
      const cx = iX >= 0 && !(typeof f[iX] === "string" && f[iX].startsWith("=")) ? aFecha(f[iX]) : null;
      // km que retroceden: se queda el control; entre dos iguales, el primero
      const ult = () => puntos[puntos.length - 1];
      if (ctrl) while (puntos.length && k < ult().km_hoja && !ult().control) { const p = puntos.pop(); saltados.push(`«${p.nombre}» (km ${km(p.km_hoja)}, junto al ${km(k)})`); }
      if (puntos.length && k < ult().km_hoja) { saltados.push(`«${nombre}» (km ${km(k)}, junto al ${km(ult().km_hoja)})`); continue; }
      puntos.push({ nombre, km_hoja: k, control: ctrl, cierre: cx ? cx.toISOString() : null, tipo: "" });
    }
    if (!puntos.length) throw new Error("no se han encontrado puntos (filas con nombre y km)");
    if (!puntos.some(p => p.control)) { const o = puntosDeOrganizador(filas); if (o && o.some(p => p.control)) return o; }
    let n = 0; for (const p of puntos) if (p.control === "?") p.control = "C" + (++n);
    if (saltados.length) puntos.avisos = [`La hoja tiene km que retroceden: no se ha incluido ${saltados.join(", ")}. Revísala y, si hace falta, añade el punto a mano.`];
    return puntos;
  }
  // hoja de un organizador (4.38): el impreso del ACP (Contr. / LOCATION / TOTAL…), el de las SR, o LOCALIDADES / KM TOTAL.
  // Los controles van marcados con «C» a la izquierda del nombre, con «(C.3)» o con la palabra CONTROL. Como hoja_pdf.leer_tabla
  const COL_NOMBRE = /^(localidad|poblacion|lugar|ubicacion|location|localite|puntos? de paso|controles)/, MARCA = /^\s*(?:C|CP|PC|CONTROL)\s*\.?\s*(\d*|F)\s*$/i;
  const CONECTORES = new Set(["de", "del", "la", "las", "los", "el", "y", "e", "a", "con", "en"]);
  const tituloDe = t => t.toLowerCase().split(/\s+/).filter(Boolean).map((p, i) => /\d/.test(p) || p === "ffcc" || (p.length <= 3 && !/[aeiouáéíóú]/.test(p)) ? p.toUpperCase() : i && CONECTORES.has(p) ? p : p[0].toUpperCase() + p.slice(1)).join(" ");
  function nombreDeHoja(bruto) {
    const t = String(bruto).replace(/\(\s*C\.?\s*([0-9]+|[A-Z])\b\s*\)?/i, "").replace(/\n/g, " ").replace("FF.CC", "FFCC").replace(/^\s*\.\s*|\(\s*CONTROL\s*\)/g, " ");
    const k = t.search(/\.\s*\S|\s*-\s+(?:seguir|tomar|continuar|volver)\b|\s+(?:seguir|tomar) (?:direc|en|hasta|hacia)\b|,\s*seguir direc/i), corto = k < 0 ? t : t.slice(0, k);
    return tituloDe((corto.trim().length > 3 ? corto : t.split(/\.\s+(?=seguir|tomar|continuar|volver)/i)[0]).replace(/\s+/g, " ").replace(/^[ .-]+|[ .-]+$/g, ""));
  }
  function puntosDeOrganizador(filas) {
    const num = v => typeof v === "number" ? v : /^\s*\d+([.,]\d+)?\s*$/.test(String(v ?? "")) ? parseFloat(String(v).replace(",", ".")) : NaN;
    let iN = -1, iK = -1; const pts = [], saltados = [];
    filas.forEach((f, n) => {
      const ns = Array.from(f, c => norm(c)), a = ns.findIndex(c => COL_NOMBRE.test(c));
      if (a >= 0) {
        const sig = Array.from(filas[n + 1] || [], c => norm(c)), dos = Array.from({ length: Math.max(ns.length, sig.length) }, (_, i) => `${ns[i] || ""} ${sig[i] || ""}`);
        let b = -1; for (const k of ["km total", "total", "km tot", "km acum", "acumulad", "pk"]) if ((b = dos.findIndex(c => c.includes(k))) >= 0) break;
        if (b >= 0) { iN = a; iK = b; return; }
      }
      const k = iN < 0 ? NaN : Math.round(num(f[iK]) * 100) / 100, bruto = String(f[iN] ?? "").trim();
      if (!isFinite(k) || !bruto) return;
      const nombre = nombreDeHoja(bruto), ult = pts[pts.length - 1];
      if (ult && k < ult.km_hoja) { if (k > 0) saltados.push(`«${nombre}» (km ${String(k).replace(".", ",")}, después del ${String(ult.km_hoja).replace(".", ",")})`); return; }
      pts.push({ nombre, km_hoja: k, control: "", cierre: null, tipo: "", _p: /\(\s*C\.?\s*([0-9]+|[A-Z])\b/i.test(bruto), _c: f.slice(0, iN).some(c => MARCA.test(String(c ?? "").split("\n").pop())), _t: /\bCONTROL\b/.test(bruto) });
    });
    if (pts.length < 3) return null;
    const via = ["_p", "_c", "_t"].find(v => pts.filter(p => p[v]).length >= 2); let n = 0;
    if (via) { pts[0][via] = pts[pts.length - 1][via] = true; pts.forEach(p => { if (p[via]) p.control = "C" + (++n); }); }
    const r = pts.filter((p, i) => p.control || !i || p.km_hoja > pts[i - 1].km_hoja).map(({ _p, _c, _t, ...p }) => p);
    const texto = filas.slice(0, 30).map(f => Array.from(f, c => c ?? "").join(" ")).join(" ");
    r.sr = r[r.length - 1].km_hoja >= KM_SR && /ROUTE\s+NAME\s*:?\s*S\.?\s?R\b|\bS\.?\s?R\.?\s*-?\s*600|SUPER\s+RANDONN[ÉE]E/i.test(texto);
    r.avisos = saltados.length ? [`La hoja tiene km que retroceden: no se ha incluido ${saltados.join(", ")}. Revísala y, si hace falta, añade el punto a mano.`] : [];
    return r;
  }
  async function leerHoja(fichero) {
    const ext = (fichero.name.match(/\.([a-z0-9]+)$/i) || [, ""])[1].toLowerCase();
    if (ext === "pdf" || ext === "odt" || ext === "docx") throw new Error("las hojas de organizador en PDF o documento solo las lee VenB de escritorio. Aquí, una hoja de cálculo (XLSX, ODS o CSV) con las columnas Control, Ubicación y km");
    let filas;
    if (ext === "xlsx" || ext === "xlsm") filas = await filasXLSX(await fichero.arrayBuffer());
    else if (ext === "ods") {
      const hojas = await filasODS(await fichero.arrayBuffer()); let fallo = new Error("la hoja está vacía");
      for (const h of hojas) try { return puntosDeFilas(h); } catch (e) { if (h === hojas[0]) fallo = e; }      // la primera que se pueda leer
      throw fallo;
    }
    else if (ext === "csv" || ext === "txt") filas = filasCSV(await fichero.text());
    else throw new Error("formato no admitido: usa XLSX, ODS o CSV");
    return puntosDeFilas(filas);
  }

  // ---------------------------------------------------------------- puntos de partida
  // tipo de punto de VenB según el tipo del waypoint (los del creador de rutas de Garmin Connect, <type>, o los símbolos
  // de los GPS, <sym>) y, si no dice nada, palabras claras del nombre («Fuente…», «Mirador…», «Puerto de…»)
  const TIPOS_WPT = [
    ["agua", /\b(water|drinking|agua|fuente|font)\b/],
    ["comida", /\b(food|restaurant|comida|restaurante|fast food|meal)\b/],
    ["cafe", /\b(cafe|coffee|bar|convenience|shopping|store|shop|tienda|aid station|avituallamiento|gas station|gasolinera)\b/],
    ["dormir", /\b(lodging|hotel|hostel|campground|campsite|camping|shelter|albergue|refugio|dormir)\b/],
    ["puerto", /\b(summit|hors category|(first|second|third|fourth) category|puerto|collado|alto|cima|pico|mountain pass|col)\b/],
    ["peligro", /\b(danger|alert|obstacle|first aid|peligro|caution|warning)\b/],
    ["panoramica", /\b(scenic|viewpoint|overlook|mirador|panoramica)\b/],
    ["poblacion", /\b(city|town|village|pueblo)\b/],
    ["cruce", /\b(left|right|fork|turn|straight|crossing|navaid|cruce|desvio)\b/],
    ["interes", /\b(museum|castle|monument|church|castillo|ermita|museo|monumento|interes)\b/],
  ];
  function tipoWaypoint(w) {
    const t = norm((w.tipo || "") + " " + (w.sym || "")).replace(/_/g, " ");
    for (const [k, re] of TIPOS_WPT) if (re.test(t)) return k;
    const n = norm(w.nombre).replace(/_/g, " ");
    if (/^(fuente|font)\b/.test(n)) return "agua";
    if (/^(mirador)\b/.test(n)) return "panoramica";
    if (/^(puerto|collado|alto) de\b/.test(n)) return "puerto";
    return "";
  }
  // los waypoints del GPX como puntos (sin hoja): en su km del track, en orden; los «C1…», controles
  function puntosDeWaypoints(T) {
    // en el orden del GPX (VenB y Garmin los guardan en el orden de la ruta): en los tramos de ida y vuelta y en las
    // rutas circulares, cada uno en la primera pasada a partir del anterior; la salida y la llegada, en los extremos
    const out = [], lejos = [];
    let desde = -1;
    for (const w of T.wpts) {
      const m = w.nombre.match(RE_CONTROL), tipo = w.tipo.toUpperCase(), n = norm(m ? (m[2] || "") : w.nombre);
      const inicio = tipo === "SEGMENT START" || /^(salida|inicio|start)\b/.test(n);
      const fin = tipo === "SEGMENT END" || /^(llegada|final|fin|meta|finish)\b/.test(n);
      const r = kmCercano(T, w.lat, w.lon, desde, 1000);
      if (r.km == null) { lejos.push(w.nombre); continue; }
      let km = r.km;
      if (inicio && r.pasadas && r.pasadas[0] < 0.5) km = 0;
      else if (fin && r.pasadas && T.total_km - r.pasadas[r.pasadas.length - 1] < 0.5) km = T.total_km;
      else if (!(km > desde) && r.pasadas) km = r.pasadas[0];
      if (km > desde) desde = km;
      let control = "", nombre = w.nombre;
      if (m) { control = "C" + m[1].toUpperCase(); nombre = (m[2] || "").trim() || w.nombre; }
      else if (tipo === "CHECKPOINT") control = "?";
      out.push({ nombre: nombre || "Punto", km_hoja: +km.toFixed(2), km: +km.toFixed(2), control, cierre: null,
        tipo: inicio ? "salida" : fin ? "llegada" : tipoWaypoint(w), gps: true });
    }
    out.sort((a, b) => a.km_hoja - b.km_hoja);
    let n = Math.max(0, ...out.map(p => +(p.control.match(/^C(\d+)$/) || [, 0])[1]));
    for (const p of out) if (p.control === "?") p.control = "C" + (++n);
    out.lejos = lejos;          // waypoints a más de 1 km del track: no se usan
    return out;
  }
  // los km de la hoja se llevan al GPX: con los waypoints de control («C3…») como anclas o, si no hay, en proporción
  function ajustarKm(T, puntos) {
    const avisos = [];
    if (puntos.every(p => p.km != null)) return avisos;
    const hojaFin = Math.max(...puntos.map(p => p.km_hoja), 0) || 1;
    const wpts = {};
    for (const w of T.wpts) { const m = w.nombre.match(RE_CONTROL); if (m && !wpts["C" + m[1].toUpperCase()]) wpts["C" + m[1].toUpperCase()] = w; }
    const anclas = []; let ultimo = -1;
    for (const p of puntos) {
      if (p.gps || p.km != null || !p.control || !wpts[p.control]) continue;
      const w = wpts[p.control], r = kmCercano(T, w.lat, w.lon, ultimo);
      if (r.km == null) { avisos.push(`${p.control}: su waypoint está a ${Math.round(r.m)} m del track; no se usa.`); continue; }
      if (r.km <= ultimo) continue;
      anclas.push([p.km_hoja, r.km]); ultimo = r.km;
    }
    let h = [0], g = [0];
    for (const [kh, kg] of anclas.sort((a, b) => a[0] - b[0])) if (h[h.length - 1] < kh && kh < hojaFin && g[g.length - 1] < kg && kg < T.total_km) { h.push(kh); g.push(kg); }
    h.push(hojaFin); g.push(T.total_km);
    const aGpx = h.length > 2 ? (k => interp(h, g, k)) : (k => k * T.total_km / hojaFin);
    for (const p of puntos) if (p.km == null) p.km = Math.min(p.gps ? p.km_hoja : aGpx(p.km_hoja), T.total_km);
    if (h.length > 2) avisos.push(`Kilómetros de la hoja ajustados al track con ${h.length - 2 === 1 ? "un waypoint" : h.length - 2 + " waypoints"} de control del GPX.`);
    else if (Math.abs(T.total_km - hojaFin) / hojaFin > 0.01 && puntos.some(p => !p.gps)) avisos.push(`La hoja termina en el km ${hojaFin.toFixed(1).replace(".", ",")} y el track mide ${T.total_km.toFixed(1).replace(".", ",")}: los km de la hoja se ajustan en proporción.`);
    return avisos;
  }

  // ---------------------------------------------------------------- reglas y cálculo
  function horasTramos(km, tramos) {
    let h = 0, desde = 0;
    for (const [hasta, v] of tramos) { const t = Math.min(km, hasta) - desde; if (t <= 0) break; h += t / v; desde = hasta; }
    if (km > desde) h += (km - desde) / tramos[tramos.length - 1][1];
    return h;
  }
  // Super Randonnée (4.38): 600 km o más en 60 h; sin horas de control, el cierre de cada uno va en proporción a la distancia
  const FACTOR_SR = 0.95;         // como FACTOR_SR de datos.py: en una SR, todos los tramos algo más despacio
  const LIMITE_SR = 60, KM_SR = 585, esSR = t => /(?:^|[^a-zá-ú])SR(?:\s*-?600)?(?:[^a-zá-ú0-9]|$)|super\s*randonn[ée]e/i.test(String(t || "").replace(/_/g, " "));
  const mediaSB = d => d < 1300 ? 13.333 : d < 1900 ? 12 : 10;
  const limiteOficial = d => LIMITES_BRM[d] ?? Math.round(d / mediaSB(d) * 1e4) / 1e4;
  function horasBRM(km, distancia, final) {
    const lim = limiteOficial(distancia), ap = horasTramos(Math.min(km, distancia), APERTURA);
    const ci = final || km >= distancia ? lim : km <= 60 ? km / 20 + 1 : distancia > 1200 ? Math.min(km / mediaSB(distancia), lim) : Math.min(horasTramos(km, CIERRE), lim);
    return [Math.round(ap * 60) / 60, Math.round(ci * 60) / 60];
  }
  function distanciaNominal(km) { const c = Object.keys(LIMITES_BRM).map(Number).filter(d => d <= km * 1.05); return c.length ? Math.max(...c) : null; }
  const velBase = (p, V) => { const t = V.tramos; for (let i = 0; i < t.length; i++) if (p < t[i][0] || (i === t.length - 1 && p <= t[i][0])) return t[i][1]; return V.resto; };
  const fatiga = (f, V) => 1 - Math.min(Math.floor(f / (V.fatiga_cada || 1) + 1e-6) * V.fatiga_pct, V.fatiga_max_pct) / 100;

  // P: {nombre, salida ("AAAA-MM-DDTHH:MM" o ""), modalidad ("libre" | "brm"), distancia (BRM), ritmo ("media" | "objetivo"),
  //     media (km/h en movimiento), objetivo_h, parada (min en cada control), puntos [{nombre, km_hoja, control, cierre, tipo, parada}]}
  function construir(T, P) {
    const avisos = [];
    let pts = P.puntos.map(p => Object.assign({}, p));
    avisos.push(...ajustarKm(T, pts));
    pts.sort((a, b) => a.km - b.km);
    // salida y final: si la hoja no los trae en los extremos, se añaden
    const total = T.total_km;
    if (!pts.length || pts[0].km > 0.3) pts.unshift({ nombre: "Salida", km: 0, control: "", tipo: "salida", auto: true });
    else pts[0].km = 0;
    const ul = pts[pts.length - 1];
    if (pts.length < 2 || total - ul.km > 0.3) pts.push({ nombre: "Final", km: total, control: "", tipo: "llegada", auto: true });
    else ul.km = total;
    if (!pts[0].tipo) pts[0].tipo = "salida";
    if (!pts[pts.length - 1].tipo) pts[pts.length - 1].tipo = "llegada";
    const brm = P.modalidad === "brm" && P.distancia ? +P.distancia : null, sr = P.modalidad === "sr", lim = brm ? limiteOficial(brm) : sr ? LIMITE_SR : null;
    if (lim) {                      // en un BRM, la salida y el final son controles
      for (const p of [pts[0], pts[pts.length - 1]]) if (!p.control) p.control = "?";
    }
    {                               // controles C1, C2… por orden (los de la hoja con otro nombre, como «CF», se conservan)
      const c = pts.filter(p => p.control);
      if (c.every(p => /^(C\d+|\?)$/.test(p.control))) c.forEach((p, i) => { p.control = "C" + (i + 1); });
      else { let n = 0; const usados = new Set(c.map(p => p.control)); c.forEach(p => { if (p.control === "?") { while (usados.has("C" + (++n))); p.control = "C" + n; } }); }
    }
    const V = JSON.parse(JSON.stringify(VELOCIDADES));
    let asc = 0;
    const out = pts.map((p, i) => {
      const [lat, lon, alt] = enKm(T, p.km);
      const prev = i ? pts[i - 1] : null;
      const km_tramo = prev ? p.km - prev.km : 0, asc_tramo = prev ? ascenso(T, prev.km, p.km) : 0;
      asc += asc_tramo;
      const control = p.control || "";
      const parada = p.parada != null && p.parada !== "" ? +p.parada : null;
      return { nombre: p.nombre, control, destacado: !!control || !!p.tipo, km: +p.km.toFixed(3), km_tramo: +km_tramo.toFixed(3),
        lat, lon, alt: Math.round(alt * 10) / 10, asc_tramo: Math.round(asc_tramo * 10) / 10, asc_total: Math.round(asc * 10) / 10,
        pendiente: km_tramo > 0 ? asc_tramo / (1000 * km_tramo) : 0, tipo: p.tipo || "", parada,
        cierre_hoja: lim ? null : (p.cierre || null), apertura_hoja: null, cierre_h: null, apertura_h: null };
    });
    if (brm) out.forEach((p, i) => {
      const fin = i === out.length - 1, [ap, ci] = horasBRM(pts[i].km_hoja ?? p.km, brm, fin);   // km de la hoja, como en VenB
      if (p.control || fin) p.cierre_h = ci;
      if (p.control && i) p.apertura_h = ap;
    });
    if (sr) out.forEach((p, i) => { if (p.control || i === out.length - 1) p.cierre_h = i ? Math.round(LIMITE_SR * p.km / total * 60) / 60 : 0; });
    // ritmo: la tabla de velocidades escalada a la media pedida (en movimiento) o al tiempo objetivo (con paradas)
    let t1 = 0;
    out.forEach((p, i) => { if (i) t1 += p.km_tramo / (velBase(p.pendiente, V) * fatiga(p.km / total, V)); });
    const defecto = Math.max(0, +P.parada || 0);
    const paradas = out.reduce((s, p, i) => s + (i && i < out.length - 1 ? (p.parada ?? (p.control ? defecto : 0)) : 0), 0) / 60;
    if (P.ritmo === "objetivo" && +P.objetivo_h > 0) {
      const mov = +P.objetivo_h - paradas;
      if (mov <= 0.1) throw new Error("El tiempo objetivo no llega ni para las paradas.");
      V.factor = t1 / mov;
    } else V.factor = (+P.media > 0 ? +P.media : 20) / (total / t1);
    const mov = t1 / V.factor;
    if (lim && mov + paradas > lim) avisos.push(`A ese ritmo no llegas dentro del tiempo límite ${brm ? "del BRM " + brm : "de la Super Randonnée"} (${lim} h).`);
    if (sr && total < KM_SR) avisos.push("Una Super Randonnée tiene 600 km o más: revisa el tipo de ruta.");
    const libre = !lim, conObjetivo = libre && P.ritmo === "objetivo" && +P.objetivo_h > 0;
    const D = {
      nombre: P.nombre || T.nombre || "Mi ruta", subtitulo: "", salida: P.salida ? P.salida + ":00" : new Date().toISOString().slice(0, 16) + ":00",
      limite_h: lim ? lim : conObjetivo ? +P.objetivo_h : Math.round((mov + paradas) * 100) / 100,
      parada_defecto: defecto,
      horario: { salida: !!P.salida, limite: !!lim || conObjetivo, objetivo: libre },
      puerto: false, desnivel_puerto: null, tramo_km: null,
      total_km: total, total_asc: Math.round(asc * 10) / 10,
      track: [], puntos: out, trazo: T.trazo, velocidades: V, base: espana(T) ? "ign_mtn" : "topo",
      sr, infografia: null, promotor: null, ficha: false, firme: T.firme || null,
      // para volver a editarla en el móvil: el track preparado y lo elegido (4.1)
      movil: { version: 1, paso: PASO, ele: T.ele, nombre_gpx: T.nombre, fuente: T.fuente, wpts: T.wpts, P: JSON.parse(JSON.stringify(P)) },
    };
    const paso = Math.round(250 / PASO);
    for (let i = 0; i < T.ele.length; i += paso) { const k = kmMuestra(T, i), [a, o] = enKm(T, k); D.track.push([+a.toFixed(5), +o.toFixed(5), T.ele[i], +k.toFixed(3)]); }
    const k = total, [a, o] = enKm(T, k);
    if (D.track[D.track.length - 1][3] < k - 0.001) D.track.push([+a.toFixed(5), +o.toFixed(5), T.ele[T.ele.length - 1], +k.toFixed(3)]);
    return { D, avisos, mov, paradas, media_sr: total / t1 * FACTOR_SR };
  }
  // ¿la ruta está en España (península, Baleares, Canarias)? Para el mapa del IGN
  function espana(T) {
    const en = (a, o) => (a > 35.9 && a < 43.9 && o > -9.5 && o < 4.4) || (a > 27.5 && a < 29.5 && o > -18.3 && o < -13.3);
    const t = T.trazo; return en(t[0][0], t[0][1]) && en(t[t.length >> 1][0], t[t.length >> 1][1]);
  }
  // track preparado desde una ruta creada en el móvil (para editarla)
  function trackDe(D) {
    const m = D.movil;
    return { nombre: m.nombre_gpx || D.nombre, trazo: D.trazo, ele: m.ele, total_km: D.total_km, wpts: m.wpts || [], fuente: m.fuente || "", firme: D.firme || null };
  }

  // ---------------------------------------------------------------- firme (4.10): el de generador/firme.py
  const ASFALTO = new Set(["asphalt", "paved", "concrete", "concrete:plates", "concrete:lanes", "paving_stones", "sett", "cobblestone",
    "unhewn_cobblestone", "metal", "chipseal", "bricks"]);
  const TIERRA = new Set(["unpaved", "gravel", "fine_gravel", "compacted", "dirt", "earth", "ground", "grass", "sand", "mud", "pebblestone",
    "rock", "woodchips", "grass_paver", "clay", "stepping_stones"]);
  const VIAS_ASFALTO = new Set(["motorway", "trunk", "primary", "secondary", "tertiary", "unclassified", "residential", "living_street",
    "service", "motorway_link", "trunk_link", "primary_link", "secondary_link", "tertiary_link", "cycleway", "pedestrian", "road", "busway"]);
  const VIAS_TIERRA = new Set(["track", "path", "bridleway", "footway"]);
  const OVERPASS = ["https://overpass-api.de/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];
  function tipoVia(t) {
    const s = String(t.surface || "").split(";")[0].trim(), h = t.highway || "";
    if (ASFALTO.has(s)) return "asfalto";
    if (TIERRA.has(s)) return "tierra";
    if (h === "track") return t.tracktype === "grade1" ? "asfalto" : "tierra";
    if (VIAS_ASFALTO.has(h)) return "asfalto";
    if (VIAS_TIERRA.has(h)) return "tierra";
    return "?";
  }
  // Trato a los servidores (4.15), como generador/osm.py: tras un 429, ese servidor descansa al menos 30 s; con otros
  // fallos, una espera creciente; un veto («permanently banned», que llega con código 200) lo aparta del todo
  const descanso = new Map(), vetados = new Set(), dormir = ms => new Promise(res => setTimeout(res, ms));
  async function overpass(q) {
    let fallido = -1;
    for (let i = 0; i < 4; i++) {
      const orden = OVERPASS.map((u, j) => OVERPASS[(fallido + 1 + j) % OVERPASS.length]).filter(u => !vetados.has(u));
      if (!orden.length) break;
      const falta = u => Math.max(0, (descanso.get(u) || 0) - Date.now());
      const url = orden.reduce((a, u) => Math.max(1500, falta(u)) < Math.max(1500, falta(a)) ? u : a);      // por la pausa normal no se cambia de servidor
      if (falta(url)) await dormir(falta(url));
      let seg = 5 * 2 ** i;
      try {
        const r = await fetch(url, { method: "POST", body: new URLSearchParams({ data: q }) });
        if (r.ok) {
          const t = await r.text();
          if (/permanently banned/i.test(t.slice(0, 2000))) vetados.add(url);
          else {
            const d = JSON.parse(t);
            if (Array.isArray(d.elements) && !/error|timed out/i.test(d.remark || "")) { descanso.set(url, Date.now() + 1500); return d; }
          }
        } else if (r.status === 429) seg = Math.min(300, Math.max(30 * 2 ** i, +r.headers.get("Retry-After") || 0));
      } catch (e) {}
      descanso.set(url, Date.now() + seg * 1000); fallido = OVERPASS.indexOf(url);
      if (i < 3) await dormir(2000 * (i + 1));
    }
    throw new Error("OpenStreetMap no responde");
  }
  // {tramos: [[km0, km1, tipo]], km: {tipo: km}} o null (sin conexión o sin respuesta)
  async function firme(T, progreso) {
    const t = T.trazo, idx = simplificar(t.map(q => q[0]), t.map(q => q[1]), 10), vias = new Map(), TROZO = 150;
    const trozos = [];
    for (let i = 0; i < idx.length; i += TROZO - 1) { const tr = idx.slice(i, i + TROZO); if (tr.length > 1 || !i) trozos.push(tr); }
    let n = 0;
    for (const tr of trozos) {
      const q = `[out:json][timeout:120];way(around:20,${tr.map(j => t[j][0].toFixed(5) + "," + t[j][1].toFixed(5)).join(",")})["highway"];out tags geom;`;
      let d;
      try { d = await overpass(q); } catch (e) { return null; }
      for (const el of d.elements || []) if (el.type === "way" && el.geometry) vias.set(el.id, el);
      if (progreso) progreso(++n / trozos.length);
    }
    if (!vias.size) return null;
    const lat0 = rad(t[0][0]), mx = 111320 * Math.cos(lat0), my = 110540, C = 60, rej = new Map();
    for (const v of vias.values()) {
      const ti = tipoVia(v.tags || {}), g = v.geometry;
      for (let i = 1; i < g.length; i++) {
        const ax = g[i - 1].lon * mx, ay = g[i - 1].lat * my, bx = g[i].lon * mx, by = g[i].lat * my;
        for (let cx = Math.floor(Math.min(ax, bx) / C) - 1; cx <= Math.floor(Math.max(ax, bx) / C) + 1; cx++)
          for (let cy = Math.floor(Math.min(ay, by) / C) - 1; cy <= Math.floor(Math.max(ay, by) / C) + 1; cy++) {
            const k = cx + "," + cy; if (!rej.has(k)) rej.set(k, []); rej.get(k).push([ax, ay, bx, by, ti]);
          }
      }
    }
    const kms = [], tipos = [];
    for (let i = 0; i < T.ele.length; i++) {
      const k = kmMuestra(T, i), [la, lo] = enKm(T, k), px = lo * mx, py = la * my;
      let mejor = "?", dmin = 25 * 25;
      for (const [ax, ay, bx, by, ti] of rej.get(Math.floor(px / C) + "," + Math.floor(py / C)) || []) {
        const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, f = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
        const d = (ax + f * dx - px) ** 2 + (ay + f * dy - py) ** 2;
        if (d < dmin) { dmin = d; mejor = ti; }
      }
      kms.push(k); tipos.push(mejor);
    }
    // tramos; los de menos de 100 m (cruces, puentes) se suman al anterior
    const tr = [];
    kms.forEach((k, i) => { const u = tr[tr.length - 1]; if (u && u[2] === tipos[i]) u[1] = k; else { if (u) u[1] = k; tr.push([k, k, tipos[i]]); } });
    const limpio = [];
    for (const x of tr) { const u = limpio[limpio.length - 1]; if (u && (x[1] - x[0] < 0.1 || u[2] === x[2])) u[1] = x[1]; else limpio.push(x); }
    if (limpio.length > 1 && limpio[0][1] - limpio[0][0] < 0.1) { limpio[1][0] = limpio[0][0]; limpio.shift(); }
    const km = {}; for (const [a, b, ti] of limpio) km[ti] = Math.round(((km[ti] || 0) + b - a) * 10) / 10;
    return { tramos: limpio.map(([a, b, ti]) => [+a.toFixed(3), +b.toFixed(3), ti]), km };
  }

  // ---------------------------------------------------------------- nombres de 15 letras para Garmin (4.15)
  // El mismo criterio que venb/nombre_corto.py: si se cambia uno, cambiar el otro.
  const MAX_GARMIN = 15, VACIAS = new Set(["DE", "DEL", "LA", "LAS", "EL", "LOS", "Y", "A", "AL", "EN"]);
  const ABREV = { PUERTO: "PTO", SANTA: "STA", SANTO: "STO", SAN: "S.", FUENTE: "FTE", CARRETERA: "CTRA", ESTACION: "EST",
    "ESTACIÓN": "EST", GASOLINERA: "GASOL", AVITUALLAMIENTO: "AVITU", CONTROL: "CTRL", COLLADO: "COL", CASTILLO: "CAST",
    MIRADOR: "MIR", EMBALSE: "EMB", NUESTRA: "NTRA", "SEÑORA": "SRA", ERMITA: "ERM", CAMINO: "CNO", AVENIDA: "AVDA",
    PLAZA: "PZA", GENERAL: "GRAL", HOSTAL: "HTAL", RESTAURANTE: "REST", CRUCE: "CRUCE", PUEBLA: "PBLA", VILLANUEVA: "VVA",
    INFORMACION: "INFO", "INFORMACIÓN": "INFO" };
  function nombreCorto(texto, maximo = MAX_GARMIN) {
    texto = String(texto || "").trim().replace(/\s+/g, " ");
    if (texto.length <= maximo) return texto;
    const m = texto.match(/^([A-Za-z]{1,3}\d+_)(.*)$/), pre = m ? m[1] : "", cabe = maximo - pre.length;
    let pal = (m ? m[2] : texto).split(" ");
    const largo = () => pal.join(" ").length, caso = (o, n) => o === o.toUpperCase() ? n : n[0] + n.slice(1).toLowerCase();
    if (largo() > cabe) { const q = pal.filter((w, i) => i === 0 || !VACIAS.has(w.toUpperCase())); if (q.length) pal = q; }
    for (let i = 0; i < pal.length && largo() > cabe; i++) { const a = ABREV[pal[i].toUpperCase()]; if (a) pal[i] = caso(pal[i], a); }
    while (largo() > cabe) {
      let i = -1;
      pal.forEach((w, j) => { if (w.length > 4 && !w.endsWith(".") && (i < 0 || w.length > pal[i].length)) i = j; });
      if (i < 0) break;
      pal[i] = pal[i].slice(0, Math.max(3, pal[i].length - (largo() - cabe) - 1)) + ".";
    }
    return (pre + pal.join(" ")).slice(0, maximo).trimEnd();
  }
  // nombres de los waypoints tal como van en el GPX (para elegir los cortos antes de enviarlo a Garmin)
  function nombresWaypoints(D) { return D.puntos.map(p => (p.control ? p.control + "_" : "") + mayus(p.nombre)); }

  // ---------------------------------------------------------------- GPX con waypoints (cualquier ruta de VenB)
  // nombres (4.15, opcional): {nombre del GPX: nombre que se usa en su lugar}, para Garmin
  function gpxConWaypoints(D, nombres) {
    const pts = D.puntos, n = pts.length;
    // BRM: el de la ruta creada aquí o, en las de VenB, el que corresponde al cierre del final (su tiempo límite)
    const P = D.movil && D.movil.P, fin = pts[n - 1].cierre_h;
    const dist = P ? (P.modalidad === "brm" ? +P.distancia : null)
      : fin != null ? (+Object.keys(LIMITES_BRM).find(d => Math.abs(LIMITES_BRM[d] - fin) < 0.01) || null) : null;
    const prefijo = P && P.modalidad === "sr" ? "SR" + Math.round(D.total_km) : dist ? "BRM" + dist : "RUTA" + Math.round(D.total_km);
    const nombre = `${prefijo}_${mayus(pts[0].nombre, true) || "SALIDA"}_WP.gpx`;
    const kmT = D.track.map(t => t[3]), eleT = D.track.map(t => t[2]);
    const wpts = pts.map((p, i) => {
      const tipo = i === 0 ? "SEGMENT START" : i === n - 1 ? "SEGMENT END" : p.control ? "CHECKPOINT" : "GENERIC";
      let texto = (p.control ? p.control + "_" : "") + mayus(p.nombre);
      if (nombres && nombres[texto]) texto = nombres[texto];
      return `  <wpt lat="${(+p.lat).toFixed(6)}" lon="${(+p.lon).toFixed(6)}"><ele>${(+(p.alt ?? 0)).toFixed(1)}</ele><name>${xmlEsc(texto)}</name><type>${tipo}</type></wpt>`;
    });
    const trk = D.trazo.map(t => `      <trkpt lat="${t[0].toFixed(6)}" lon="${t[1].toFixed(6)}"><ele>${interp(kmT, eleT, t[2]).toFixed(1)}</ele></trkpt>`);
    const titulo = xmlEsc(nombre.slice(0, -4));
    return { nombre, texto: `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="VenB" xmlns="http://www.topografix.com/GPX/1/1">\n  <metadata><name>${titulo}</name></metadata>\n${wpts.join("\n")}\n  <trk><name>${titulo}</name>\n    <trkseg>\n${trk.join("\n")}\n    </trkseg>\n  </trk>\n</gpx>\n` };
  }

  return { prepararTrack, firme, leerHoja, puntosDeWaypoints, ajustarKm, construir, trackDe, gpxConWaypoints, nombreCorto, nombresWaypoints, MAX_GARMIN, distanciaNominal, limiteOficial, LIMITE_SR, KM_SR, esSR,
    kmCercano, enKm, altEn, ascenso, espana, TIPOS, LIMITES_BRM, _test: { puntosDeFilas, filasCSV, ascenso, suavizar, simplificar, horasBRM } };
})();
