"""Altitudes del modelo digital del terreno de 5 m del IGN (MDT05, LiDAR del PNOA), solo España.

Se pide por WCS en teselas de TESELA grados (con un pequeño margen para interpolar en los bordes) que se guardan en la
caché de mapas (mdt05/<fila>_<columna>.tif): una subida o una ruta corta usan pocas teselas y la segunda vez no hay
descargas. Con él, los perfiles de las carreteras de ladera no tienen las subidas y bajadas falsas que da un modelo de
25 m (mezcla el talud y el barranco). Cualquier fallo devuelve None y quien lo llama sigue con su modelo de siempre.
"""
import math
import os
import urllib.request

import numpy as np

WCS = ('https://servicios.idee.es/wcs-inspire/mdt?SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCoverage&COVERAGEID=Elevacion4258_5'
       '&SUBSET=Lat({0:.5f},{1:.5f})&SUBSET=Long({2:.5f},{3:.5f})&FORMAT=image/tiff')
TESELA = 0.05          # grados (unos 5,5 x 4,4 km en la Península; ~4 MB por tesela)
MARGEN = 0.001         # para interpolar en el borde de la tesela
MAX_TESELAS = 80       # más que eso (rutas muy largas) no compensa: se usa el modelo de siempre
PASO_M = 10.0          # perfil cada 10 m
SUAVE_M = 100.0        # suavizado (el MDT05 da metros enteros: sin él, escalones de 1 m)
FUENTE = 'las del modelo del terreno de 5 m del IGN (LiDAR del PNOA), cada 10 m y suavizadas 100 m'

_memoria = {}


def _cache():
    from . import CACHE         # la misma carpeta de caché que el resto de mapas
    d = os.path.join(str(CACHE), 'mdt05')
    os.makedirs(d, exist_ok=True)
    return d


def _tesela(i, j):
    """(alturas, x0, y0, dx, dy) de la tesela de fila i y columna j (esquina sur-oeste i*TESELA, j*TESELA)."""
    if (i, j) in _memoria:
        return _memoria[(i, j)]
    from PIL import Image
    ruta = os.path.join(_cache(), f'{i}_{j}.tif')
    if not os.path.exists(ruta):
        caja = (i * TESELA - MARGEN, (i + 1) * TESELA + MARGEN, j * TESELA - MARGEN, (j + 1) * TESELA + MARGEN)
        req = urllib.request.Request(WCS.format(*caja), headers={'User-Agent': 'VenB/4 (perfiles de puertos)'})
        datos = urllib.request.urlopen(req, timeout=180).read()
        if not datos.startswith((b'II', b'MM')):
            raise RuntimeError('el IGN no ha devuelto el modelo del terreno')
        tmp = ruta + '.tmp'
        with open(tmp, 'wb') as f:
            f.write(datos)
        os.replace(tmp, ruta)
    im = Image.open(ruta)
    a = np.array(im, dtype=float)
    a[a < -100] = np.nan           # sin dato (mar, fuera de España)
    _, _, _, x0, y0, _ = im.tag_v2[33922]
    dx, dy = im.tag_v2[33550][:2]
    _memoria[(i, j)] = (a, x0, y0, dx, dy)
    return _memoria[(i, j)]


def teselas(lat, lon):
    return sorted({(int(math.floor(a / TESELA)), int(math.floor(b / TESELA))) for a, b in zip(lat, lon)})


def altitudes(lat, lon):
    """Altitud (m) en cada punto, por interpolación bilineal; NaN donde no hay dato."""
    lat, lon = np.asarray(lat, float), np.asarray(lon, float)
    sal = np.full(len(lat), np.nan)
    fi, fj = np.floor(lat / TESELA).astype(int), np.floor(lon / TESELA).astype(int)
    for i, j in set(zip(fi.tolist(), fj.tolist())):
        sel = (fi == i) & (fj == j)
        a, x0, y0, dx, dy = _tesela(i, j)
        fx, fy = (lon[sel] - x0) / dx - 0.5, (y0 - lat[sel]) / dy - 0.5
        r, c = np.clip(np.floor(fy).astype(int), 0, a.shape[0] - 2), np.clip(np.floor(fx).astype(int), 0, a.shape[1] - 2)
        ty, tx = np.clip(fy - r, 0, 1), np.clip(fx - c, 0, 1)
        sal[sel] = (a[r, c] * (1 - tx) * (1 - ty) + a[r, c + 1] * tx * (1 - ty) + a[r + 1, c] * (1 - tx) * ty
                    + a[r + 1, c + 1] * tx * ty)
    return sal


def refinar(track, aviso=print):
    """El mismo track con el perfil del MDT05: puntos cada PASO_M sobre el trazado original del GPX y altitud suavizada
    SUAVE_M. None si no se puede (fuera de España, demasiadas teselas, sin red o con huecos)."""
    from .datos import Track, _suavizar
    from .osm import _en_espana
    if track.orig_km is None or len(track.orig_km) < 2 or not _en_espana(track):
        return None
    okm = np.asarray(track.orig_km, float) * 1000.0
    m = np.append(np.arange(0.0, okm[-1], PASO_M), okm[-1])
    lat, lon = np.interp(m, okm, track.orig_lat), np.interp(m, okm, track.orig_lon)
    n = len(teselas(lat, lon))
    if n > MAX_TESELAS:
        aviso(f'  la ruta es muy extensa para el modelo de 5 m ({n} teselas): uso el de siempre')
        return None
    try:
        ele = altitudes(lat, lon)
    except Exception as ex:
        aviso(f'  aviso: no se pudo consultar el modelo de 5 m del IGN ({ex}); uso el de siempre')
        return None
    if np.isnan(ele).mean() > 0.02:
        aviso('  el modelo de 5 m del IGN no cubre todo el track: uso el de siempre')
        return None
    if np.isnan(ele).any():
        ok = ~np.isnan(ele)
        ele = np.interp(np.arange(len(ele)), np.flatnonzero(ok), ele[ok])
    ele = _suavizar(ele, SUAVE_M, PASO_M)
    return Track(lat, lon, ele, m / 1000.0, track.nombre, FUENTE, track.orig_lat, track.orig_lon, track.orig_km)
