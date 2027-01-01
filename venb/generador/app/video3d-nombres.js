// Vídeo 3D de la ruta (4.37): propone el subtítulo de cada foto con el nombre del sitio. Primero, los puntos del plan; si no hay
// ninguno al lado, OpenStreetMap a través de Photon (komoot): se le envía un punto de la ruta, nunca la foto.
// VenB © José A. Jiménez (https://www.vivirenbici.es). Licencia CC BY-NC-SA 4.0.
const metros = (a, b, c, d) => Math.hypot((a - c) * 111200, (b - d) * 111200 * Math.cos(a * Math.PI / 180));
const SITIOS = "&osm_tag=mountain_pass&osm_tag=tourism:viewpoint&osm_tag=historic:castle&osm_tag=historic:monastery&osm_tag=natural:peak", PUEBLOS = "&osm_tag=place:city&osm_tag=place:town&osm_tag=place:village&osm_tag=place:hamlet";
const ALCANCE = { mountain_pass: 500, viewpoint: 250, castle: 300, monastery: 300, peak: 200, city: 4000, town: 2000, village: 1000, hamlet: 600 };
const hechos = new Map(); let cola = Promise.resolve(), ultima = 0;
// de una en una y con pausa: es un servicio público y gratuito
function pedir(lat, lon, filtro, radio) {
  const r = cola.then(async () => {
    const e = 600 - (Date.now() - ultima); if (e > 0) await new Promise(q => setTimeout(q, e)); ultima = Date.now();
    const a = new AbortController(), t = setTimeout(() => a.abort(), 8000);
    try { const x = await fetch(`https://photon.komoot.io/reverse?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}&radius=${radio}&limit=10${filtro}`, { signal: a.signal }); if (!x.ok) throw new Error("Photon " + x.status); return (await x.json()).features || []; } finally { clearTimeout(t); }
  });
  cola = r.catch(() => {}); return r;
}
const cerca = (L, lat, lon) => L.map(f => ({ n: f.properties.name, tipo: f.properties.osm_key === "mountain_pass" ? "mountain_pass" : f.properties.osm_value, d: metros(lat, lon, f.geometry.coordinates[1], f.geometry.coordinates[0]) })).filter(x => x.n).sort((a, b) => a.d - b.d);
// {texto, osm} o null. R: la ruta (puntos y den)
export function proponer(km, R) {
  const p = R.puntos.filter(x => x.nombre && !/^(punto|salida|llegada|final|inicio)$/i.test(x.nombre)).reduce((a, b) => !a || Math.abs(b.km - km) < Math.abs(a.km - km) ? b : a, null);
  if (p && Math.abs(p.km - km) < .7) return Promise.resolve({ texto: p.nombre.slice(0, 70), osm: false });
  const clave = Math.round(km * 4); if (!hechos.has(clave)) { const r = buscar(km, R); hechos.set(clave, r); r.catch(() => hechos.delete(clave)); }      // si falla la red, se podrá repetir
  return hechos.get(clave);
}
async function buscar(km, R) {
  let q = R.den[0]; for (const d of R.den) { if (d[2] > km) break; q = d; }
  const [lat, lon] = q, s = cerca(await pedir(lat, lon, SITIOS, 1), lat, lon).filter(x => x.d < ALCANCE[x.tipo]);
  let t = (s.find(x => x.tipo === "mountain_pass") || s[0] || {}).n;
  if (!t) { const v = cerca(await pedir(lat, lon, PUEBLOS, 12), lat, lon), en = v.find(x => x.d < ALCANCE[x.tipo]); t = en ? en.n : v[0] ? "Cerca de " + v[0].n : ""; }
  return t ? { texto: t.slice(0, 70), osm: true } : null;
}
