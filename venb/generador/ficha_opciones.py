"""Opciones de la ficha «versión club» (sin dependencias pesadas: las usa la página del Planificador)."""
import json
import os

RECURSOS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "recursos")
BANDERAS = os.path.join(RECURSOS, "banderas")
TIPOS_RUTA = {"carretera": "Carretera", "gravel": "Gravel", "montana": "Montaña", "mixta": "Mixta", "urbana": "Urbana"}
MAPAS = {"personal": "Mapa personal", "alballut": "Mapa ilustrado (Al-Ballut)", "tronos": "Mapa «Juego de Tronos»",
         "ign_mtn": "IGN: topográfico (MTN)", "ign_base": "IGN Base", "ign_orto": "IGN: ortofoto con rótulos",
         "topo": "Topográfico (OpenStreetMap)"}


def banderas():
    try:
        with open(os.path.join(BANDERAS, "banderas.json"), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return []
