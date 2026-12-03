"""Perfil 3D de un puerto (experimental): el track como una cortina en perspectiva, con la altura de cada punto y el
color de la pendiente de cada tramo de ~100 m (bajadas en gris), sobre un suelo con cuadrícula.

El ángulo de vista se elige solo: de lado respecto a la dirección general de la subida, girando hasta ±40° para que la
cortina se tape lo menos posible (herraduras); la exageración vertical también es automática y se indica en la hoja.
VenB © José A. Jiménez (https://www.vivirenbici.es). Licencia CC BY-NC-SA 4.0.
"""
import numpy as np
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.colors import to_rgb  # noqa: E402
from matplotlib.patches import Polygon  # noqa: E402

from . import estilo as E  # noqa: E402
from .altimetria import SUAVE, TINTA, _cabecera, _pie, leyenda_pendientes, num  # noqa: E402

ELEVACION = np.radians(34)          # inclinación de la cámara sobre el horizonte
GRIS_BAJADA = "#b9b9b9"
PASO_M = 100                        # longitud de cada tramo coloreado
PUNTOS_VISIBILIDAD = 260            # tramos con los que se estima lo que se tapa


def _metros(lat, lon):
    lat0, lon0 = float(np.mean(lat)), float(np.mean(lon))
    return (np.asarray(lon) - lon0) * np.cos(np.radians(lat0)) * 111320.0, (np.asarray(lat) - lat0) * 110540.0


def _vista(x, y, angulo):
    """(derecha, profundidad) de cada punto para una cámara que mira en la dirección `angulo` (rad, 0 = este)."""
    v = np.array([np.cos(angulo), np.sin(angulo)])
    r = np.array([v[1], -v[0]])
    return x * r[0] + y * r[1], x * v[0] + y * v[1]


def _proyectar(der, prof, z, exag):
    return der, z * exag * np.cos(ELEVACION) + prof * np.sin(ELEVACION)


def _visible(der, prof, z, exag):
    """Parte de la línea de cumbres que se ve (0–1): un punto se tapa si un tramo más cercano lo cubre en pantalla."""
    n = len(der)
    idx = np.linspace(0, n - 1, min(n, PUNTOS_VISIBILIDAD)).astype(int)
    d, p, h = der[idx], prof[idx], z[idx]
    sx, sy_top = _proyectar(d, p, h, exag)
    _, sy_bot = _proyectar(d, p, np.zeros_like(h), exag)
    x0, x1 = sx[:-1], sx[1:]
    t0, t1, b0, b1 = sy_top[:-1], sy_top[1:], sy_bot[:-1], sy_bot[1:]
    pm = (p[:-1] + p[1:]) / 2
    vistos = 0
    for k in range(len(sx)):
        px, py, pp = sx[k], sy_top[k] - 1e-6, p[k]
        lo, hi = np.minimum(x0, x1), np.maximum(x0, x1)
        cand = (lo <= px) & (px <= hi) & (pm < pp - 1.0)
        if not cand.any():
            vistos += 1
            continue
        f = np.where(np.abs(x1 - x0) > 1e-9, (px - x0) / np.where(np.abs(x1 - x0) > 1e-9, x1 - x0, 1), 0.5)
        top = t0 + f * (t1 - t0)
        bot = b0 + f * (b1 - b0)
        if not (cand & (bot <= py) & (py <= top)).any():
            vistos += 1
    return vistos / len(sx)


def elegir_vista(x, y, z, km):
    """Ángulo de la cámara y exageración vertical. De lado respecto a la dirección general (componente principal), con
    la subida de izquierda a derecha; se prueban giros de hasta ±40° y se queda el que menos tapa."""
    xy = np.c_[x - x.mean(), y - y.mean()]
    _, _, vt = np.linalg.svd(xy, full_matrices=False)
    eje = vt[0]
    base = np.arctan2(eje[0], -eje[1])            # mirando perpendicular al eje principal
    mejor = None
    for signo in (0, np.pi):
        for giro in np.radians(np.arange(-40, 41, 10)):
            ang = base + signo + giro
            der, prof = _vista(x, y, ang)
            if der[-1] - der[0] <= 0:              # la subida debe ir de izquierda a derecha
                continue
            ancho = der.max() - der.min()
            exag = exageracion(ancho, z)
            vis = _visible(der, prof, z, exag)
            puntos = vis - abs(abs(giro) - np.radians(20)) * 0.15   # a igualdad, algo oblicua (se aprecia el volumen)
            if mejor is None or puntos > mejor[0]:
                mejor = (puntos, ang, exag, vis)
    if mejor is None:
        ang = base
        der, _ = _vista(x, y, ang)
        return ang, exageracion(der.max() - der.min(), z), 1.0
    return mejor[1], mejor[2], mejor[3]


def exageracion(ancho_m, z):
    """Que el desnivel ocupe en pantalla alrededor del 40 % del ancho: entre ×1 y ×10, redondeada a 0,5."""
    rango = max(float(np.ptp(z)), 30.0)
    e = 0.40 * max(ancho_m, 200.0) / (rango * np.cos(ELEVACION))
    return float(np.clip(round(e * 2) / 2, 1.0, 10.0))


def _desde(angulo):
    """De dónde se mira, en palabras: la cámara mira hacia `angulo`; se está en el lado contrario."""
    rumbo = (90 - np.degrees(angulo + np.pi)) % 360        # rumbo geográfico (0 = norte) de la posición de la cámara
    nombres = ["el norte", "el nordeste", "el este", "el sudeste", "el sur", "el suroeste", "el oeste", "el noroeste"]
    return nombres[int((rumbo + 22.5) // 45) % 8]


def _color(pend):
    if pend < 0:
        return GRIS_BAJADA
    return E.color_pendiente_puerto(pend)


def _oscurecer(c, t):
    r, g, b = to_rgb(c)
    return (r * (1 - t), g * (1 - t), b * (1 - t))


def dibujar(ax, sub, puertos_pts, F=1.0):
    """Cortina 3D en `ax`. sub: {'lat', 'lon', 'ele', 'km'} desde el pie. Devuelve (exageración, desde dónde, visible)."""
    km = np.asarray(sub["km"], float)
    largo = float(km[-1])
    n = max(2, int(largo * 1000 / 20) + 1)                     # un punto cada ~20 m
    kk = np.linspace(0, largo, n)
    lat, lon, ele = (np.interp(kk, km, np.asarray(sub[c], float)) for c in ("lat", "lon", "ele"))
    x, y = _metros(lat, lon)
    base_e = float(ele.min()) - max(float(np.ptp(ele)), 40.0) * 0.08
    z = ele - base_e
    ang, exag, vis = elegir_vista(x, y, z, kk)
    der, prof = _vista(x, y, ang)
    # suelo: cuadrícula bajo el track (cada 250 m, 500 m o 1 km según el tamaño)
    ancho = der.max() - der.min()
    paso = 250 if ancho < 2500 else 500 if ancho < 6000 else 1000
    m = ancho * 0.08 + paso / 2
    r0, r1 = (np.floor((der.min() - m) / paso) * paso, np.ceil((der.max() + m) / paso) * paso)
    p0, p1 = (np.floor((prof.min() - m) / paso) * paso, np.ceil((prof.max() + m) / paso) * paso)
    for r in np.arange(r0, r1 + 1, paso):
        sx, sy = _proyectar(np.array([r, r]), np.array([p0, p1]), np.zeros(2), exag)
        ax.plot(sx, sy, color="#000000", alpha=0.10, lw=0.8 * F, zorder=0)
    for p in np.arange(p0, p1 + 1, paso):
        sx, sy = _proyectar(np.array([r0, r1]), np.array([p, p]), np.zeros(2), exag)
        ax.plot(sx, sy, color="#000000", alpha=0.10, lw=0.8 * F, zorder=0)
    suelo = np.array([_proyectar(np.array([a]), np.array([b]), np.zeros(1), exag) for a, b in
                      ((r0, p0), (r1, p0), (r1, p1), (r0, p1))])[:, :, 0]
    ax.add_patch(Polygon(suelo, closed=True, fc="#f3f1ea", ec="none", zorder=-1))
    # sombra del track en el suelo
    sx, sy = _proyectar(der, prof, np.zeros_like(z), exag)
    ax.plot(sx, sy, color="#000000", alpha=0.28, lw=5 * F, zorder=0.5, solid_capstyle="round")
    # tramos de ~100 m: cada uno, una cara de la cortina; de lejos a cerca (lo cercano tapa lo lejano)
    cortes = np.unique(np.r_[np.arange(0, largo, PASO_M / 1000), largo])
    caras = []
    for a, b in zip(cortes[:-1], cortes[1:]):
        sel = (kk >= a - 1e-9) & (kk <= b + 1e-9)
        if sel.sum() < 2:
            continue
        i = np.where(sel)[0]
        pend = (ele[i[-1]] - ele[i[0]]) / max((b - a) * 1000, 1) * 100
        caras.append((float(prof[i].mean()), i, pend))
    caras.sort(key=lambda c: -c[0])
    for _, i, pend in caras:
        tx, ty = _proyectar(der[i], prof[i], z[i], exag)
        bx, by = _proyectar(der[i], prof[i], np.zeros(len(i)), exag)
        reves = tx[-1] < tx[0]                                   # se ve la cara de atrás: más oscura
        col = _color(pend)
        col = _oscurecer(col, 0.28) if reves else col
        ax.add_patch(Polygon(np.r_[np.c_[tx, ty], np.c_[bx, by][::-1]], closed=True, fc=col, ec=col,
                             lw=1.6 * F, zorder=1, joinstyle="round"))
        ax.plot(tx, ty, color=TINTA, lw=2.0 * F, zorder=1, solid_capstyle="round")
    # km desde el pie, sobre la cresta
    for k in range(1, int(largo) + 1):
        if largo - k < 0.3:
            continue
        j = int(np.argmin(np.abs(kk - k)))
        tx, ty = _proyectar(der[j:j + 1], prof[j:j + 1], z[j:j + 1], exag)
        ax.plot(tx, ty, "o", ms=5 * F, mfc="white", mec=TINTA, mew=1.2 * F, zorder=3)
        ax.annotate(f"km {k}", (tx[0], ty[0]), xytext=(0, 8 * F), textcoords="offset points", ha="center", va="bottom",
                    fontsize=10 * F, family=E.SANS, color=SUAVE, zorder=3)
    # pie, cima y puntos con su icono
    rot = [(0.0, "Pie", None), (largo, "Cima", None)] + [(float(p["km"]), p["nombre"], p.get("tipo")) for p in puertos_pts]
    vistos = []
    for kp, nombre, tipo in sorted(rot, key=lambda r: r[0]):
        if any(abs(kp - v) < largo * 0.06 for v in vistos) and nombre not in ("Pie", "Cima"):
            continue
        j = int(np.argmin(np.abs(kk - kp)))
        tx, ty = _proyectar(der[j:j + 1], prof[j:j + 1], z[j:j + 1], exag)
        icono = E.ICONOS.get(tipo or ("salida" if nombre == "Pie" else "puerto" if nombre == "Cima" else ""), "")
        texto = f"{nombre}\n{num(ele[j])} m"
        ax.annotate(texto, (tx[0], ty[0]), xytext=(0, 26 * F), textcoords="offset points", ha="center", va="bottom",
                    fontsize=12 * F, family=E.SANS, weight="bold", color=TINTA, zorder=5,
                    arrowprops=dict(arrowstyle="-", color=TINTA, lw=1.0 * F, shrinkA=0, shrinkB=3))
        if icono:
            ax.annotate(icono, (tx[0], ty[0]), xytext=(0, 12 * F), textcoords="offset points", ha="center", va="center",
                        fontproperties=E.EMOJI, fontsize=13 * F, zorder=6)
        vistos.append(kp)
    ax.set_aspect("equal")
    ax.autoscale_view()
    ax.margins(0.03, 0.12)
    ax.axis("off")
    return exag, _desde(ang), vis


def generar(puerto, sub, puntos, nombre, subtitulo, ruta_base, marca=None):
    """Perfil 3D en PNG y PDF (16:9). Devuelve las rutas."""
    W, H, F = 2400, 1350, 1.5
    fig = plt.figure(figsize=(W / 100, H / 100), dpi=100)
    fig.patch.set_facecolor("white")
    _cabecera(fig, puerto, nombre, subtitulo, F, 0.985, 0.20)
    ax = fig.add_axes([0.03, 0.11, 0.94, 0.66])
    exag, desde, _ = dibujar(ax, sub, puntos, F)
    leyenda_pendientes(fig, 0.04, 0.062, F * 0.9, ancho_caja=0.055)
    fig.text(0.96, 0.098, f"Bajadas en gris · visto desde {desde} · altura exagerada ×{num(exag, 1) if exag % 1 else num(exag)} · "
             "perfil 3D experimental", fontsize=11 * F * 0.9, family=E.SANS, color=SUAVE, ha="right", va="center")
    _pie(fig, F * 0.95, 0.008, marca_texto=(marca or {}).get("texto_pie", ""))
    rutas = [f"{ruta_base}.png", f"{ruta_base}.pdf"]
    fig.savefig(rutas[0], dpi=100, facecolor="white")
    fig.savefig(rutas[1], facecolor="white")
    plt.close(fig)
    return rutas
