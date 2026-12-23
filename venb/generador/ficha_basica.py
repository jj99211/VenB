"""Ficha básica: hoja A4 sencilla de una ruta, junto a la ficha «versión club». Logotipo del club, nombre, fecha y
lugar de salida; el mapa con el track en un trazo rojo; distancia, desnivel y pendiente máxima; y el perfil, en otro
trazo rojo. La salida, los controles y el final llevan su nombre en el mapa y en el perfil.

Usa la misma sección [ficha_club] de la configuración (club con `logo`, el logotipo en color; color; mapa).
VenB © José A. Jiménez (https://www.vivirenbici.es). Licencia CC BY-NC-SA 4.0.
"""
import os
import re
import sys

import matplotlib
import numpy as np

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.colors import to_rgb  # noqa: E402
from matplotlib.patches import Circle, Polygon, Rectangle  # noqa: E402
from PIL import Image  # noqa: E402

from .ficha_club import _ancho, _cabe, _mezcla, _texto  # noqa: E402
from .proyecto import con_salida  # noqa: E402
from .teselas import ESTILOS, a_mercator, cubre, mapa_base, zoom_para  # noqa: E402

W, H = 1620, 2291                     # A4 vertical
M = 40
ROJO, BORDE = "#f5333f", "#8e0b14"    # track: trazo rojo con borde oscuro
NEGRO, GRIS = "#222222", "#555555"
PX_PERFIL = 30                        # letra de los nombres del perfil
ESCALA = 1.4                          # ampliación de las teselas: rótulos más grandes
SIN_LUGAR = {"salida", "inicio", "start", "control 1", "c1"}      # nombres de la salida que no dicen dónde es


def _luminancia(c):
    return float(np.dot(np.asarray(c, float)[..., :3], [0.299, 0.587, 0.114]))


def _legible(color):
    """El color del club, oscurecido lo necesario para leerse sobre blanco."""
    c = to_rgb(color)
    while _luminancia(c) > 0.55:
        c = _mezcla(c, "#000000", 0.15)
    return c


def _logo(ax, ruta, x, y, ancho, alto, color):
    """Logotipo en color, centrado en su hueco; si es casi todo blanco, sobre un recuadro del color del club.
    Devuelve el ancho que ocupa."""
    im = Image.open(ruta).convert("RGBA")
    f = min(ancho / im.width, alto / im.height)
    w, h = im.width * f, im.height * f
    y0 = y + (alto - h) / 2
    a = np.asarray(im)
    visible = a[a[..., 3] > 127]
    if len(visible) and np.mean(visible[:, :3].min(axis=1) > 225) > 0.9:
        ax.add_patch(Rectangle((x, y0), w, h, fc=color, ec="none", zorder=3))
    im = im.resize((max(1, round(w)), max(1, round(h))), Image.LANCZOS)
    ax.imshow(np.asarray(im), extent=(x, x + w, y0 + h, y0), zorder=4, interpolation="lanczos")
    return w


def _controles(plan):
    """Controles intermedios (la salida y el final ya llevan su marca)."""
    return [p for p in plan.puntos[1:-1] if p.es_control]


def _lugar(nombre):
    """Nombre de un punto sin «Salida - » delante («Salida - Kiosco» → «Kiosco»); vacío si no dice dónde es."""
    n = re.sub(r"^(salida|final|llegada|meta)\s*[-–:·]\s*", "", nombre.strip(), flags=re.I)
    return "" if n.lower() in SIN_LUGAR else n


def _circular(plan):
    """¿Acaba donde empieza (a menos de 1 km)?"""
    X, Y = a_mercator(np.array([plan.puntos[0].lon, plan.puntos[-1].lon]), np.array([plan.puntos[0].lat, plan.puntos[-1].lat]))
    return float(np.hypot(X[1] - X[0], Y[1] - Y[0])) * np.cos(np.radians(plan.puntos[0].lat)) < 1000


def _rotulados(plan):
    """Puntos con nombre, por km: la salida, los controles, los puntos de paso y, si no es una ruta circular, el final."""
    medios = sorted(_controles(plan) + _de_paso(plan), key=lambda p: p.km)
    return [plan.puntos[0], *medios] + ([] if _circular(plan) else [plan.puntos[-1]])


def _disco(ax, x, y, r=12, principal=True):
    r, lw = (r, 4) if principal else (r * 0.65, 2.5)
    ax.add_patch(Circle((x, y), r, fc="white", ec=BORDE, lw=lw, zorder=8 if principal else 7.9))


def _sentido(ax, TX, TY, marcas, cada=230, r=17):
    """Puntas de flecha blancas sobre el track, según el sentido de la marcha: una cada `cada` píxeles de dibujo, corrida
    lo necesario para no caer encima de un punto ni de otra flecha (ida y vuelta por el mismo sitio)."""
    d = np.append(0, np.cumsum(np.hypot(np.diff(TX), np.diff(TY))))
    if d[-1] < 120:
        return
    en = lambda s: np.array([np.interp(s, d, TX), np.interp(s, d, TY)])
    puestas = []
    for c in np.arange(cada / 2, d[-1], cada):
        for desvio in sorted(range(-90, 91, 15), key=abs):
            s = c + desvio
            if not 25 < s < d[-1] - 25:
                continue
            x, y = en(s)
            if any(np.hypot(x - a, y - b) < 42 for a, b in marcas) or any(np.hypot(x - a, y - b) < 60 for a, b in puestas):
                continue
            v = en(s + 14) - en(s - 14)
            n = float(np.hypot(*v))
            if n < 20:                                      # curva cerrada: ahí la dirección no se entendería
                continue
            ux, uy = v / n
            pts = [(x + ux * r, y + uy * r), (x - ux * r * 0.8 - uy * r * 0.8, y - uy * r * 0.8 + ux * r * 0.8),
                   (x - ux * r * 0.35, y - uy * r * 0.35), (x - ux * r * 0.8 + uy * r * 0.8, y - uy * r * 0.8 - ux * r * 0.8)]
            ax.add_patch(Polygon(pts, fc="white", ec=NEGRO, lw=1.8, joinstyle="round", zorder=6))
            puestas.append((x, y))
            break


def _rotulos_mapa(ax, puntos, TX, TY, x0, y0, x1, y1):
    """El nombre junto a cada punto [(x, y, nombre, principal)], en el sitio de alrededor que menos tapa el track, los otros puntos
    y los rótulos ya puestos."""
    # el track, con puntos cada pocos píxeles, para que ningún tramo recto cruce un rótulo sin contarse
    d = np.append(0, np.cumsum(np.hypot(np.diff(TX), np.diff(TY))))
    t = np.arange(0, d[-1], 6)
    tx, ty = np.interp(t, d, TX), np.interp(t, d, TY)
    cajas, lineas, vistos = [], [], []
    for x, y, nombre, principal in sorted(puntos, key=lambda q: not q[3]):       # los controles eligen sitio primero
        px, peso = (36, "black") if principal else (27, "medium")
        if any(nombre == n and np.hypot(x - a, y - b) < 60 for a, b, n in vistos):
            continue                                        # el mismo sitio, a la ida y a la vuelta: un solo rótulo
        vistos.append((x, y, nombre))
        w, h = _ancho(ax, nombre, px, peso=peso)[0] + (20 if principal else 12), px * 1.25
        mejor = None
        for sep in (24, 50, 85, 125):
            for ux, uy in ((1, 0), (-1, 0), (0, -1), (0, 1), (1, -1), (-1, -1), (1, 1), (-1, 1)):
                cx, cy = x + ux * (sep + w / 2), y + uy * (sep + h / 2)
                a0, b0, a1, b1 = cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2
                if a0 < x0 + 6 or a1 > x1 - 6 or b0 < y0 + 6 or b1 > y1 - 40:
                    continue
                coste = sep * 0.15 + 5 * np.count_nonzero((tx > a0 - 8) & (tx < a1 + 8) & (ty > b0 - 8) & (ty < b1 + 8))
                coste += sum(200 for c in cajas if a0 < c[2] + 6 and a1 > c[0] - 6 and b0 < c[3] + 6 and b1 > c[1] - 6)
                coste += sum(60 for q in puntos if a0 - 16 < q[0] < a1 + 16 and b0 - 16 < q[1] < b1 + 16)
                # la línea hasta el punto tampoco debe cruzar otro rótulo, ni un rótulo la línea de otro
                lx = np.linspace(x, min(max(x, a0), a1), 20)
                ly = np.linspace(y, min(max(y, b0), b1), 20)
                coste += sum(150 for c in cajas if np.any((lx > c[0]) & (lx < c[2]) & (ly > c[1]) & (ly < c[3])))
                coste += sum(150 for l in lineas if np.any((l[0] > a0) & (l[0] < a1) & (l[1] > b0) & (l[1] < b1)))
                if mejor is None or coste < mejor[0]:
                    mejor = (coste, a0, b0, a1, b1, sep, (lx, ly))
        if mejor is None:
            continue
        _, a0, b0, a1, b1, sep, linea = mejor
        cajas.append((a0, b0, a1, b1))
        lineas.append(linea)
        if sep > 24:                                        # algo lejos: una línea lo une a su punto
            ax.plot([x, min(max(x, a0), a1)], [y, min(max(y, b0), b1)], color=BORDE, lw=2.5, zorder=7)
        ax.add_patch(Rectangle((a0, b0), w, h, fc=(1, 1, 1, 0.92 if principal else 0.8), ec=BORDE if principal else "none", lw=2, zorder=7.5))
        _texto(ax, (a0 + a1) / 2, (b0 + b1) / 2 + 1, nombre, px, color=NEGRO, ha="center", peso=peso, z=7.6)


def _de_paso(plan):
    """Puntos de paso con la casilla «Mapa» marcada en el plan, sin amontonarse: a 5 km o más (en rutas de más de
    125 km, 1/25 de la ruta) de la salida, de los controles, del final y de los demás. En el mapa, a algo más de la
    mitad de esa distancia en línea recta, salvo que sea el mismo sitio a la ida y a la vuelta."""
    minimo = max(5.0, plan.total_km / 25)

    def recta(a, b):
        dy = (a.lat - b.lat) * 111.2
        return float(np.hypot(dy, (a.lon - b.lon) * 111.2 * np.cos(np.radians(a.lat))))
    puestos, salen = [plan.puntos[0], *_controles(plan), plan.puntos[-1]], []
    for p in plan.puntos[1:-1]:
        if p.es_control or p.extra.get("mostrar") is not True:
            continue
        if all(abs(p.km - q.km) >= minimo and (p.nombre == q.nombre or recta(p, q) >= minimo * 0.6) for q in puestos):
            puestos.append(p)
            salen.append(p)
    return salen


def _principal(plan, p):
    """Salida, control o final: en negrita y más grande que los puntos de paso."""
    return p.es_control or p is plan.puntos[0] or p is plan.puntos[-1]


def _marca(ax, x, y, final=False, r=19):
    """Salida (verde, triángulo) o final (rojo, cuadrado)."""
    ax.add_patch(Rectangle((x - r, y - r), 2 * r, 2 * r, fc=ROJO if final else "#0a9d58", ec="white", lw=2.5, zorder=9))
    if final:
        ax.add_patch(Rectangle((x - r * 0.4, y - r * 0.4), r * 0.8, r * 0.8, fc="white", ec="none", zorder=9.1))
    else:
        ax.fill([x - r * 0.4, x + r * 0.6, x - r * 0.4], [y - r * 0.55, y, y + r * 0.55], color="white", lw=0, zorder=9.1)


def _mapa(ax, plan, estilo, x0, y0, x1, y1, rotulos=True):
    from .ilustrado import _encuadre_fijo
    Wm, Hm = int(x1 - x0), int(y1 - y0)
    tr = plan.track
    X, Y = a_mercator(tr.lon, tr.lat)
    _, _, xmin, ymin, xmax, ymax = _encuadre_fijo(tr, Wm, Hm, 0.1)
    if estilo not in ESTILOS:                       # los ilustrados ya van en la otra ficha: aquí, un mapa corriente
        estilo = "ign_base"                         # rotula los pueblos mejor que OSM a esta escala; fuera de España, OSM
    zoom = lambda e: zoom_para(xmin, xmax, Wm / ESCALA, e)
    if estilo.startswith("ign_") and not cubre(estilo, zoom(estilo), X, Y):
        estilo = "osm"
    px = lambda xx, yy: (x0 + (xx - xmin) / (xmax - xmin) * Wm, y0 + (ymax - yy) / (ymax - ymin) * Hm)
    recorte = Rectangle((x0, y0), Wm, Hm, transform=ax.transData)
    atrib = ""
    try:
        img = mapa_base(xmin, ymin, xmax, ymax, zoom(estilo), estilo).resize((Wm, Hm), Image.LANCZOS)
        ax.imshow(np.asarray(img), extent=(x0, x1, y1, y0), zorder=2, interpolation="lanczos")
        atrib = ESTILOS[estilo][3]
    except Exception as ex:                         # sin conexión: el track, sobre un fondo liso
        print(f"  aviso: ficha básica sin mapa de fondo ({ex})", file=sys.stderr)
        ax.add_patch(Rectangle((x0, y0), Wm, Hm, fc="#eeece6", ec="none", zorder=2))
    TX, TY = px(X, Y)
    estilo_linea = dict(solid_capstyle="round", solid_joinstyle="round", clip_path=recorte)
    ax.plot(TX, TY, color=BORDE, lw=11, zorder=5, **estilo_linea)
    ax.plot(TX, TY, color=ROJO, lw=6.5, zorder=5.1, **estilo_linea)

    def punto(p):
        x, y = px(*a_mercator(np.array([p.lon]), np.array([p.lat])))
        return float(x[0]), float(y[0])
    for p in (_controles(plan) + _de_paso(plan) if rotulos else []):
        _disco(ax, *punto(p), principal=p.es_control)
    xs, ys = punto(plan.puntos[0])
    xf, yf = punto(plan.puntos[-1])
    if np.hypot(xf - xs, yf - ys) > 30:             # en una ruta circular, solo la salida
        _marca(ax, xf, yf, final=True)
    _marca(ax, xs, ys)
    if rotulos:
        _sentido(ax, TX, TY, [punto(p) for p in _rotulados(plan)])
        _rotulos_mapa(ax, [(*punto(p), _lugar(p.nombre), _principal(plan, p)) for p in _rotulados(plan) if _lugar(p.nombre)], TX, TY, x0, y0, x1, y1)
    if atrib:
        w = _ancho(ax, atrib, 20, peso="medium")[0] + 16
        ax.add_patch(Rectangle((x1 - w, y1 - 30), w, 30, fc=(1, 1, 1, 0.85), ec="none", zorder=10))
        _texto(ax, x1 - 8, y1 - 14, atrib, 20, color=NEGRO, ha="right", peso="medium", z=10.1)


def _filas_perfil(ax, plan, x0, x1):
    """Sitio de los rótulos del perfil: ([(punto, x, centro, fila)], filas, girado). En horizontal, en hasta tres filas
    sin que se toquen ni los cruce la línea de otro; si no caben (muchos controles), girados y repartidos a lo ancho."""
    total = float(plan.track.km[-1])
    pts = [(p, x0 + p.km / total * (x1 - x0)) for p in _rotulados(plan) if _lugar(p.nombre)]
    puestos = []
    for p, x in pts:
        w = max(_ancho(ax, t, PX_PERFIL, peso="black")[0] for t in (_lugar(p.nombre), f"km {p.km:.0f}")) + 24
        c = min(max(x, x0 + w / 2 - 20), x1 - w / 2 + 20)
        def libre(f):
            for _, ox, oc, of, ow in puestos:
                if of == f and abs(c - oc) < (w + ow) / 2:
                    return False
                if (of < f and abs(x - oc) < ow / 2) or (of > f and abs(ox - c) < w / 2):
                    return False                            # la línea de uno cruzaría el rótulo del otro
            return True
        fila = next((f for f in range(3) if libre(f)), None)
        if fila is None:
            break
        puestos.append((p, x, c, fila, w))
    else:
        return [q[:4] for q in puestos], max((q[3] for q in puestos), default=-1) + 1, False
    paso = min(40, (x1 - x0) / max(len(pts) - 1, 1))
    c = [x for _, x in pts]
    for i in range(1, len(c)):
        c[i] = max(c[i], c[i - 1] + paso)
    c[-1] = min(c[-1], x1)
    for i in range(len(c) - 2, -1, -1):
        c[i] = min(c[i], c[i + 1] - paso)
    return [(p, x, ci, 0) for (p, x), ci in zip(pts, c)], 1, True


def _perfil(ax, plan, x0, y0, x1, y1, puestos, girado, alto_fila, altitudes=True):
    """El perfil en un solo trazo, suavizado solo para el dibujo, con el nombre y el km de los controles encima."""
    from .datos import _suavizar
    km, ele = np.asarray(plan.track.km, float), np.asarray(plan.track.ele, float)
    ele = _suavizar(ele, max(300.0, km[-1] * 1000 / 200), float(np.median(np.diff(km))) * 1000)
    emin = float(ele.min())
    rango = max(float(ele.max()) - emin, 100.0)     # una ruta llana no debe parecer de montaña
    fx = lambda k: x0 + k / km[-1] * (x1 - x0)
    fy = lambda e: y1 - (e - emin) / rango * (y1 - y0)
    ax.plot(fx(km), fy(ele), color=ROJO, lw=5, zorder=5, solid_capstyle="round", solid_joinstyle="round")
    rotulo = lambda p: f"{_lugar(p.nombre)} · km {p.km:.0f}"
    if girado:                                              # el mismo tamaño para todos los de cada clase
        tams = {v: min([_cabe(ax, rotulo(q[0]), t, alto_fila - 10, peso=w) for q in puestos if _principal(plan, q[0]) == v],
                       default=t) for v, t, w in ((True, PX_PERFIL, "black"), (False, PX_PERFIL * 0.87, "medium"))}
    for p, x, c, fila in puestos:
        y = float(fy(np.interp(p.km, km, ele)))
        principal = _principal(plan, p)
        tam, peso = (PX_PERFIL, "black") if principal else (PX_PERFIL * 0.87, "medium")
        base = y0 - 22 - fila * alto_fila                   # borde inferior del rótulo
        if girado:
            ax.plot([x, x, c], [y, y0 - 4, base], color="#999999", lw=1.5, zorder=4)
            ax.text(c, base - 4, rotulo(p), fontsize=tams[principal] * 0.72, color=NEGRO, rotation=90, ha="center",
                    va="bottom", family="Barlow Condensed", weight=peso, zorder=6)
        else:
            ax.plot([x, x], [y, base + 4], color="#999999", lw=1.5, zorder=4)
            _texto(ax, c, base - PX_PERFIL * 1.55, _lugar(p.nombre), tam, color=NEGRO, ha="center", peso=peso, z=6)
            _texto(ax, c, base - PX_PERFIL * 0.5, f"km {p.km:.0f}", PX_PERFIL * 0.85, color=GRIS, ha="center", peso="medium", z=6)
        _disco(ax, x, y, 10, principal)
    if altitudes:
        _altitudes(ax, plan, km, ele, fx, fy, x0, x1, y0, y1)


def _altitudes(ax, plan, km, ele, fx, fy, x0, x1, y0, y1):
    """La altitud, en horizontal, junto a la salida, el final, el punto más alto y el más bajo (siempre, en negrita) y
    junto a los demás puntos con nombre donde quepa sin tapar el perfil ni otra altitud."""
    tr = plan.track
    crudo = np.asarray(tr.ele, float)
    alto, bajo = int(np.argmax(crudo)), int(np.argmin(crudo))
    datos = [(float(tr.km[alto]), crudo[alto], True), (float(tr.km[bajo]), crudo[bajo], True),
             (0.0, crudo[0], True), (float(tr.km[-1]), crudo[-1], True)]
    datos += [(p.km, float(np.interp(p.km, tr.km, crudo)), False)
              for p in sorted(_rotulados(plan)[1:], key=lambda p: not _principal(plan, p))]
    xs = np.linspace(x0, x1, 800)
    ys = fy(np.interp((xs - x0) / (x1 - x0) * km[-1], km, ele))
    # las líneas que suben a los nombres: (x, y del punto)
    lineas = [(fx(p.km), fy(np.interp(p.km, km, ele))) for p in _rotulados(plan) if _lugar(p.nombre)]
    cajas, vistos = [], []
    for k, alt, fijo in datos:
        x, y = float(fx(k)), float(fy(np.interp(k, km, ele)))
        if any(abs(x - a) < 45 and abs(alt - b) < 15 for a, b in vistos):
            continue                                        # el mismo punto (la salida es también el más bajo…)
        t, tam, peso = f"{alt:,.0f} m".replace(",", "."), 28 if fijo else 25, "black" if fijo else "medium"
        w, h = _ancho(ax, t, tam, peso=peso)[0] + 8, tam * 1.05
        mejor = None
        for dy in (16, 30, 46, 64, 84):
            for uy in (1, -1):
                for dx in (0, w / 2 + 6, -w / 2 - 6):
                    cx, cy = min(max(x + dx, x0 + w / 2 - 20), x1 - w / 2 + 20), y + uy * (dy + h / 2)
                    a0, b0, a1, b1 = cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2
                    coste = 100 * np.any((xs > a0) & (xs < a1) & (ys > b0 - 5) & (ys < b1 + 5))
                    coste += 200 * sum(a0 < c[2] and a1 > c[0] and b0 < c[3] and b1 > c[1] for c in cajas)
                    coste += 100 * sum(a0 - 3 < lx < a1 + 3 and b0 < ly + 12 for lx, ly in lineas)
                    coste += 100 * (b1 > y1 + 50 or b0 < y0 - 16) + dy * 0.3 + abs(dx) * 0.05
                    if mejor is None or coste < mejor[0]:
                        mejor = (coste, a0, b0, a1, b1)
        if not fijo and mejor[0] >= 100:
            continue
        cajas.append(mejor[1:])
        vistos.append((x, alt))
        _texto(ax, (mejor[1] + mejor[3]) / 2, (mejor[2] + mejor[4]) / 2, t, tam, color=BORDE if fijo else GRIS,
               ha="center", peso=peso, z=6)
        if fijo:
            _disco(ax, x, y, 10, principal=False)


def generar(proyecto, plan):
    from .puertos import pendiente_maxima
    cfg = proyecto.seccion("ficha_club")
    club = cfg.get("club") or {}
    color = _legible(cfg.get("color") or club.get("color") or "#c0392b")
    fig = plt.figure(figsize=(W / 100, H / 100), dpi=100)
    ax = fig.add_axes([0, 0, 1, 1])
    ax.set_xlim(0, W)
    ax.set_ylim(H, 0)
    ax.axis("off")
    ax.add_patch(Rectangle((0, 0), W, H, fc="white", ec="none", zorder=0))

    # ---- cabecera: logotipo, nombre, y fecha, hora y lugar de salida
    alto_cab = 360
    x = M
    logo = club.get("logo")
    if logo and os.path.exists(logo):
        try:
            x += _logo(ax, logo, M, 30, 560, alto_cab, color) + 45
            if club.get("web"):
                ax.images[-1].set_url(club["web"])
        except Exception as ex:
            print(f"  aviso: ficha básica sin logotipo ({ex})", file=sys.stderr)
    p0 = plan.puntos[0]
    lugar = _lugar(p0.nombre)
    fecha = [f"{plan.salida:%d/%m/%Y}", f"{plan.salida:%H:%M}"] if con_salida(plan) else []
    etapa = str(cfg.get("etapa") or "").strip()
    palabra = str(cfg.get("palabra_etapa") or "ETAPA").strip().upper() or "ETAPA"
    sub = (proyecto.cfg.get("subtitulo") or "").strip()
    filas = [(f"{palabra} {etapa}", 70, "black")] if etapa else []
    filas += [(proyecto.nombre.upper(), 100, "black")]
    filas += [(t, 50, "bold") for t in (sub, "  ·  ".join(fecha + [lugar] if lugar else fecha)) if t]
    filas = [(t, _cabe(ax, t, tam, W - M - x, peso=peso), peso) for t, tam, peso in filas]
    y = 30 + (alto_cab - sum(t[1] * 1.25 for t in filas)) / 2
    for t, tam, peso in filas:
        _texto(ax, x, y + tam * 0.62, t, tam, color=color, peso=peso)
        y += tam * 1.25

    # ---- de abajo arriba: crédito, perfil con sus rótulos y cifras; el mapa ocupa el resto
    _texto(ax, W - M, H - 24, "VenB · vivirenbici.es", 20, color=GRIS, ha="right", peso="medium")
    y_perfil = H - 105
    # «desnuda»: solo los trazos, la salida y el final, sin nombres ni altitudes
    rotulos = "rotulos_basica" not in (cfg.get("ocultar") or [])
    puestos, filas_p, girado = _filas_perfil(ax, plan, M + 20, W - M - 20) if rotulos else ([], 0, False)
    alto_fila = 270 if girado else PX_PERFIL * 2.3
    y_alto = y_perfil - 190                                 # cima del perfil; encima, los rótulos
    _perfil(ax, plan, M + 20, y_alto, W - M - 20, y_perfil, puestos, girado, alto_fila, rotulos)
    y_cifras = y_alto - (22 + filas_p * alto_fila if filas_p else 0) - 30 - 150
    km, ele = np.asarray(plan.track.km, float), np.asarray(plan.track.ele, float)
    maxima = pendiente_maxima(km, ele, 0, km[-1], 0.1)
    cifras = [(f"{plan.total_km:.0f}", "km", "DISTANCIA"),
              (f"{plan.total_asc:,.0f}".replace(",", "."), "m", "DESNIVEL POSITIVO"),
              (f"{maxima:.1f}".replace(".", ","), "%", "PENDIENTE MÁXIMA (100 M)")]
    for i, (valor, unidad, etiqueta) in enumerate(cifras):
        xc = M + 10 + i * (W - 2 * M) / 3
        _texto(ax, xc, y_cifras + 55, valor, 120, color=NEGRO, peso="bold")
        _texto(ax, xc + _ancho(ax, valor, 120)[0] + 12, y_cifras + 76, unidad, 50, color=NEGRO, peso="medium")
        _texto(ax, xc, y_cifras + 132, etiqueta, 38, color=NEGRO, peso="medium")
    _mapa(ax, plan, cfg.get("mapa"), M, 30 + alto_cab + 30, W - M, int(y_cifras - 25), rotulos)

    nombre = proyecto.salida_dir / "ficha_basica"
    from .creditos import enlazar
    enlazar(fig, proyecto.seccion("marca"))
    fig.savefig(f"{nombre}.png", dpi=100)
    fig.savefig(f"{nombre}.pdf", dpi=100)
    plt.close(fig)
    return [f"{nombre}.png", f"{nombre}.pdf"]
