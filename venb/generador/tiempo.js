// Tiempo previsto a tu paso (VenB): previsión horaria de Open-Meteo (sin clave, CC BY 4.0) en puntos repartidos por la
// ruta, a la hora de paso prevista, con el viento respecto a la marcha (de cara, de costado, a favor). Una sola consulta
// para todos los puntos, desde el navegador. La usan la página interactiva (generador/web.py la lleva dentro) y
// VenB móvil (fichero tiempo.js de la aplicación). El documento A4 equivalente está en generador/tiempo.py.
// VenB © José A. Jiménez (https://www.vivirenbici.es). Licencia CC BY-NC-SA 4.0.
"use strict";
const VenBTiempo = (() => {
  const URL_OM = "https://api.open-meteo.com/v1/forecast";
  const VARIABLES = "temperature_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,is_day";
  const DIAS = 16, FIABLE = 3;
  const ATRIBUCION = 'Previsión: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a> (CC BY 4.0)';
  const coma = (v, d = 0) => (+v).toFixed(d).replace(".", ",");
  const hhmm = d => d.toTimeString().slice(0, 5);
  const fecha = d => `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;

  function rumbo(la1, lo1, la2, lo2) {
    const r = Math.PI / 180; la1 *= r; lo1 *= r; la2 *= r; lo2 *= r;
    const y = Math.sin(lo2 - lo1) * Math.cos(la2), x = Math.cos(la1) * Math.sin(la2) - Math.sin(la1) * Math.cos(la2) * Math.cos(lo2 - lo1);
    return (Math.atan2(y, x) / r + 360) % 360;
  }
  // cada cuántos km: como mucho `max` puntos (25 en la página; la aplicación pide más, cada 10 km), en cifras redondas
  function paso(total, min = 5, max = 25) {
    return [5, 10, 15, 20, 25, 30, 40, 50, 75, 100, 150, 200].filter(c => c >= min).find(c => total / c <= max) || Math.ceil(total / max);
  }

  // track: [[lat, lon, ele, km], …]; hora(km) → Date de paso; opc: {min, max} de paso(). Devuelve [{km, lat, lon, rumbo, t}]
  function puntos(track, total, hora, opc = {}) {
    const c = paso(total, opc.min, opc.max), kms = [];
    for (let k = 0; k < total - c * 0.3; k += c) kms.push(k);
    kms.push(total);
    let i = 0;
    return kms.map(k => {
      while (i < track.length - 2 && track[i + 1][3] <= k) i++;
      let j = i + 1;
      while (j < track.length - 1 && track[j][3] < k + 0.3) j++;
      return { km: k, lat: track[i][0], lon: track[i][1], rumbo: rumbo(track[i][0], track[i][1], track[j][0], track[j][1]), t: hora(k) };
    });
  }

  // ¿se puede consultar? Devuelve un texto que lo impide o ""
  function impedimento(pts, ahora = new Date()) {
    if (!pts.length || !(pts[0].t instanceof Date) || isNaN(pts[0].t)) return "Hace falta una hora de salida.";
    if (pts[pts.length - 1].t < ahora - 36e5) return "La ruta ya ha pasado: cambia la hora de salida.";
    const desde = new Date(pts[0].t - (DIAS - 1) * 864e5);
    if (desde > ahora) return `Todavía no hay previsión para esa salida: estará disponible a partir del ${fecha(desde)}.`;
    return "";
  }

  // consulta Open-Meteo y rellena cada punto (interpolado entre horas). Devuelve {hora: ms de la consulta, puntos}
  async function consultar(pts) {
    const ahora = new Date(), ini = new Date(Math.max(pts[0].t, ahora) - 36e5), fin = new Date(Math.min(+pts[pts.length - 1].t + 36e5, +ahora + (DIAS - 1) * 864e5));
    const dia = d => d.toISOString().slice(0, 10);
    const q = new URLSearchParams({ latitude: pts.map(p => p.lat.toFixed(4)).join(","), longitude: pts.map(p => p.lon.toFixed(4)).join(","),
      hourly: VARIABLES, timezone: "UTC", timeformat: "unixtime", start_date: dia(ini), end_date: dia(fin), wind_speed_unit: "kmh" });
    const r = await fetch(URL_OM + "?" + q, { cache: "no-store" });
    if (!r.ok) throw new Error("Open-Meteo ha respondido con un error (" + r.status + ")");
    let datos = await r.json();
    if (!Array.isArray(datos)) datos = [datos];
    const sale = pts.map((p, n) => {
      const h = (datos[n] || {}).hourly, q = { km: p.km, lat: p.lat, lon: p.lon, rumbo: p.rumbo, t: +p.t };
      if (!h || !h.time || !h.time.length) return Object.assign(q, { sin: true });
      const x = (p.t / 1000 - h.time[0]) / 3600;
      if (x < 0 || x > h.time.length - 1) return Object.assign(q, { sin: true });
      const i = Math.min(Math.floor(x), h.time.length - 2), f = x - i, c = Math.round(x);
      const g = k => (h[k][i] == null || h[k][i + 1] == null) ? null : h[k][i] * (1 - f) + h[k][i + 1] * f;
      Object.assign(q, { T: g("temperature_2m"), sens: g("apparent_temperature"), pp: g("precipitation_probability"), mm: g("precipitation"),
        v: g("wind_speed_10m"), rachas: g("wind_gusts_10m"), wd: h.wind_direction_10m[c] || 0, cod: h.weather_code[c], dia: h.is_day[c] });
      return q;
    });
    if (sale.every(p => p.sin)) throw new Error("Open-Meteo no ha devuelto previsión para las horas de paso.");
    return { hora: +ahora, puntos: sale };
  }

  // viento respecto a la marcha: cara (+ de cara, − a favor) y tipo
  function relativo(p) {
    const rel = ((p.wd - p.rumbo + 360) % 360) * Math.PI / 180, cara = p.v * Math.cos(rel), lado = Math.abs(p.v * Math.sin(rel));
    return { rel, cara, tipo: cara > lado ? "de cara" : -cara > lado ? "a favor" : "de costado" };
  }
  function cielo(cod, dia) {
    if (cod == null) return ["", ""];
    if (cod === 0) return [dia ? "☀️" : "🌙", "despejado"];
    if (cod <= 2) return [dia ? "🌤️" : "🌙", "poco nuboso"];
    if (cod === 3) return ["☁️", "cubierto"];
    if (cod <= 48) return ["🌫️", "niebla"];
    if (cod <= 57) return ["🌦️", "llovizna"];
    if (cod <= 67 || (cod >= 80 && cod <= 82)) return ["🌧️", "lluvia"];
    if (cod <= 77 || cod === 85 || cod === 86) return ["🌨️", "nieve"];
    return ["⛈️", "tormenta"];
  }
  // flecha del viento: hacia dónde va el aire, con el norte arriba (como en el mapa); el color, según la marcha
  function flecha(p, r) {
    const color = r.tipo === "de cara" ? "#c0392b" : r.tipo === "a favor" ? "#2e8b57" : "#888";
    const giro = (p.wd + 180) % 360;
    return `<svg width="18" height="18" viewBox="-9 -9 18 18" aria-hidden="true" style="vertical-align:middle"><g transform="rotate(${giro.toFixed(0)})"><path d="M0,-7 L4,1 L1,0 L1,7 L-1,7 L-1,0 L-4,1 Z" fill="${color}"/></g></svg>`;
  }

  // el cielo a lo largo de la ruta: un icono por tramo (como mucho 8), de la salida al final
  function cielos(c) {
    const n = Math.min(8, c.length), out = [];
    for (let i = 0; i < n; i++) {
      const p = c[Math.round(i * (c.length - 1) / Math.max(n - 1, 1))], [ico, txt] = cielo(p.cod, p.dia);
      if (ico) out.push(`<span title="km ${coma(p.km)}: ${txt}">${ico}</span>`);
    }
    return out.join("") + " ";
  }
  function resumen(pts) {
    const c = pts.filter(p => !p.sin), tr = c.slice(0, -1).length ? c.slice(0, -1) : c;
    if (!c.length) return "";
    const Ts = c.map(p => p.T).filter(v => v != null), rep = { "de cara": 0, "de costado": 0, "a favor": 0 };
    tr.forEach(p => rep[relativo(p).tipo]++);
    const pct = k => coma(100 * rep[k] / tr.length);
    const ppMax = Math.max(...c.map(p => p.pp || 0)), mm = tr.reduce((a, p) => a + (p.mm || 0), 0);
    return `<span class="tiempo-cielos">${cielos(c)}</span><b>${coma(Math.min(...Ts))}–${coma(Math.max(...Ts))} °C</b> · `
      + (ppMax < 5 ? "sin lluvia prevista" : `lluvia: hasta el ${coma(ppMax)} %${mm >= 0.1 ? `, ${coma(mm, 1)} mm` : ""}`)
      + ` · viento de cara el ${pct("de cara")} % del recorrido, de costado el ${pct("de costado")} %, a favor el ${pct("a favor")} %`
      + ` · rachas hasta ${coma(Math.max(...c.map(p => p.rachas || 0)))} km/h`;
  }

  // mapa escueto (4.27): el track, sin fondo (vale sin cobertura), y en varios sitios el cielo, la hora de paso y la
  // temperatura. trazo: [[lat, lon, km]…]. Los rótulos buscan sitio alrededor de su punto; el que no cabe no se pone
  function mapa(prev, trazo) {
    const c = prev.puntos.filter(p => !p.sin);
    if (!c.length || !trazo || trazo.length < 2) return "";
    const W = 400, M = 52, AN = 64, AL = 38, kx = Math.cos(trazo[0][0] * Math.PI / 180);
    const xs = trazo.map(t => t[1] * kx), ys = trazo.map(t => -t[0]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), dx = Math.max(...xs) - x0, dy = Math.max(...ys) - y0;
    const e = Math.min((W - 2 * M) / Math.max(dx, 1e-6), 340 / Math.max(dy, 1e-6)), H = Math.round(Math.max(190, dy * e + 2 * M));
    const P = (lat, lon) => [(W - dx * e) / 2 + (lon * kx - x0) * e, (H - dy * e) / 2 + (-lat - y0) * e];
    const linea = trazo.map(t => P(t[0], t[1])), ocupado = [], out = [], total = trazo[trazo.length - 1][2];
    const poly = linea.map(q => q.map(v => v.toFixed(1)).join(",")).join(" ");
    const choca = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
    const n = Math.min(10, c.length), orden = [...new Set([...Array(n).keys()].map(i => Math.round(i * (c.length - 1) / Math.max(n - 1, 1))))];
    orden.sort((a, b) => (b === 0 || b === c.length - 1) - (a === 0 || a === c.length - 1) || a - b);      // salida y final, primero
    const puntos = orden.map(i => ({ p: c[i], q: P(c[i].lat, c[i].lon) }));
    puntos.forEach(({ q }) => ocupado.push([q[0] - 5, q[1] - 5, q[0] + 5, q[1] + 5]));
    for (const { p, q } of puntos) {
      let mejor = null;
      for (const r of [16, 32, 50]) for (let k = 0; k < 12; k++) {
        const a = k * Math.PI / 6, cx = q[0] + Math.cos(a) * (AN / 2 + r), cy = q[1] + Math.sin(a) * (AL / 2 + r);
        const b = [cx - AN / 2, cy - AL / 2, cx + AN / 2, cy + AL / 2];
        if (b[0] < 2 || b[1] < 2 || b[2] > W - 2 || b[3] > H - 2 || ocupado.some(o => choca(b, o))) continue;
        const pisa = linea.reduce((s, l) => s + (l[0] > b[0] && l[0] < b[2] && l[1] > b[1] && l[1] < b[3] ? 1 : 0), 0) / linea.length * 100 + r / 8;
        if (!mejor || pisa < mejor.pisa) mejor = { b, pisa, cx, cy };
      }
      if (!mejor) continue;
      const { b, cx, cy } = mejor, [ico, txt] = cielo(p.cod, p.dia), extremo = p === c[0] && p.km < 1 ? "Salida" : p === c[c.length - 1] && p.km > total - 1 ? "Final" : "";
      ocupado.push(b);
      out.push(`<line x1="${q[0].toFixed(1)}" y1="${q[1].toFixed(1)}" x2="${cx.toFixed(1)}" y2="${cy.toFixed(1)}" stroke="#555" stroke-width="1"/>`
        + `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="4.5" fill="${extremo === "Salida" ? "#16855f" : extremo ? "#222" : "#fff"}" stroke="#222" stroke-width="1.5"/>`
        + `<g><title>km ${coma(p.km)}: ${txt}</title><rect x="${b[0].toFixed(1)}" y="${b[1].toFixed(1)}" width="${AN}" height="${AL}" rx="7" fill="#fff" stroke="#999"/>`
        + `<text x="${(b[0] + 4).toFixed(1)}" y="${(cy + 8).toFixed(1)}" font-size="21">${ico}</text>`
        + `<text x="${(b[2] - 5).toFixed(1)}" y="${(cy - 3).toFixed(1)}" font-size="11.5" text-anchor="end" fill="#222">${hhmm(new Date(p.t))}</text>`
        + `<text x="${(b[2] - 5).toFixed(1)}" y="${(cy + 12).toFixed(1)}" font-size="14" font-weight="700" text-anchor="end" fill="#222">${coma(p.T)}°</text></g>`);
    }
    return `<svg class="tiempo-mapa" viewBox="0 0 ${W} ${H}" role="img" aria-label="Mapa de la ruta con el tiempo previsto a la hora de paso" font-family="system-ui, sans-serif">`
      + `<polyline points="${poly}" fill="none" stroke="#fff" stroke-width="7" stroke-linejoin="round"/><polyline points="${poly}" fill="none" stroke="#d81b60" stroke-width="3.5" stroke-linejoin="round"/>`
      + out.reverse().join("") + `<text x="${W - 6}" y="14" font-size="11" text-anchor="end" fill="#666">N ↑</text></svg>`;
  }

  // HTML de la previsión: avisos, resumen y tabla (km, hora, cielo, temperatura, viento, lluvia)
  function html(prev, opciones = {}) {
    const pts = prev.puntos, consulta = new Date(prev.hora), avisos = [];
    const dias = (pts[0].t - consulta) / 864e5;
    if (dias > FIABLE) avisos.push(`Faltan ${coma(dias)} días para la salida: la previsión es poco fiable; vuelve a consultarla en los días previos.`);
    const sin = pts.filter(p => p.sin);
    if (sin.length) avisos.push(`Sin previsión desde el km ${coma(sin[0].km)}: Open-Meteo solo llega a ${DIAS} días.`);
    if (opciones.antiguedad) avisos.push(opciones.antiguedad);
    const varios = new Date(pts[0].t).toDateString() !== new Date(pts[pts.length - 1].t).toDateString();
    const filas = pts.map(p => {
      const t = new Date(p.t), hora = (varios ? fecha(t).slice(0, 5) + " " : "") + hhmm(t);
      if (p.sin) return `<tr><td class="num">${coma(p.km)}</td><td class="num">${hora}</td><td colspan="4" class="suave">sin previsión</td></tr>`;
      const r = relativo(p), [ico, txt] = cielo(p.cod, p.dia);
      return `<tr><td class="num">${coma(p.km)}</td><td class="num">${hora}</td><td title="${txt}">${ico} <span class="suave">${txt}</span></td>`
        + `<td class="num">${coma(p.T)}° <span class="suave">(${coma(p.sens)}°)</span></td>`
        + `<td>${flecha(p, r)} ${coma(p.v)} km/h <span class="suave">${r.tipo}${p.rachas >= p.v + 10 ? `, rachas ${coma(p.rachas)}` : ""}</span></td>`
        + `<td class="num">${p.pp >= 5 ? coma(p.pp) + " %" + (p.mm >= 0.1 ? ` · ${coma(p.mm, 1)} mm` : "") : "—"}</td></tr>`;
    }).join("");
    return (avisos.length ? `<p class="tiempo-aviso">${avisos.join(" ")}</p>` : "")
      + (opciones.trazo ? mapa(prev, opciones.trazo) : "")
      + `<p class="tiempo-resumen">${resumen(pts)}</p>`
      + `<details class="tiempo-detalle"${opciones.abierta ? " open" : ""}><summary>Ver la previsión punto a punto (${pts.length} puntos)</summary><div class="tiempo-tabla"><table><thead><tr><th class="num">km</th><th class="num">Hora</th><th>Cielo</th><th class="num">Temp. (sensación)</th><th>Viento respecto a la marcha</th><th class="num">Lluvia</th></tr></thead><tbody>${filas}</tbody></table></div></details>`
      + `<p class="tiempo-pie">${ATRIBUCION}, consultada el ${fecha(consulta)} a las ${hhmm(consulta)}, a la hora de paso prevista en cada punto. La flecha indica hacia dónde sopla, con el norte arriba (como en el mapa); su color, si sopla de cara, de costado o a favor.</p>`;
  }

  // punto de la previsión más cercano al km (null si no hay previsión o queda lejos de los puntos consultados)
  function enKm(prev, km) {
    const c = prev && prev.puntos ? prev.puntos.filter(p => !p.sin) : [];
    if (!c.length) return null;
    const p = c.reduce((a, q) => Math.abs(q.km - km) < Math.abs(a.km - km) ? q : a);
    const ks = prev.puntos.map(q => q.km), salto = Math.max(1, ...ks.slice(1).map((k, i) => k - ks[i]));
    return Math.abs(p.km - km) <= salto * 0.75 ? p : null;
  }
  // previsión de un sitio de la ruta, en pocas líneas, para las ventanas del mapa ("" si no hay)
  function corto(prev, km) {
    const p = enKm(prev, km);
    if (!p) return "";
    const r = relativo(p), [ico, txt] = cielo(p.cod, p.dia);
    return `<div class="tiempo-corto">${ico} ${txt} · <b>${coma(p.T)} °C</b><br>${flecha(p, r)} viento ${coma(p.v)} km/h ${r.tipo}`
      + (p.pp >= 5 ? `<br>lluvia ${coma(p.pp)} %${p.mm >= 0.1 ? ` · ${coma(p.mm, 1)} mm` : ""}` : "")
      + `<br><span class="tiempo-nota">previsión hacia las ${hhmm(new Date(p.t))} (km ${coma(p.km)})</span></div>`;
  }
  // rótulo fijo del mapa (aplicación): cielo, temperatura, flecha del viento (hacia dónde sopla, con el norte arriba;
  // roja de cara, verde a favor, gris de costado) y lluvia si es probable. "" si no hay previsión cerca
  function rotulo(prev, km) {
    const p = enKm(prev, km);
    if (!p) return "";
    const r = relativo(p), [ico, txt] = cielo(p.cod, p.dia);
    const color = r.tipo === "de cara" ? "#c0392b" : r.tipo === "a favor" ? "#2e8b57" : "#777";
    return `<span title="${txt}">${ico}</span>${coma(p.T)}°`
      + `<svg width="${Math.round(16 + Math.min(p.v, 40) / 40 * 16)}" height="${Math.round(16 + Math.min(p.v, 40) / 40 * 16)}" viewBox="-9 -9 18 18" aria-label="viento ${r.tipo}, ${coma(p.v)} km/h"><g transform="rotate(${((p.wd + 180) % 360).toFixed(0)})"><path d="M0,-8 L5,1 L1.3,0 L1.3,8 L-1.3,8 L-1.3,0 L-5,1 Z" fill="${color}" stroke="#fff" stroke-width=".8"/></g></svg>${coma(p.v)}`
      + (p.pp >= 30 ? `💧${coma(p.pp)}%` : "");
  }
  // ---------- día y noche (4.10): orto y ocaso de un sitio y un día (algoritmo de la NOAA, ±1 min; sin conexión)
  function sol(lat, lon, fecha) {
    const r = Math.PI / 180, d = new Date(fecha), J = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 12) / 864e5 + 2440587.5;
    const n = Math.round(J - 2451545 + 0.0008 - (-lon) / 360), Js = n + (-lon) / 360;      // mediodía solar medio
    const M = (357.5291 + 0.98560028 * Js) % 360, C = 1.9148 * Math.sin(M * r) + 0.02 * Math.sin(2 * M * r) + 0.0003 * Math.sin(3 * M * r);
    const lam = (M + C + 180 + 102.9372) % 360, Jt = 2451545 + Js + 0.0053 * Math.sin(M * r) - 0.0069 * Math.sin(2 * lam * r);
    const dec = Math.asin(Math.sin(lam * r) * Math.sin(23.44 * r));
    const cw = (Math.sin(-0.833 * r) - Math.sin(lat * r) * Math.sin(dec)) / (Math.cos(lat * r) * Math.cos(dec));
    const aFecha = j => new Date((j - 2440587.5) * 864e5);
    if (cw > 1) return { orto: null, ocaso: null, noche: true };        // noche polar
    if (cw < -1) return { orto: null, ocaso: null, dia: true };          // sol de medianoche
    const w = Math.acos(cw) / r / 360;
    return { orto: aFecha(Jt - w), ocaso: aFecha(Jt + w) };
  }
  function esNoche(lat, lon, t) {
    t = new Date(t);
    const s = sol(lat, lon, t);
    if (s.noche) return true;
    if (s.dia) return false;
    return t < s.orto || t > s.ocaso;
  }
  // tramos de noche de la ruta: [[km0, km1], …] según la hora de paso (hora(km) → Date) y el sol en cada sitio
  function noches(track, total, hora) {
    const out = [], paso = Math.max(0.25, total / 600);
    let ini = null, i = 0;
    for (let k = 0; k <= total + 1e-9; k += paso) {
      while (i < track.length - 2 && track[i + 1][3] <= k) i++;
      const n = esNoche(track[i][0], track[i][1], hora(Math.min(k, total)));
      if (n && ini === null) ini = k;
      if (!n && ini !== null) { out.push([ini, k]); ini = null; }
    }
    if (ini !== null) out.push([ini, total]);
    return out;
  }

  // ---------- flechas de sentido sobre el track (Leaflet): una cada ~140 px de pantalla, se rehacen al cambiar el zoom
  function flechaSvg(ang, color = "#fff", borde = "#222", lado = 26) {
    return `<svg width="${lado}" height="${lado}" viewBox="-10 -10 20 20" style="transform:rotate(${ang.toFixed(0)}deg);display:block">`
      + `<path d="M0,-8 L7,6 L0,2.5 L-7,6 Z" fill="${color}" stroke="${borde}" stroke-width="2.2" stroke-linejoin="round"/></svg>`;
  }
  function flechasSentido(mapa, trazo, grupo, cada = 140) {
    const pintar = () => {
      grupo.clearLayers();
      if (!mapa._loaded) return;                  // sin vista todavía: se pintan al centrar el mapa (moveend)
      const z = mapa.getZoom(), b = mapa.getBounds().pad(0.3);
      let falta = cada / 2, ant = null;          // distancia (px) hasta la próxima flecha
      for (const t of trazo) {
        const p = mapa.project([t[0], t[1]], z);
        if (ant) {
          const dx = p.x - ant.x, dy = p.y - ant.y, d = Math.hypot(dx, dy);
          let pos = falta;
          while (pos <= d) {
            const f = pos / d, ll = mapa.unproject([ant.x + dx * f, ant.y + dy * f], z);
            if (b.contains(ll)) L.marker(ll, { icon: L.divIcon({ className: "flecha-sentido", html: flechaSvg(Math.atan2(dx, -dy) * 180 / Math.PI),
              iconSize: [26, 26], iconAnchor: [13, 13] }), interactive: false, keyboard: false, zIndexOffset: -100 }).addTo(grupo);
            pos += cada;
          }
          falta = pos - d;
        }
        ant = p;
      }
    };
    if (grupo._venbPintar) mapa.off("zoomend moveend", grupo._venbPintar);      // la ruta anterior (VenB móvil)
    grupo._venbPintar = pintar;
    mapa.on("zoomend moveend", pintar);
    pintar();
    return pintar;
  }

  // ---------- viento sobre el track (Leaflet): una flecha por punto de la previsión, hacia dónde va el aire (norte
  // arriba), más grande cuanto más fuerte, roja de cara, verde a favor y gris de costado; al tocarla, sus datos
  // panel de Leaflet para la línea discontinua del asfalto, por encima del track (que se redibuja) y sin recibir toques
  function panelFirme(mapa) {
    if (!mapa.getPane("firme")) { const p = mapa.createPane("firme"); p.style.zIndex = 450; p.style.pointerEvents = "none"; }
    return "firme";
  }
  // firme en el mapa (4.11): la tierra, con dos bordes marrones continuos (una línea ancha bajo el track, del color de la
  // franja del perfil); el asfalto, con una discontinua blanca encima, como la raya de una carretera.
  // trazo: [[lat, lon, km]]; ancho: grosor del track.
  function pintarFirme(mapa, trazo, firme, grupo, ancho) {
    if (!firme || !firme.tramos) return;
    if (!mapa.getPane("firmeBajo")) { const p = mapa.createPane("firmeBajo"); p.style.zIndex = 399; p.style.pointerEvents = "none"; }
    for (const [a, b, t] of firme.tramos) {
      if (t !== "tierra" && t !== "asfalto") continue;
      const ll = trazo.filter(q => q[2] >= a && q[2] <= b).map(q => [q[0], q[1]]);
      if (ll.length < 2) continue;
      if (t === "tierra") L.polyline(ll, { color: "#b5793a", weight: ancho + 12, opacity: 1, interactive: false, pane: "firmeBajo" }).addTo(grupo);
      else L.polyline(ll, { color: "#ffffff", weight: 2.5, opacity: .95, dashArray: "8 8", interactive: false, pane: panelFirme(mapa) }).addTo(grupo);
    }
  }
  function colorViento(tipo) { return tipo === "de cara" ? "#c0392b" : tipo === "a favor" ? "#2e8b57" : "#6b6b6b"; }
  function flechasViento(prev, grupo, alTocar) {
    grupo.clearLayers();
    if (!prev || !prev.puntos) return;
    for (const p of prev.puntos) {
      if (p.sin || p.v == null) continue;
      // en un círculo blanco con borde azul, al lado del track (arriba a la derecha), para no confundirla con las de sentido
      const r = relativo(p), lado = Math.round(30 + Math.min(p.v, 40) / 40 * 26), col = colorViento(r.tipo), giro = ((p.wd + 180) % 360).toFixed(0);
      const svg = `<svg width="${lado}" height="${lado}" viewBox="-12 -12 24 24" style="display:block">`
        + `<circle r="11" fill="#fff" fill-opacity=".9" stroke="#3a7dbf" stroke-width="1.2"/>`
        + `<g transform="rotate(${giro})"><path d="M0,-9 L5.5,-1 L1.8,-1.5 L1.8,9 L-1.8,9 L-1.8,-1.5 L-5.5,-1 Z" fill="${col}"/></g></svg>`;
      L.marker([p.lat, p.lon], { icon: L.divIcon({ className: "flecha-viento", html: svg, iconSize: [lado, lado], iconAnchor: [-6, lado + 6] }), zIndexOffset: 400 })
        .bindTooltip(`viento ${coma(p.v)} km/h ${r.tipo}${p.rachas >= p.v + 10 ? `, rachas ${coma(p.rachas)}` : ""} · ${hhmm(new Date(p.t))} h (km ${coma(p.km)})`, { direction: "top" })
        .on("click", () => alTocar && alTocar(p)).addTo(grupo);
    }
  }
  const LEYENDA_VIENTO = `<span class="leyenda-viento"><b style="color:#c0392b">➤</b> de cara · <b style="color:#6b6b6b">➤</b> de costado · <b style="color:#2e8b57">➤</b> a favor · en un círculo, junto al track · cuanto más grande, más fuerte</span>`;

  // enlace a Street View de Google en una ventana aparte (enlace público de Google Maps: sin clave ni coste)
  function streetView(lat, lon) {
    return `<a class="street-view" href="https://www.google.com/maps/@?api=1&amp;map_action=pano&amp;viewpoint=${(+lat).toFixed(6)},${(+lon).toFixed(6)}"`
      + ` target="_blank" rel="noopener">👁 Ver en Street View</a>`;
  }

  return { puntos, impedimento, consultar, html, mapa, resumen, relativo, enKm, corto, rotulo, streetView, cielo, sol, esNoche, noches,
    flechasSentido, flechaSvg, flechasViento, panelFirme, pintarFirme, colorViento, LEYENDA_VIENTO, ATRIBUCION };
})();
