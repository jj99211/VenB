// VenB móvil: documentos para imprimir o guardar en PDF desde el móvil (4.10), sin servidor:
//   tiempo(...)      el tiempo previsto a tu paso, como el PDF del tiempo de VenB de escritorio (tiempo.py): resumen,
//                    el viento sobre el track, temperatura con el cielo, viento respecto a la marcha, lluvia y perfil,
//                    con los tramos de noche sombreados; el mapa lleva de fondo las teselas que guardó la ruta
//   infografia(...)  la infografía simplificada, sin mapa: cifras, perfil con los puntos, noche y firme, y la tabla de paso
// imprimir(html, titulo) lo pone en #imprimir y abre el diálogo de impresión del navegador («Guardar como PDF»).
// VenB © José A. Jiménez (https://www.vivirenbici.es). Licencia CC BY-NC-SA 4.0.
"use strict";
const VenBImprimir = (() => {
  const esc = t => String(t ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const coma = (v, d = 0) => (+v || 0).toFixed(d).replace(".", ",");
  const hhmm = d => d.toTimeString().slice(0, 5);
  const fecha = d => `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
  const kmT = k => (+k || 0).toFixed(k < 100 ? 1 : 0).replace(".", ",");
  const durHM = min => { min = Math.max(0, Math.round(min)); return `${Math.floor(min / 60)}h${String(min % 60).padStart(2, "0")}m`; };
  const NOCHE = `fill="#1f2a44" fill-opacity=".1"`;
  const W = 760;

  // ejes y bandas de noche comunes a las gráficas: X(km) de 40 a W-10
  const ejeX = total => k => 40 + k / total * (W - 64);
  function noche(X, ns, h) { return ns.map(([a, b]) => `<rect x="${X(a)}" y="0" width="${Math.max(1, X(b) - X(a))}" height="${h}" ${NOCHE}/>`).join(""); }
  function grafica(titulo, h, cuerpo) {
    return `<div class="g"><div class="gt">${titulo}</div><svg viewBox="0 0 ${W} ${h}" width="100%">${cuerpo}</svg></div>`;
  }
  function marcasKm(X, total, y) {
    const paso = [5, 10, 20, 25, 50, 100, 200].find(p => total / p <= 10) || 500;
    let s = "";
    for (let k = 0; k <= total + 1e-6; k += paso) s += `<text x="${X(k)}" y="${y}" class="ej" text-anchor="middle">${k}</text>`;
    return s;
  }
  function perfil(D, X, h, ns, extra = "", arriba = 12) {
    const e = D.track.map(t => t[2]), lo = Math.min(...e), hi = Math.max(...e), r = Math.max(hi - lo, 50);
    const Y = v => h - 18 - (v - lo) / r * (h - 18 - arriba);
    const pts = D.track.map(t => `${X(t[3]).toFixed(1)},${Y(t[2]).toFixed(1)}`).join(" ");
    let s = noche(X, ns, h - 18)
      + `<polygon points="${X(0)},${h - 18} ${pts} ${X(D.total_km)},${h - 18}" fill="#d9d2c0"/><polyline points="${pts}" fill="none" stroke="#5a4a1a" stroke-width="1"/>`
      + `<text x="4" y="${Y(hi) + 4}" class="ej">${Math.round(hi)} m</text><text x="4" y="${Y(lo) + 4}" class="ej">${Math.round(lo)} m</text>`;
    return s + extra(Y) + marcasKm(X, D.total_km, h - 4);
  }

  // ---------------------------------------------------------------- el tiempo
  // D: la ruta; prev: {hora, puntos} de VenBTiempo.consultar; hora(km) → Date de paso; ns: tramos de noche [[km0, km1]];
  // fondo: {url, tms, zooms, atrib} de las teselas del mapa (las que guardó la ruta), o nada para el track sin fondo
  function tiempo(D, prev, hora, ns, fondo) {
    const c = prev.puntos.filter(p => !p.sin), total = D.total_km, X = ejeX(total);
    const salida = hora(0), llegada = hora(total);
    let h = `<h1>Tiempo previsto a tu paso</h1><p class="sub">${esc(D.nombre)} · salida ${fecha(salida)} ${hhmm(salida)} · llegada prevista ${hhmm(llegada)}</p>`
      + `<p class="res">${VenBTiempo.resumen(c)}</p>`;
    // mapa sin fondo: el track coloreado según el viento respecto a la marcha, flechas del viento, horas y amanecer/anochecer
    // proyección de las teselas (Web Mercator) al zoom guardado que mejor llena el ancho; el fondo, las teselas que la
    // ruta guardó en el móvil (sin conexión salen igual); si falta alguna, ese trozo queda en blanco
    const mx = (ln, z) => (ln + 180) / 360 * 256 * 2 ** z;
    const my = (lt, z) => { const r = lt * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 256 * 2 ** z; };
    const la = D.trazo.map(t => t[0]), lo = D.trazo.map(t => t[1]);
    const zs = (fondo && fondo.zooms && fondo.zooms.length) ? fondo.zooms : [12];
    let z = zs[0];
    for (const zz of zs) if (mx(Math.max(...lo), zz) - mx(Math.min(...lo), zz) <= W * 1.6 && my(Math.min(...la), zz) - my(Math.max(...la), zz) <= 420 * 1.6) z = zz;
    const bx0 = mx(Math.min(...lo), z), bx1 = mx(Math.max(...lo), z), by0 = my(Math.max(...la), z), by1 = my(Math.min(...la), z);
    const esc_ = Math.min((W - 40) / Math.max(bx1 - bx0, 1e-6), 420 / Math.max(by1 - by0, 1e-6)), Hm = Math.max(160, (by1 - by0) * esc_ + 40);
    const ox = (W - (bx1 - bx0) * esc_) / 2, oy = 20;
    const P = (lt, ln) => [ox + (mx(ln, z) - bx0) * esc_, oy + (my(lt, z) - by0) * esc_];
    const cerca = km => c.reduce((m, p) => Math.abs(p.km - km) < Math.abs(m.km - km) ? p : m, c[0]);
    const COL = { "de cara": "#c0392b", "de costado": "#9a9a9a", "a favor": "#2e8b57" };
    let m = "", tramo = [], tipoAnt = null;
    if (fondo && fondo.url) {
      const ax0 = bx0 - ox / esc_, ax1 = bx0 + (W - ox) / esc_, ay0 = by0 - oy / esc_, ay1 = by0 + (Hm - oy) / esc_;
      for (let tx = Math.floor(ax0 / 256); tx <= Math.floor(ax1 / 256); tx++)
        for (let ty = Math.floor(ay0 / 256); ty <= Math.floor(ay1 / 256); ty++) {
          const u = fondo.url.replace("{z}", z).replace("{x}", tx).replace("{y}", fondo.tms ? (2 ** z - 1 - ty) : ty);
          m += `<image href="${u}" x="${(ox + (tx * 256 - bx0) * esc_).toFixed(1)}" y="${(oy + (ty * 256 - by0) * esc_).toFixed(1)}" width="${(256 * esc_ + 0.6).toFixed(1)}" height="${(256 * esc_ + 0.6).toFixed(1)}" preserveAspectRatio="none"/>`;
        }
      m += `<rect width="${W}" height="${Hm}" fill="#fff" fill-opacity=".35"/>`;
    }
    const cierra = () => { if (tramo.length > 1) m += `<polyline points="${tramo.join(" ")}" fill="none" stroke="${COL[tipoAnt]}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`; };
    for (const t of D.trazo) {
      const ti = VenBTiempo.relativo(cerca(t[2])).tipo, q = P(t[0], t[1]).map(v => v.toFixed(1)).join(",");
      if (ti !== tipoAnt) { if (tramo.length) { cierra(); tramo = [tramo[tramo.length - 1]]; } tipoAnt = ti; }
      tramo.push(q);
    }
    cierra();
    const vmax = Math.max(15, ...c.map(p => p.v || 0)), nf = Math.min(14, c.length);
    for (let i = 0; i < nf; i++) {
      const p = c[Math.round(i * (c.length - 1) / Math.max(nf - 1, 1))], [x, y] = P(p.lat, p.lon), l = 20 + 26 * Math.min(p.v, vmax) / vmax;
      m += `<g transform="translate(${(x + 14).toFixed(1)},${(y - 14).toFixed(1)}) rotate(${((p.wd + 180) % 360).toFixed(0)})"><path d="M0,${-l / 2} L${l * .3},${-l / 2 + l * .45} L${l * .1},${-l / 2 + l * .38} L${l * .1},${l / 2} L${-l * .1},${l / 2} L${-l * .1},${-l / 2 + l * .38} L${-l * .3},${-l / 2 + l * .45} Z" fill="#3a7dbf" stroke="#fff" stroke-width="1.5"/></g>`;
    }
    let horaAnt = null;
    for (const t of D.trazo) {
      const d = hora(t[2]), hh = d.getHours();
      if (horaAnt !== null && hh !== horaAnt && t[2] > 2 && t[2] < total - 2) {
        const [x, y] = P(t[0], t[1]);
        m += `<circle cx="${x}" cy="${y}" r="3" fill="#fff" stroke="#222"/><text x="${x + 5}" y="${y - 5}" class="hm">${String(hh).padStart(2, "0")}:00</text>`;
      }
      horaAnt = hh;
    }
    for (const [a, b] of ns) for (const [k, txt, col] of [[a, "anochece", "#1f2a44"], [b, "amanece", "#f5b800"]]) if (k > 0.3 && k < total - 0.3) {
      const t = D.trazo.find(q => q[2] >= k) || D.trazo[D.trazo.length - 1], [x, y] = P(t[0], t[1]);
      m += `<rect x="${x - 4}" y="${y - 4}" width="8" height="8" transform="rotate(45 ${x} ${y})" fill="${col}" stroke="#fff"/><text x="${x + 7}" y="${y + 14}" class="hm"><tspan font-style="italic">${txt} ${hhmm(hora(k))}</tspan></text>`;
    }
    const [sx, sy] = P(D.trazo[0][0], D.trazo[0][1]);
    m += `<circle cx="${sx}" cy="${sy}" r="5" fill="#222" stroke="#fff" stroke-width="1.5"/>`;
    m += `<text x="${W - 4}" y="14" class="ej" text-anchor="end">N ↑</text>`;
    h += grafica("El viento en el recorrido", Hm, m)
      + `<p class="ley"><b style="color:${COL["de cara"]}">▬</b> viento de cara · <b style="color:${COL["de costado"]}">▬</b> de costado · <b style="color:${COL["a favor"]}">▬</b> a favor · <b style="color:#3a7dbf">➤</b> viento a tu paso (hacia dónde sopla; más larga, más fuerte) · ● horas de paso</p>`;
    // temperatura y cielo
    const Ts = c.flatMap(p => [p.T, p.sens]).filter(v => v != null), tl = Math.min(...Ts) - 2, th = Math.max(...Ts) + 2;
    const Ht = 150, Yt = v => Ht - 18 - (v - tl) / (th - tl) * (Ht - 60);
    let t = noche(X, ns, Ht - 18) + `<polyline points="${c.map(p => X(p.km) + "," + Yt(p.T)).join(" ")}" fill="none" stroke="#222" stroke-width="2"/>`
      + `<polyline points="${c.map(p => X(p.km) + "," + Yt(p.sens)).join(" ")}" fill="none" stroke="#222" stroke-width="1.4" stroke-dasharray="5 4"/>`;
    for (let v = Math.ceil(tl / 5) * 5; v <= th; v += 5) t += `<line x1="40" x2="${W - 10}" y1="${Yt(v)}" y2="${Yt(v)}" stroke="#ddd"/><text x="34" y="${Yt(v) + 4}" class="ej" text-anchor="end">${v}°</text>`;
    const ni = Math.min(10, c.length);
    for (let i = 0; i < ni; i++) {
      const p = c[Math.round(i * (c.length - 1) / Math.max(ni - 1, 1))], [ico] = VenBTiempo.cielo(p.cod, p.dia);
      if (ico) t += `<text x="${Math.min(Math.max(X(p.km), 52), W - 22)}" y="26" font-size="20" text-anchor="middle">${ico}</text>`;
    }
    t += `<text x="${W - 10}" y="${Ht - 24}" class="ej" text-anchor="end">— temperatura · - - sensación térmica${ns.length ? " · sombreado: de noche" : ""}</text>` + marcasKm(X, total, Ht - 4);
    h += grafica("Temperatura y cielo (°C)", Ht, t);
    // viento respecto a la marcha: flechas con la marcha hacia arriba y barras de cara / a favor
    const Hv = 120, cmax = Math.max(5, ...c.map(p => Math.abs(VenBTiempo.relativo(p).cara))), Yv = v => 62 - v / cmax * 34;
    let v = noche(X, ns, Hv - 18) + `<line x1="40" x2="${W - 10}" y1="62" y2="62" stroke="#888"/>`;
    const bw = Math.max(2, (W - 50) / c.length * 0.7);
    for (const p of c) {
      const r = VenBTiempo.relativo(p), col = COL[r.tipo], giro = (p.wd + 180) % 360;     // norte arriba, como el mapa
      v += `<g transform="translate(${X(p.km)},12) rotate(${giro.toFixed(0)})"><path d="M0,-7 L4,1 L1,0 L1,7 L-1,7 L-1,0 L-4,1 Z" fill="${col}"/></g>`;
      v += `<rect x="${X(p.km) - bw / 2}" y="${Math.min(62, Yv(r.cara))}" width="${bw}" height="${Math.abs(Yv(r.cara) - 62)}" fill="${r.cara > 0 ? COL["de cara"] : COL["a favor"]}"/>`;
    }
    v += `<text x="44" y="38" class="ej" fill="#c0392b">▲ de cara</text><text x="44" y="${Hv - 22}" class="ej" fill="#2e8b57">▼ a favor (hasta ${coma(cmax)} km/h)</text>` + marcasKm(X, total, Hv - 4);
    h += grafica("Viento (arriba, hacia dónde sopla, con el norte arriba como en el mapa; el color, según la marcha; abajo, la componente de cara o a favor)", Hv, v);
    // lluvia
    const Hl = 80, ppMax = Math.max(...c.map(p => p.pp || 0));
    let l = noche(X, ns, Hl - 18);
    if (ppMax < 5) {
      const tipos = c.map(p => VenBTiempo.cielo(p.cod, p.dia)[0]).filter(Boolean), ico = tipos.sort((a, b) => tipos.filter(x => x === b).length - tipos.filter(x => x === a).length)[0] || "☀️";
      l += `<rect x="${W / 2 - 170}" y="12" width="340" height="38" rx="10" fill="#e8f5ee" stroke="#9fd3b8"/><text x="${W / 2 - 160}" y="39" font-size="22">${ico}</text>`
        + `<text x="${W / 2 - 126}" y="37" font-weight="700" font-size="16" fill="#1e6b45">Sin lluvia prevista en todo el recorrido</text>`;
    } else {
      for (const p of c) l += `<rect x="${X(p.km) - bw / 2}" y="${Hl - 18 - (p.pp || 0) / 100 * 50}" width="${bw}" height="${(p.pp || 0) / 100 * 50}" fill="#3a7dbf"/>`;
      l += `<text x="34" y="${Hl - 64}" class="ej" text-anchor="end">100 %</text><text x="34" y="${Hl - 18}" class="ej" text-anchor="end">0</text>`;
    }
    h += grafica("Probabilidad de lluvia", Hl, l + marcasKm(X, total, Hl - 4));
    h += grafica("Perfil (km)", 110, perfil(D, X, 110, ns, () => ""));
    h += `<p class="pie">Previsión: <a href="https://open-meteo.com" target="_blank" rel="noopener">Open-Meteo.com</a> (CC BY 4.0), consultada el ${fecha(new Date(prev.hora))} a las ${hhmm(new Date(prev.hora))}, a la hora de paso prevista por VenB.${fondo && fondo.atrib ? " Mapa: " + fondo.atrib + "." : ""} Hecho con <a href="https://www.vivirenbici.es" target="_blank" rel="noopener">VenB móvil</a>.</p>`;
    return h;
  }

  // ---------------------------------------------------------------- la infografía, sin mapa
  // res: el plan de calcular(D, salida); conSalida: si hay hora de salida; conLimite: cierres; ns: tramos de noche
  function infografia(D, res, conSalida, conLimite, ns, ICONOS = {}) {
    const total = D.total_km, X = ejeX(total), fin = res[res.length - 1], s0 = res[0].salida;
    const mov = res.reduce((a, r, i) => a + (i ? (r.llegada - res[i - 1].salida) / 60e3 : 0), 0), par = res.reduce((a, r) => a + (r.parada || 0), 0);
    const momento = d => conSalida ? hhmm(d) + (d.toDateString() !== s0.toDateString() ? ` (${fecha(d).slice(0, 5)})` : "") : "+" + durHM((d - s0) / 60e3);
    let h = `<h1>${esc(D.nombre)}</h1>` + (D.subtitulo ? `<p class="sub">${esc(D.subtitulo)}</p>` : "");
    h += `<div class="cifras"><div><b>${kmT(total)} km</b>distancia</div><div><b>+${Math.round(D.total_asc).toLocaleString("es")} m</b>desnivel</div>`
      + `<div><b>${durHM((fin.llegada - s0) / 60e3)}</b>tiempo total</div><div><b>${durHM(mov)}</b>en movimiento</div><div><b>${durHM(par)}</b>paradas</div>`
      + (conSalida ? `<div><b>${hhmm(s0)}</b>salida ${fecha(s0)}</div><div><b>${hhmm(fin.llegada)}</b>final${fin.llegada.toDateString() !== s0.toDateString() ? " " + fecha(fin.llegada) : ""}</div>` : "") + "</div>";
    const FC = { asfalto: "#4a4a4a", tierra: "#b5793a", "?": "#d6d6d6" }, Hp = 300;
    const pts = D.puntos.filter(p => p.control || p.destacado || (p.tipo && ICONOS[p.tipo]));
    h += grafica("Perfil" + (ns.length ? " (sombreado: de noche)" : "") + (D.firme ? " · franja: firme" : ""), Hp, perfil(D, X, Hp, ns, Y => {
      let s = "";
      if (D.firme && D.firme.tramos) for (const [a, b, t] of D.firme.tramos) s += `<rect x="${X(a)}" y="${Hp - 24}" width="${Math.max(1, X(b) - X(a))}" height="6" fill="${FC[t] || FC["?"]}"/>`;
      let ult = -99;
      for (const p of pts) {
        const x = X(p.km), y = Y(p.alt ?? 0), lleno = x - ult < 13;
        s += `<line x1="${x}" x2="${x}" y1="${y}" y2="${lleno ? y - 8 : 104}" stroke="#888" stroke-dasharray="2 2"/>`;
        if (!lleno) { s += `<text transform="translate(${x + 2},100) rotate(-45)" class="pn">${p.tipo && ICONOS[p.tipo] ? ICONOS[p.tipo] + " " : ""}${esc(((p.control ? p.control + " " : "") + p.nombre).slice(0, 24))}</text>`; ult = x; }
      }
      return s;
    }, 112));
    if (D.firme && D.firme.km) {
      const k = D.firme.km;
      h += `<p class="ley">Firme: <b style="color:${FC.asfalto}">▬</b> asfalto ${Math.round(k.asfalto || 0)} km · <b style="color:${FC.tierra}">▬</b> tierra ${Math.round(k.tierra || 0)} km`
        + (k["?"] >= 0.5 ? ` · sin dato ${Math.round(k["?"])} km` : "") + `. La información del firme sale de <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> y puede estar incompleta.</p>`;
    }
    h += `<table><thead><tr><th>Punto</th><th>km</th><th>Tramo</th><th>Altitud</th><th>D+</th><th>Llegada</th><th>Parada</th>${conLimite ? "<th>Cierre</th>" : ""}</tr></thead><tbody>`;
    for (const r of res) {
      const nocheP = conSalida && VenBTiempo.esNoche(r.lat, r.lon, r.llegada);
      h += `<tr${r.control ? ' class="ctrl"' : ""}><td>${r.tipo && ICONOS[r.tipo] ? ICONOS[r.tipo] + " " : ""}${esc((r.control ? r.control + " " : "") + r.nombre)}</td><td>${kmT(r.km)}</td>`
        + `<td>${r.km_tramo ? kmT(r.km_tramo) : ""}</td><td>${r.alt != null ? Math.round(r.alt) + " m" : ""}</td><td>${r.asc_total != null ? "+" + Math.round(r.asc_total) : ""}</td>`
        + `<td>${momento(r.llegada)}${nocheP ? " 🌙" : ""}</td><td>${r.parada ? r.parada + " min" : ""}</td>${conLimite ? `<td>${r.control ? momento(r.cierre) : ""}</td>` : ""}</tr>`;
    }
    h += `</tbody></table><p class="pie">${conSalida ? "" : "Sin hora de salida: tiempos desde la salida. "}Plan calculado por VenB con su método de velocidades por pendiente, fatiga y paradas. Hecho con <a href="https://www.vivirenbici.es" target="_blank" rel="noopener">VenB móvil</a>.</p>`;
    return h;
  }

  function imprimir(html, titulo) {
    const caja = document.getElementById("imprimir"), antes = document.title;
    caja.innerHTML = html;
    document.body.classList.add("imprimiendo");
    document.title = titulo;              // nombre que propone «Guardar como PDF»
    const fin = () => { document.body.classList.remove("imprimiendo"); caja.innerHTML = ""; document.title = antes; window.removeEventListener("afterprint", fin); };
    window.addEventListener("afterprint", fin);
    // espera a que carguen las teselas del mapa (como mucho 6 s; sin conexión salen las guardadas)
    const imgs = [...caja.querySelectorAll("image")];
    const listas = imgs.map(im => new Promise(ok => { im.addEventListener("load", ok, { once: true }); im.addEventListener("error", ok, { once: true }); }));
    Promise.race([Promise.all(listas), new Promise(ok => setTimeout(ok, 6000))]).then(() => setTimeout(() => window.print(), 100));
  }

  return { tiempo, infografia, imprimir };
})();
