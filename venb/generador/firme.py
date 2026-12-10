"""Tipo de firme a lo largo del track (4.10): asfalto o tierra, según las vías de OpenStreetMap.

Una consulta a Overpass por trozo del track (las vías «highway» a menos de 20 m de una línea simplificada del track), con
la caché y los servidores de osm.py. Cada punto del track (cada 25 m) toma la vía más cercana a menos de 25 m y su firme:
la etiqueta «surface» si la tiene; si no, «tracktype» en las pistas; si tampoco, lo habitual según el tipo de vía
(carreteras y calles, asfalto; pistas y caminos, tierra). Sin vía cerca, «sin dato». OpenStreetMap no está completo:
la página lo avisa. El mismo método está en JavaScript para VenB móvil (generador/tiempo.js, VenBTiempo.firme).
"""
import math

import numpy as np

ASFALTO = {"asphalt", "paved", "concrete", "concrete:plates", "concrete:lanes", "paving_stones", "sett", "cobblestone",
           "unhewn_cobblestone", "metal", "chipseal", "bricks"}
TIERRA = {"unpaved", "gravel", "fine_gravel", "compacted", "dirt", "earth", "ground", "grass", "sand", "mud", "pebblestone",
          "rock", "woodchips", "grass_paver", "clay", "stepping_stones"}
VIAS_ASFALTO = {"motorway", "trunk", "primary", "secondary", "tertiary", "unclassified", "residential", "living_street",
                "service", "motorway_link", "trunk_link", "primary_link", "secondary_link", "tertiary_link", "cycleway",
                "pedestrian", "road", "busway"}
VIAS_TIERRA = {"track", "path", "bridleway", "footway"}
RADIO_M = 25
TROZO = 150          # puntos de la línea simplificada por consulta


def tipo_via(tags):
    s = (tags.get("surface") or "").split(";")[0].strip()
    if s in ASFALTO:
        return "asfalto"
    if s in TIERRA:
        return "tierra"
    h = tags.get("highway", "")
    if h == "track":
        return "asfalto" if tags.get("tracktype") == "grade1" else "tierra"
    if h in VIAS_ASFALTO:
        return "asfalto"
    if h in VIAS_TIERRA:
        return "tierra"
    return "?"


def calcular(track, consulta=None):
    """{"tramos": [[km0, km1, "asfalto"|"tierra"|"?"], …], "km": {tipo: km}} o None si no se pudo consultar."""
    from . import osm
    from .datos import simplificar
    # pocos intentos: con el servidor saturado, la ruta se genera sin firme en vez de esperar minutos
    consulta = consulta or (lambda q: osm._consulta(q, intentos=4))
    lat, lon, km = np.asarray(track.lat, float), np.asarray(track.lon, float), np.asarray(track.km, float)
    idx = simplificar(lat, lon, 10.0)
    vias = {}
    for i in range(0, len(idx), TROZO - 1):
        trozo = idx[i:i + TROZO]
        if len(trozo) < 2 and i:
            break
        coords = ",".join(f"{lat[j]:.5f},{lon[j]:.5f}" for j in trozo)
        q = f'[out:json][timeout:120];way(around:{RADIO_M - 5},{coords})["highway"];out tags geom;'
        try:
            datos = consulta(q)
        except Exception:
            return None
        for el in datos.get("elements", []):
            if el.get("type") == "way" and el.get("geometry"):
                vias[el["id"]] = el
    if not vias:
        return None
    # segmentos de todas las vías en una rejilla (en metros, proyección local) para buscar el más cercano
    lat0 = math.radians(float(lat.mean()))
    mx, my = 111320 * math.cos(lat0), 110540
    celda = 60.0
    rejilla = {}
    for v in vias.values():
        t = tipo_via(v.get("tags", {}))
        g = v["geometry"]
        for a, b in zip(g[:-1], g[1:]):
            ax, ay, bx, by = a["lon"] * mx, a["lat"] * my, b["lon"] * mx, b["lat"] * my
            for cx in range(int(min(ax, bx) // celda) - 1, int(max(ax, bx) // celda) + 2):
                for cy in range(int(min(ay, by) // celda) - 1, int(max(ay, by) // celda) + 2):
                    rejilla.setdefault((cx, cy), []).append((ax, ay, bx, by, t))
    tipos = []
    for la, lo in zip(lat, lon):
        px, py = lo * mx, la * my
        mejor, dmin = "?", RADIO_M ** 2
        for ax, ay, bx, by, t in rejilla.get((int(px // celda), int(py // celda)), ()):
            dx, dy = bx - ax, by - ay
            l2 = dx * dx + dy * dy
            f = 0.0 if l2 == 0 else max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / l2))
            d = (ax + f * dx - px) ** 2 + (ay + f * dy - py) ** 2
            if d < dmin:
                dmin, mejor = d, t
        tipos.append(mejor)
    return tramos([float(k) for k in km], tipos)


def tramos(km, tipos, minimo_km=0.1):
    """Agrupa los tipos de cada punto en tramos y quita los de menos de `minimo_km` (cruces, puentes), que se suman al
    tramo anterior. Devuelve {"tramos": [[km0, km1, tipo]], "km": {tipo: km}}."""
    t = []
    for k, ti in zip(km, tipos):
        if t and t[-1][2] == ti:
            t[-1][1] = k
        else:
            if t:
                t[-1][1] = k
            t.append([k, k, ti])
    limpio = []
    for tr in t:
        if limpio and (tr[1] - tr[0] < minimo_km or limpio[-1][2] == tr[2]):
            limpio[-1][1] = tr[1]
        else:
            limpio.append(tr)
    # un tramo corto al principio se une al siguiente
    if len(limpio) > 1 and limpio[0][1] - limpio[0][0] < minimo_km:
        limpio[1][0] = limpio[0][0]
        limpio.pop(0)
    suma = {}
    for a, b, ti in limpio:
        suma[ti] = suma.get(ti, 0) + (b - a)
    return {"tramos": [[round(a, 3), round(b, 3), ti] for a, b, ti in limpio], "km": {k: round(v, 1) for k, v in suma.items()}}
