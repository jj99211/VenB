// Tiempo previsto a tu paso (VenB): previsión horaria de Open-Meteo (sin clave, CC BY 4.0) en puntos repartidos por la
// ruta, a la hora de paso prevista, con el viento respecto a la marcha (de cara, de costado, a favor). Una sola consulta
// para todos los puntos, desde el navegador. La usan la página interactiva (generador/web.py la lleva dentro) y
// VenB en ruta (fichero tiempo.js de la aplicación). El documento A4 equivalente está en generador/tiempo.py.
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
  // flecha del viento con la marcha hacia arriba (hacia dónde va el aire)
  function flecha(p, r) {
    const color = r.tipo === "de cara" ? "#c0392b" : r.tipo === "a favor" ? "#2e8b57" : "#888";
    const giro = (r.rel * 180 / Math.PI + 180) % 360;
    return `<svg width="18" height="18" viewBox="-9 -9 18 18" aria-hidden="true" style="vertical-align:middle"><g transform="rotate(${giro.toFixed(0)})"><path d="M0,-7 L4,1 L1,0 L1,7 L-1,7 L-1,0 L-4,1 Z" fill="${color}"/></g></svg>`;
  }

  function resumen(pts) {
    const c = pts.filter(p => !p.sin), tr = c.slice(0, -1).length ? c.slice(0, -1) : c;
    if (!c.length) return "";
    const Ts = c.map(p => p.T).filter(v => v != null), rep = { "de cara": 0, "de costado": 0, "a favor": 0 };
    tr.forEach(p => rep[relativo(p).tipo]++);
    const pct = k => coma(100 * rep[k] / tr.length);
    const ppMax = Math.max(...c.map(p => p.pp || 0)), mm = tr.reduce((a, p) => a + (p.mm || 0), 0);
    return `<b>${coma(Math.min(...Ts))}–${coma(Math.max(...Ts))} °C</b> · `
      + (ppMax < 5 ? "sin lluvia prevista" : `lluvia: hasta el ${coma(ppMax)} %${mm >= 0.1 ? `, ${coma(mm, 1)} mm` : ""}`)
      + ` · viento de cara el ${pct("de cara")} % del recorrido, de costado el ${pct("de costado")} %, a favor el ${pct("a favor")} %`
      + ` · rachas hasta ${coma(Math.max(...c.map(p => p.rachas || 0)))} km/h`;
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
      + `<p class="tiempo-resumen">${resumen(pts)}</p>`
      + `<div class="tiempo-tabla"><table><thead><tr><th class="num">km</th><th class="num">Hora</th><th>Cielo</th><th class="num">Temp. (sensación)</th><th>Viento respecto a la marcha</th><th class="num">Lluvia</th></tr></thead><tbody>${filas}</tbody></table></div>`
      + `<p class="tiempo-pie">${ATRIBUCION}, consultada el ${fecha(consulta)} a las ${hhmm(consulta)}, a la hora de paso prevista en cada punto. La flecha indica hacia dónde sopla, con la marcha hacia arriba.</p>`;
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
      + `<svg width="14" height="14" viewBox="-9 -9 18 18" aria-label="viento ${r.tipo}"><g transform="rotate(${((p.wd + 180) % 360).toFixed(0)})"><path d="M0,-8 L5,1 L1.3,0 L1.3,8 L-1.3,8 L-1.3,0 L-5,1 Z" fill="${color}"/></g></svg>`
      + (p.pp >= 30 ? `💧${coma(p.pp)}%` : "");
  }
  // enlace a Street View de Google en una ventana aparte (enlace público de Google Maps: sin clave ni coste)
  function streetView(lat, lon) {
    return `<a class="street-view" href="https://www.google.com/maps/@?api=1&amp;map_action=pano&amp;viewpoint=${(+lat).toFixed(6)},${(+lon).toFixed(6)}"`
      + ` target="_blank" rel="noopener">👁 Ver en Street View</a>`;
  }

  return { puntos, impedimento, consultar, html, resumen, relativo, enKm, corto, rotulo, streetView, ATRIBUCION };
})();
