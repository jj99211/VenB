"""Detalle geográfico para mapas de poca extensión (perfiles de puertos): todo lo que tiene nombre en el
Nomenclátor Geográfico Básico de España (cortijos, parajes, arroyos, cerros, fuentes, collados y núcleos de
población, con su posición oficial) y los cauces de arroyos y ríos de OpenStreetMap (líneas). Solo España.

Cada consulta se guarda en la caché (la del NGBE por recuadro redondeado; la de Overpass, por su texto).
"""
import hashlib
import json
import sys
import time

import requests

from . import CACHE as _CACHE
from . import guardar as _guardar
from .ngbe import URL, AGENTE, _texto

CACHE = _CACHE / "ngbe_detalle"

# tipos del NGBE (gn:localType) → clase que dibuja el mapa
CLASES = {
    "Capital de municipio": "pueblo", "Entidad singular": "pueblo", "Núcleos de población": "pueblo",
    "Entidad colectiva": "pueblo", "Diseminado": "aldea",
    "Edificación": "casa",
    "Curso natural de agua": "arroyo", "Hidrónimo puntual": "fuente",
    "Montaña": "cerro", "Paso de montaña": "collado",
    "Paraje": "paraje", "Depresión": "paraje", "Llanura": "paraje", "Vertientes": "paraje",
}


def _redondo(v, paso=0.01):
    return round(round(v / paso) * paso, 4)


def _ngbe(s, o, n, e):
    s, o, n, e = _redondo(s), _redondo(o), _redondo(n), _redondo(e)
    fichero = CACHE / f"{s:.2f}_{o:.2f}_{n:.2f}_{e:.2f}.json"
    if fichero.exists():
        return json.loads(fichero.read_text())
    filtro = ('<fes:Filter xmlns:fes="http://www.opengis.net/fes/2.0" xmlns:gn="http://inspire.ec.europa.eu/schemas/gn/4.0" '
              'xmlns:gml="http://www.opengis.net/gml/3.2"><fes:BBOX><fes:ValueReference>gn:geometry</fes:ValueReference>'
              '<gml:Envelope srsName="urn:ogc:def:crs:EPSG::4326">'
              f'<gml:lowerCorner>{s:.3f} {o:.3f}</gml:lowerCorner><gml:upperCorner>{n:.3f} {e:.3f}</gml:upperCorner>'
              '</gml:Envelope></fes:BBOX></fes:Filter>')
    ultimo = None
    for intento in range(4):
        try:
            r = requests.get(URL, params={"SERVICE": "WFS", "VERSION": "2.0.0", "REQUEST": "GetFeature",
                                          "TYPENAMES": "GN:NamedPlace", "OUTPUTFORMAT": "application/geo+json",
                                          "FILTER": filtro}, headers=AGENTE, timeout=180)
            if r.status_code == 200:
                lugares = []
                for f in r.json().get("features", []):
                    p, g = f.get("properties") or {}, f.get("geometry") or {}
                    nombre = _texto(p, "name", "GeographicalName", "spelling", "SpellingOfName", "text")
                    tipo = _texto(p, "localType", "LocalisedCharacterString", "value")
                    if nombre and tipo and g.get("type") == "Point":
                        lugares.append({"nombre": nombre, "tipo": tipo, "clase": CLASES.get(tipo),
                                        "lon": g["coordinates"][0], "lat": g["coordinates"][1]})
                CACHE.mkdir(parents=True, exist_ok=True)
                _guardar(fichero, json.dumps(lugares, ensure_ascii=False))
                return lugares
            ultimo = f"HTTP {r.status_code}"
        except (requests.RequestException, ValueError) as ex:
            ultimo = ex
        time.sleep(3 * (intento + 1))
    raise RuntimeError(f"el Nomenclátor del IGN no responde: {ultimo}")


def _cauces(s, o, n, e):
    from .osm import _consulta
    q = (f'[out:json][timeout:120];way["waterway"~"^(stream|river|canal)$"]'
         f'({_redondo(s):.3f},{_redondo(o):.3f},{_redondo(n):.3f},{_redondo(e):.3f});out geom qt;')
    cauces = []
    for el in _consulta(q).get("elements", []):
        geo = el.get("geometry")
        if geo and len(geo) > 1:
            cauces.append({"nombre": (el.get("tags") or {}).get("name"), "tipo": el["tags"].get("waterway"),
                           "puntos": [(p["lat"], p["lon"]) for p in geo]})
    return cauces


def detalle(bbox):
    """bbox: (sur, oeste, norte, este). Devuelve {"lugares": [...], "cauces": [...], "fallos": [...]}."""
    res = {"lugares": [], "cauces": [], "fallos": []}
    print("  detalle del entorno (Nomenclátor del IGN y arroyos de OpenStreetMap)…", file=sys.stderr)
    try:
        res["lugares"] = [l for l in _ngbe(*bbox) if l["clase"]]
    except Exception as ex:
        res["fallos"].append(f"nombres del IGN ({ex})")
    try:
        res["cauces"] = _cauces(*bbox)
    except Exception as ex:
        res["fallos"].append(f"arroyos ({ex})")
    return res
