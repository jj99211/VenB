// VenB móvil: recorrido animado (4.27), a semejanza del vídeo «Track y perfil animado» de VenB de escritorio (video.py) y de
// VideoRuta: el track se dibuja solo sobre el mapa de la zona oscurecido, con el perfil creciendo debajo, los km, el desnivel y
// los puntos con su nombre. Se dibuja en el móvil con las teselas que guardó la ruta, así que vale para cualquiera y sin
// cobertura; no es un fichero de vídeo.
// VenB © José A. Jiménez (https://www.vivirenbici.es). Licencia CC BY-NC-SA 4.0.
"use strict";
const VenBAnimado = (() => {
  const SEGUNDOS = 12, $ = id => document.getElementById(id);
  const coma = (v, d = 0) => { const [e, f] = v.toFixed(d).split("."); return e.replace(/\B(?=(\d{3})+$)/g, ".") + (f ? "," + f : ""); };
  let turno = 0;         // cada apertura, repetición o cierre invalida la animación anterior

  const mx = lon => (lon + 180) / 360;                 // Web Mercator, el mundo de 0 a 1
  const my = lat => { const r = lat * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2; };

  function texto(g, t, x, y, px, { ancla = "left", alfa = 1, peso = 700 } = {}) {
    g.save(); g.globalAlpha = alfa; g.font = `${peso} ${px}px system-ui, sans-serif`; g.textAlign = ancla; g.lineJoin = "round";
    g.strokeStyle = "rgba(0,0,0,.75)"; g.lineWidth = Math.max(2, px * .2); g.strokeText(t, x, y);
    g.fillStyle = "#fff"; g.fillText(t, x, y); g.restore();
  }
  function recortar(g, t, px, largo) {
    g.font = `700 ${px}px system-ui, sans-serif`;
    if (g.measureText(t).width <= largo) return t;
    while (t && g.measureText(t + "…").width > largo) t = t.slice(0, -1);
    return t.trimEnd() + "…";
  }
  function camino(g, pts, n) { g.beginPath(); for (let i = 0; i < n; i++) g[i ? "lineTo" : "moveTo"](pts[i][0], pts[i][1]); }

  // los puntos cuyo nombre cabe: la salida, el final y los controles primero; después, los que tienen tipo y el resto
  function elegir(D, max) {
    const n = D.puntos.length, peso = (p, i) => i === 0 || i === n - 1 ? 0 : p.control ? 1 : p.tipo || p.destacado ? 2 : 3;
    return D.puntos.map((p, i) => ({ p, w: peso(p, i) })).sort((a, b) => a.w - b.w).slice(0, Math.max(2, max)).map(x => x.p).sort((a, b) => a.km - b.km);
  }

  // teselas que cubren el lienzo: el zoom que da suficiente detalle; sin cobertura, los guardados y solo junto al track
  async function ponerFondo(g, D, fondo, W, alto, geo, vivo) {
    const mundo = geo.e, z = fondo.zooms.find(q => 256 * 2 ** q >= mundo * .7) || fondo.zooms[fondo.zooms.length - 1], N = 2 ** z, lado = mundo / N;
    let lista = new Set();
    const x0 = Math.floor(-geo.x / lado), x1 = Math.floor((W - geo.x) / lado), y0 = Math.floor(-geo.y / lado), y1 = Math.floor((alto - geo.y) / lado);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) <= 80) for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) lista.add(x + "/" + y);
    else for (const t of D.trazo) { const x = Math.floor(mx(t[1]) * N), y = Math.floor(my(t[0]) * N); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) lista.add((x + a) + "/" + (y + b)); }
    lista = [...lista];
    let i = 0, faltan = 0;
    await Promise.all(Array.from({ length: 8 }, async () => {
      while (i < lista.length && vivo()) {
        const [x, y] = lista[i++].split("/").map(Number);
        const b = await VenBImprimir.tesela(fondo.url.replace("{z}", z).replace("{x}", x).replace("{y}", fondo.tms ? N - 1 - y : y), fondo.cache);
        if (!b) { faltan++; continue; }
        try { const im = await createImageBitmap(b); g.drawImage(im, geo.x + x * lado, geo.y + y * lado, lado + .6, lado + .6); im.close(); } catch (e) { faltan++; }
      }
    }));
    return faltan;
  }

  const indice = (ks, k) => { let a = 0, b = ks.length - 1; while (a < b) { const c = (a + b + 1) >> 1; if (ks[c] <= k) a = c; else b = c - 1; } return a; };
  const en = (ks, pts, k) => { const i = indice(ks, k), j = Math.min(i + 1, ks.length - 1), t = ks[j] > ks[i] ? Math.min(1, Math.max(0, (k - ks[i]) / (ks[j] - ks[i]))) : 0; return { i, q: [pts[i][0] + (pts[j][0] - pts[i][0]) * t, pts[i][1] + (pts[j][1] - pts[i][1]) * t] }; };

  async function abrir(D, fondo, ICONOS) {
    const dlg = $("animado-dlg"), cv = $("animado"), mio = ++turno, vivo = () => mio === turno && dlg.open;
    if (!dlg.open) dlg.showModal();
    const R = cv.getBoundingClientRect(), W = R.width, H = R.height, f = Math.min(window.devicePixelRatio || 1, 2.5), g = cv.getContext("2d");
    cv.width = Math.round(W * f); cv.height = Math.round(H * f); g.setTransform(f, 0, 0, f, 0, 0);
    g.fillStyle = "#111"; g.fillRect(0, 0, W, H);
    texto(g, "Preparando el mapa…", W / 2, H / 2, 16, { ancla: "center" });

    // reparto: título, mapa, nombres en vertical, perfil y cifras; con el móvil apaisado, el mapa a la izquierda y lo demás a la derecha
    const ancho = W > H * 1.2, izq = ancho ? W * .5 : 0;
    const bajo = H < 480, px = bajo ? 11 : 13, m = 16, nombres = ancho ? H * .3 : bajo ? 80 : Math.min(150, H * .2), pie = 44, alPerfil = H * (ancho ? .26 : .15);
    const yPerfil1 = H - pie - 14, yPerfil0 = yPerfil1 - alPerfil, yNombres = yPerfil0 - 14, yMapa1 = ancho ? H - 16 : yNombres - nombres - 8, yMapa0 = 50, wMapa = ancho ? izq : W;
    // mapa, con el norte arriba
    const X = D.trazo.map(t => mx(t[1])), Y = D.trazo.map(t => my(t[0]));
    const x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y);
    const e = Math.min((wMapa - 2 * m - 12) / Math.max(x1 - x0, 1e-9), (yMapa1 - yMapa0 - 24) / Math.max(y1 - y0, 1e-9));
    const geo = { e, x: wMapa / 2 - (x0 + x1) / 2 * e, y: (yMapa0 + yMapa1) / 2 - (y0 + y1) / 2 * e };
    const pm = X.map((x, i) => [geo.x + x * e, geo.y + Y[i] * e]), kmM = D.trazo.map(t => t[2]);
    // perfil y desnivel acumulado
    const T = D.track, total = D.total_km, ele = T.map(t => t[2]), lo = Math.min(...ele), hi = Math.max(...ele), rango = Math.max(hi - lo, 50);
    const PX = k => izq + m + k / total * (W - izq - 2 * m), PY = v => yPerfil1 - (v - lo + rango * .06) / (rango * 1.1) * alPerfil;
    const pp = T.map(t => [PX(t[3]), PY(t[2])]), kmP = T.map(t => t[3]);
    const sube = []; ele.reduce((a, v, i) => (sube[i] = a + (i ? Math.max(0, v - ele[i - 1]) : 0)), 0);
    const esc = sube[sube.length - 1] > 0 ? D.total_asc / sube[sube.length - 1] : 0;
    // nombres en vertical, sin pisarse
    const paso = px * 1.35, ctl = elegir(D, Math.floor((W - izq - 2 * m) / paso)).map(p => ({ p, m: P(p), q: en(kmP, pp, p.km).q }));
    function P(p) { return [geo.x + mx(p.lon) * e, geo.y + my(p.lat) * e]; }
    ctl.forEach((c, i) => { c.x = Math.max(c.q[0], i ? ctl[i - 1].x + paso : izq + m + px * .5); });
    for (let i = ctl.length - 1, tope = W - m; i >= 0; i--) { ctl[i].x = Math.min(ctl[i].x, tope); tope = ctl[i].x - paso; }
    ctl.forEach(c => { c.t = recortar(g, (c.p.tipo && ICONOS[c.p.tipo] ? ICONOS[c.p.tipo] + " " : "") + (c.p.control ? c.p.control + " " : "") + c.p.nombre, px, nombres); });

    // lo fijo, una sola vez: mapa oscurecido, ruta completa tenue, título y atribución
    const base = document.createElement("canvas"); base.width = cv.width; base.height = cv.height;
    const b = base.getContext("2d"); b.setTransform(f, 0, 0, f, 0, 0);
    b.fillStyle = "#333"; b.fillRect(0, 0, W, H);
    await ponerFondo(b, D, fondo, W, H, geo, vivo);
    if (!vivo()) return;
    const velo = ancho ? b.createLinearGradient(izq - 24, 0, izq + 4, 0) : b.createLinearGradient(0, yMapa1 - 10, 0, yMapa1 + 24);
    velo.addColorStop(0, "rgba(0,0,0,.25)"); velo.addColorStop(1, "rgba(0,0,0,.68)");
    b.fillStyle = velo; b.fillRect(0, 0, W, H);
    b.lineJoin = b.lineCap = "round"; b.strokeStyle = "rgba(255,255,255,.5)"; b.lineWidth = 2;
    camino(b, pm, pm.length); b.stroke(); camino(b, pp, pp.length); b.stroke();
    texto(b, recortar(b, D.nombre, 19, W - 2 * m), W / 2, 32, 19, { ancla: "center" });
    texto(b, fondo.atrib.replace(/<[^>]+>/g, ""), W / 2, H - 4, 9, { ancla: "center", alfa: .8, peso: 400 });

    function cuadro(t) {
      const k = t * total, a = en(kmM, pm, k), c = en(kmP, pp, k);
      g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(base, 0, 0); g.setTransform(f, 0, 0, f, 0, 0);
      g.lineJoin = g.lineCap = "round";
      for (const [pts, r, ancho] of [[pm, a, 4.5], [pp, c, 3]]) {
        camino(g, pts, r.i + 1); g.lineTo(r.q[0], r.q[1]);
        g.strokeStyle = "rgba(0,0,0,.6)"; g.lineWidth = ancho + 3; g.stroke(); g.strokeStyle = "#fff"; g.lineWidth = ancho; g.stroke();
      }
      camino(g, pp, c.i + 1); g.lineTo(c.q[0], c.q[1]); g.lineTo(c.q[0], yPerfil1); g.lineTo(pp[0][0], yPerfil1); g.closePath(); g.fillStyle = "rgba(255,255,255,.2)"; g.fill();
      const punto = (q, r, lleno, alfa) => { g.globalAlpha = alfa; g.beginPath(); g.arc(q[0], q[1], r, 0, 7); g.fillStyle = lleno ? "#fff" : "rgba(0,0,0,.5)"; g.fill(); g.lineWidth = 2; g.strokeStyle = lleno ? "#111" : "#fff"; g.stroke(); g.globalAlpha = 1; };
      for (const x of ctl) {
        const ya = k >= x.p.km - 1e-6, alfa = ya ? 1 : .6;
        g.globalAlpha = alfa * .6; g.strokeStyle = "#fff"; g.lineWidth = 1; g.beginPath(); g.moveTo(x.q[0], x.q[1]); g.lineTo(x.q[0], yPerfil0 - 4); g.lineTo(x.x, yNombres); g.stroke(); g.globalAlpha = 1;
        punto(x.q, 4, ya, alfa); punto(x.m, 5.5, ya, Math.max(alfa, .85));
        g.save(); g.translate(x.x + px * .35, yNombres - 3); g.rotate(-Math.PI / 2); texto(g, x.t, 0, 0, px, { alfa }); g.restore();
      }
      if (t < 1) for (const [q, r] of [[a.q, 8], [c.q, 6]]) { g.beginPath(); g.arc(q[0], q[1], r, 0, 7); g.fillStyle = "#d81b60"; g.fill(); g.lineWidth = 2.5; g.strokeStyle = "#fff"; g.stroke(); }
      texto(g, coma(k, 1) + " km", izq + m, H - 22, 22);
      texto(g, "+" + coma(t >= 1 ? D.total_asc : sube[c.i] * esc) + " m", W - m, H - 22, 22, { ancla: "right" });
    }
    let t0 = null;
    const sigue = ahora => {
      if (!vivo()) return;
      if (t0 === null) t0 = ahora;
      const t = Math.min(1, (ahora - t0) / (SEGUNDOS * 1000));
      cuadro(t); if (t < 1) requestAnimationFrame(sigue);
    };
    requestAnimationFrame(sigue);
    const otra = () => { if (dlg.open) abrir(D, fondo, ICONOS); };
    $("animado-repetir").onclick = otra;
    $("animado-cerrar").onclick = () => dlg.close();
    dlg.onclose = () => { turno++; window.removeEventListener("resize", girar); };
    window.removeEventListener("resize", girar); alGirar = otra; window.addEventListener("resize", girar);
  }
  // ---------- miniatura para las listas de rutas (4.34): lo mismo, cuadrado, sin textos ni nombres y en bucle
  const LADO = 112, CICLO = 8000, FINAL = 2000;       // px de CSS; ms de recorrido y de ruta completa
  const aligerar = (pts, n) => { const p = Math.max(1, Math.floor(pts.length / n)); return pts.filter((x, i) => i % p === 0 || i === pts.length - 1); };
  // {mini, faltan}: mini, lo necesario para moverla; faltan, imágenes del mapa que no se han conseguido. guardado: el fondo ya hecho
  async function preparar(D, fondo, guardado) {
    const f = Math.min(window.devicePixelRatio || 1, 2.5), S = LADO, base = document.createElement("canvas"), b = base.getContext("2d");
    base.width = base.height = Math.round(S * f); b.setTransform(f, 0, 0, f, 0, 0);
    const M = aligerar(D.trazo, 300), X = M.map(t => mx(t[1])), Y = M.map(t => my(t[0]));
    const x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y);
    const e = Math.min((S - 18) / Math.max(x1 - x0, 1e-9), 66 / Math.max(y1 - y0, 1e-9)), geo = { e, x: S / 2 - (x0 + x1) / 2 * e, y: 42 - (y0 + y1) / 2 * e };
    const T = aligerar(D.track, 220), ele = T.map(t => t[2]), lo = Math.min(...ele), rango = Math.max(Math.max(...ele) - lo, 50), total = D.total_km;
    const mini = { base, f, total, pm: M.map((t, i) => [geo.x + X[i] * e, geo.y + Y[i] * e]), kmM: M.map(t => t[2]),
                   pp: T.map(t => [6 + t[3] / total * (S - 12), S - 6 - (t[2] - lo) / rango * 20]), kmP: T.map(t => t[3]) };
    let im = null, faltan = 0;
    if (guardado) try { im = await createImageBitmap(guardado); } catch (x) {}
    if (im) { b.drawImage(im, 0, 0, S, S); im.close(); return { mini, faltan }; }
    b.fillStyle = "#333"; b.fillRect(0, 0, S, S);
    faltan = await ponerFondo(b, D, fondo, S, S, geo, () => true);
    const velo = b.createLinearGradient(0, S - 40, 0, S - 24);
    velo.addColorStop(0, "rgba(0,0,0,.4)"); velo.addColorStop(1, "rgba(0,0,0,.7)");
    b.fillStyle = velo; b.fillRect(0, 0, S, S);
    b.lineJoin = b.lineCap = "round"; b.strokeStyle = "rgba(255,255,255,.55)"; b.lineWidth = 1.5;
    for (const pts of [mini.pm, mini.pp]) { camino(b, pts, pts.length); b.stroke(); }
    return { mini, faltan };
  }
  // la dibuja en su lienzo mientras siga a la vista; con «reducir movimiento», solo la ruta completa
  function mover(cv, m, visible) {
    const g = cv.getContext("2d"), quieta = matchMedia("(prefers-reduced-motion: reduce)").matches, vez = cv.vez = (cv.vez || 0) + 1;
    if (cv.width !== m.base.width) cv.width = cv.height = m.base.width;
    if (cv.inicio === undefined) cv.inicio = performance.now();
    let antes = -100;
    const cuadro = ahora => {
      if (cv.vez !== vez || !cv.isConnected || !visible()) return;
      if (!quieta) requestAnimationFrame(cuadro);
      if (ahora - antes < 32) return;               // 30 imágenes por segundo: basta y gasta menos
      antes = ahora;
      const t = quieta ? 1 : Math.min(1, Math.max(0, ahora - cv.inicio) % (CICLO + FINAL) / CICLO), k = t * m.total;
      g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(m.base, 0, 0); g.setTransform(m.f, 0, 0, m.f, 0, 0);
      g.lineJoin = g.lineCap = "round";
      for (const [pts, ks, ancho] of [[m.pm, m.kmM, 2.6], [m.pp, m.kmP, 1.8]]) {
        const r = en(ks, pts, k);
        camino(g, pts, r.i + 1); g.lineTo(r.q[0], r.q[1]);
        g.strokeStyle = "rgba(0,0,0,.6)"; g.lineWidth = ancho + 2; g.stroke(); g.strokeStyle = "#fff"; g.lineWidth = ancho; g.stroke();
        if (t < 1) { g.beginPath(); g.arc(r.q[0], r.q[1], ancho * 1.6, 0, 7); g.fillStyle = "#d81b60"; g.fill(); g.lineWidth = 1.3; g.stroke(); }
      }
    };
    requestAnimationFrame(cuadro);
  }

  let alGirar = null, reloj = null;
  const girar = () => { clearTimeout(reloj); reloj = setTimeout(() => alGirar && alGirar(), 250); };      // al girar el móvil, otra vez a la medida
  return { abrir, preparar, mover };
})();
