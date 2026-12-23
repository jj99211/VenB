"""Ficha «versión club»: cartel A4 de una ruta para un club (etapa, fecha y hora, datos en barras, QR del track,
perfil con los puntos, texto, mapa con leyenda y, al pie, bandera y un texto grande).

Colores y logotipo blanco del perfil del club; el mapa, de los estilos ya existentes (ilustrados o IGN/OSM).
Sección [ficha_club] de la configuración:
    club: {nombre, web, color, acento, logo_blanco, puntos {E,1,2,3}} (o colores por defecto y el logo de la marca)
    etapa, tipo_ruta, texto, mapa, bandera (ruta de un PNG o ""), pie, ibp, dificultad, puntuacion, url_track,
    palabra_etapa («ETAPA»), texto_qr («Descarga tu track»), ocultar (tiempo, velocidad, puertos), color y acento propios
VenB © José A. Jiménez (https://www.vivirenbici.es). Licencia CC BY-NC-SA 4.0.
"""
import os
import sys
import textwrap
from datetime import timedelta

import matplotlib
import numpy as np

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib import patheffects as pe  # noqa: E402
from matplotlib.colors import to_rgb  # noqa: E402
from matplotlib.patches import Circle, FancyBboxPatch, Polygon, Rectangle  # noqa: E402
from PIL import Image  # noqa: E402

from . import contraste as K  # noqa: E402
from . import creditos  # noqa: E402
from . import estilo as E  # noqa: E402
from .ficha_opciones import BANDERAS, MAPAS, TIPOS_RUTA, banderas  # noqa: E402,F401
from .proyecto import con_salida, fmt_dur  # noqa: E402
from .teselas import ESTILOS, a_mercator, cubre, mapa_base, zoom_para  # noqa: E402

W, H = 2400, 3394                     # A4 vertical, como la infografía
PT = 0.72                             # puntos por píxel a 100 ppp
GRUESA = "Barlow Condensed"
CATEGORIAS = [("E", "ESP."), ("1", "1.ª"), ("2", "2.ª"), ("3", "3.ª")]
# dificultad a partir del coeficiente de toda la ruta (suma por km, como el de los puertos; el llano cuenta 1 por km)
NIVELES = [(100, "FÁCIL"), (200, "MEDIA"), (350, "DIFÍCIL"), (10 ** 9, "MUY DIFÍCIL")]


def _mezcla(c1, c2, t):
    a, b = np.array(to_rgb(c1)), np.array(to_rgb(c2))
    return tuple(a + (b - a) * t)


def _oscuro(c, t=0.35):
    return _mezcla(c, "#000000", t)


def _claro(c, t=0.6):
    return _mezcla(c, "#ffffff", t)


def _degradado(ax, x0, y0, x1, y1, c0, c1, clip=None, z=2, vertical=False):
    """Rectángulo con degradado de c0 a c1 (izquierda → derecha; o arriba → abajo), recortado a `clip` si se da."""
    n = 256
    t = np.linspace(0, 1, n)
    a, b = np.array(to_rgb(c0)), np.array(to_rgb(c1))
    fila = a[None, :] + (b - a)[None, :] * t[:, None]
    img = fila[:, None, :] if vertical else fila[None, :, :]
    im = ax.imshow(img, extent=(x0, x1, y1, y0), aspect="auto", zorder=z, interpolation="bilinear")
    if clip is not None:
        ax.add_patch(clip)
        clip.set_visible(False)
        im.set_clip_path(clip)
    return im


def _logo_cabecera(ruta, ruta_color, fondo):
    """Logotipo de la cabecera: el de `ruta` (blanco o, si en blanco se pierde el dibujo, en color); sobre un fondo claro,
    en color o, si tampoco así se distingue (un logotipo blanco), en oscuro."""
    im = Image.open(ruta).convert("RGBA")
    if not K.fondo_claro(fondo):
        return im
    en_color = Image.open(ruta_color).convert("RGBA") if ruta_color and os.path.exists(ruta_color) else im
    return en_color if K.modo_logo(en_color, fondo) == "color" else K.oscurecer(im)


def _texto(ax, x, y, s, px, color="black", ha="left", va="center", peso="bold", estilo="normal", z=5, borde=None, **kw):
    efectos = [pe.withStroke(linewidth=borde[0], foreground=borde[1])] if borde else None
    return ax.text(x, y, s, fontsize=px * PT, color=color, ha=ha, va=va, family=GRUESA, weight=peso, style=estilo,
                   zorder=z, path_effects=efectos, **kw)


def _ancho(ax, s, px, peso="bold", estilo="normal"):
    t = ax.text(0, 0, s, fontsize=px * PT, family=GRUESA, weight=peso, style=estilo)
    bb = t.get_window_extent(renderer=ax.figure.canvas.get_renderer())
    t.remove()
    return bb.width, bb.height


def _cabe(ax, s, px, ancho, minimo=0.4, **kw):
    """Tamaño (px) para que el texto quepa en `ancho`, sin bajar de minimo·px."""
    w, _ = _ancho(ax, s, px, **kw)
    return px if w <= ancho else max(px * minimo, px * ancho / w)


def _flecha(x0, y0, x1, y1, punta, izquierda_recta=True):
    """Polígono de una barra con punta de flecha a la derecha (y hacia abajo)."""
    ym = (y0 + y1) / 2
    return [(x0, y0), (x1 - punta, y0), (x1, ym), (x1 - punta, y1), (x0, y1)]


def _barra_dato(ax, x0, x1, y, alto, etiqueta, valor, color, acento, unidad="", ancho_etq=None):
    """Barra de dato: etiqueta en negro sobre un degradado claro con punta de flecha y valor sobre el acento."""
    y0, y1 = y, y + alto
    ancho_etq = ancho_etq or (x1 - x0) * 0.62
    punta = alto * 0.42
    # fondo del valor (acento → naranja)
    _degradado(ax, x0, y0, x1, y1, _claro(acento, 0.15), _mezcla(acento, "#ff7a00", 0.35),
               clip=Rectangle((x0, y0), x1 - x0, alto), z=2)
    # etiqueta: blanco rosado → color claro, con flecha
    _degradado(ax, x0, y0, x0 + ancho_etq, y1, "#ffffff", _claro(color, 0.45),
               clip=Polygon(_flecha(x0, y0, x0 + ancho_etq, y1, punta)), z=3)
    tam = _cabe(ax, etiqueta, alto * 0.78, ancho_etq - punta - alto * 0.3, peso="black")
    _texto(ax, x0 + alto * 0.22, y + alto * 0.52, etiqueta, tam, peso="black", z=5)
    ancho_val = x1 - (x0 + ancho_etq) - alto * 0.3
    if unidad:
        wu = _ancho(ax, unidad, alto * 0.42, peso="black")[0]
        _texto(ax, x1 - alto * 0.15, y + alto * 0.6, unidad, alto * 0.42, color="white", ha="right", peso="black", z=5)
        tam = _cabe(ax, valor, alto * 0.8, ancho_val - wu - alto * 0.25, peso="black")
        _texto(ax, x1 - alto * 0.25 - wu, y + alto * 0.52, valor, tam, color="white", ha="right", peso="black", z=5,
               borde=(4, _oscuro(acento, 0.25)))
    else:
        tam = _cabe(ax, valor, alto * 0.8, ancho_val, peso="black")
        _texto(ax, x1 - alto * 0.2, y + alto * 0.52, valor, tam, color="white", ha="right", peso="black", z=5,
               borde=(4, _oscuro(acento, 0.25)))


def _icono(ax, x, y, tipo, r, color, z=8):
    """Disco con el icono del tipo de punto (blanco sobre color, como en la infografía)."""
    ax.add_patch(Circle((x, y), r, fc=color, ec="white", lw=r * 0.12, zorder=z))
    ic = E.ICONOS.get(tipo, E.ICONOS["otra"])
    ax.text(x, y + r * 0.05, ic, fontproperties=E.EMOJI, fontsize=r * 1.15 * PT, color="white", ha="center", va="center",
            zorder=z + 0.1)


# color del disco de cada tipo de punto: el mismo en el perfil, el mapa y su leyenda
COLOR_TIPO = {"puerto": "#c62828", "agua": "#1565c0", "cafe": "#6d4c41", "desayuno": "#6d4c41", "comida": "#6d4c41",
              "cena": "#6d4c41", "salida": "#1565c0", "llegada": "#212121", "peligro": "#e65100"}


def _color_tipo(tipo):
    return COLOR_TIPO.get(tipo, "#2e7d32")


def _coef_ruta(track):
    from .puertos import coeficiente
    return float(coeficiente(np.asarray(track.km, float), np.asarray(track.ele, float), 0.0, float(track.km[-1])))


def _nivel(coef):
    return next(t for lim, t in NIVELES if coef < lim)


def _puertos(track, cats=("E", "1", "2", "3")):
    from .puertos import detectar
    try:
        return [p for p in detectar(track.km, track.ele) if p["cat"] in cats]
    except Exception as ex:
        print(f"  aviso: sin detección de puertos ({ex})", file=sys.stderr)
        return []


def _qr(url, lado):
    try:
        import segno
    except ImportError:
        return None
    import io
    buf = io.BytesIO()
    segno.make(url, error="m").save(buf, kind="png", scale=10, border=1, dark="#000000", light="#ffffff")
    buf.seek(0)
    return Image.open(buf).convert("RGB").resize((lado, lado), Image.NEAREST)


def _franjas(img):
    """Colores de una bandera de franjas sencillas (horizontales o verticales, sin contar el escudo), o None."""
    a = np.asarray(img.convert("RGB").resize((120, 80)), dtype=float)
    for eje, zona in ((0, a[:, -18:, :]), (1, a[-14:, :, :])):       # filas en el borde derecho; columnas abajo
        perfil = zona.mean(axis=1) if eje == 0 else zona.mean(axis=0)
        desv = zona.std(axis=1).mean() if eje == 0 else zona.std(axis=0).mean()
        if desv > 18:
            continue
        franjas, actual, n = [], perfil[0], 0
        for c in perfil:
            if np.linalg.norm(c - actual) > 60:
                franjas.append((tuple(actual / 255), n))
                actual, n = c, 0
            n += 1
        franjas.append((tuple(actual / 255), n))
        franjas = [f for f in franjas if f[1] >= 4]
        if 2 <= len(franjas) <= 5:
            return [c for c, _ in franjas]
    return None


def _bandera(ax, ruta, x0, y1, alto):
    """Bandera al pie, abajo a la izquierda: barras verticales en perspectiva si es de franjas sencillas (como en los
    carteles de los clubes) y, si no, la bandera, algo inclinada y con sombra."""
    try:
        img = Image.open(ruta).convert("RGB")
    except Exception as ex:
        print(f"  aviso: no se puede leer la bandera ({ex})", file=sys.stderr)
        return 0
    colores = _franjas(img)
    if colores:
        n = len(colores)
        ancho_b = alto * 0.16
        sep = ancho_b * 0.25
        for i, c in enumerate(colores):
            h = alto * (0.62 + 0.38 * (i + 1) / n)
            x = x0 + i * (ancho_b + sep)
            cara = Polygon([(x, y1), (x + ancho_b, y1), (x + ancho_b, y1 - h), (x, y1 - h)], fc=c, ec="none", zorder=4)
            lado = Polygon([(x + ancho_b, y1), (x + ancho_b * 1.35, y1 - ancho_b * 0.3), (x + ancho_b * 1.35, y1 - h - ancho_b * 0.3),
                            (x + ancho_b, y1 - h)], fc=_oscuro(c, 0.35), ec="none", zorder=3.9)
            tapa = Polygon([(x, y1 - h), (x + ancho_b, y1 - h), (x + ancho_b * 1.35, y1 - h - ancho_b * 0.3),
                            (x + ancho_b * 0.35, y1 - h - ancho_b * 0.3)], fc=_claro(c, 0.25), ec="none", zorder=4)
            for p in (lado, cara, tapa):
                ax.add_patch(p)
        return n * (ancho_b + sep) + ancho_b * 0.4
    w = alto * img.width / img.height * 0.8
    h = alto * 0.8
    ax.add_patch(Rectangle((x0 + 10, y1 - h + 10), w, h, fc=(0, 0, 0, 0.3), ec="none", zorder=3))
    ax.imshow(np.asarray(img), extent=(x0, x0 + w, y1, y1 - h), zorder=4, interpolation="lanczos")
    ax.add_patch(Rectangle((x0, y1 - h), w, h, fc="none", ec="white", lw=3, zorder=4.1))
    return w + 30


def _justificado(ax, x0, y0, ancho, alto_max, texto, px, color="white", negrita_primera=True):
    """Texto justificado en la columna; reduce la letra hasta que quepa. La primera frase, en negrita."""
    texto = " ".join(texto.split())
    if not texto:
        return
    primera = texto.split(". ")[0] + "." if negrita_primera and ". " in texto[:120] else ""
    while px > 18:
        lineas = _partir(ax, texto, px, ancho)
        alto = len(lineas) * px * 1.22
        if alto <= alto_max:
            break
        px *= 0.93
    resto_neg = len(primera)
    y = y0 + px * 0.6
    for i, linea in enumerate(lineas):
        palabras = linea.split(" ")
        anchos = [_ancho(ax, p, px, peso="bold" if resto_neg > 0 else "medium")[0] for p in palabras]
        ultima = i == len(lineas) - 1
        hueco = (ancho - sum(anchos)) / (len(palabras) - 1) if len(palabras) > 1 and not ultima else px * 0.28
        hueco = min(hueco, px * 0.9)
        x = x0
        for p, w in zip(palabras, anchos):
            peso = "bold" if resto_neg > 0 else "medium"
            _texto(ax, x, y, p, px, color=color, peso=peso, va="center", z=6)
            resto_neg -= len(p) + 1
            x += w + hueco
        y += px * 1.22


def _partir(ax, texto, px, ancho):
    palabras, lineas, actual = texto.split(" "), [], ""
    for p in palabras:
        prueba = (actual + " " + p).strip()
        if _ancho(ax, prueba, px, peso="medium")[0] <= ancho or not actual:
            actual = prueba
        else:
            lineas.append(actual)
            actual = p
    if actual:
        lineas.append(actual)
    return lineas


def _perfil(ax, plan, x0, y0, x1, y1, color, acento, puertos):
    """Perfil en un panel blanco: relleno del acento, banda negra de km, salida y llegada arriba y los puntos con su
    icono, altitud y nombre. Los puertos que puntúan, más oscuros y con su categoría."""
    tr = plan.track
    km, ele = np.asarray(tr.km, float), np.asarray(tr.ele, float)
    # el dibujo, suavizado (como la vista de Perfiles de puertos): a esta escala, las ondas de pocos metros que quedan
    # en las altitudes se ven como dientes. Las cifras (desnivel, puertos, altitud de los puntos) no cambian.
    try:
        from .datos import _suavizar
        paso_m = float(np.median(np.diff(km))) * 1000
        ele = _suavizar(ele, max(300.0, km[-1] * 1000 / 120), paso_m)
    except Exception as ex:
        print(f"  aviso: perfil sin suavizar ({ex})", file=sys.stderr)
    ax.add_patch(Rectangle((x0, y0), x1 - x0, y1 - y0, fc="white", ec="none", zorder=2))
    banda = 46
    gx0, gx1 = x0 + 4, x1 - 4
    gy_base = y1 - banda - 34                           # base del relleno (arriba de la banda de km)
    gy_top = y0 + 0.5 * (y1 - y0)                        # cima más alta
    emin, emax = float(ele.min()), float(ele.max())
    rango = max(emax - emin, 60.0)
    base_e = emin - rango * 0.35
    fx = lambda k: gx0 + (k / km[-1]) * (gx1 - gx0)
    fy = lambda e: gy_base - (e - base_e) / (emax - base_e) * (gy_base - gy_top)
    xs, ys = fx(km), fy(ele)
    ax.fill_between(xs, ys, gy_base + 34, color=acento, zorder=3, lw=0)
    ax.plot(xs, ys, color=_oscuro(acento, 0.45), lw=3, zorder=3.2)
    for p in puertos:
        sel = (km >= p["km0"]) & (km <= p["km1"])
        ax.fill_between(xs[sel], ys[sel], gy_base + 34, color=_mezcla(acento, "#e65100", 0.55), zorder=3.1, lw=0)
    # banda de km
    ax.add_patch(Rectangle((x0, y1 - banda), x1 - x0, banda, fc="black", ec="none", zorder=4))
    _texto(ax, x0 + 14, y1 - banda / 2, "0", 34, color="white", peso="black", z=5)
    _texto(ax, x1 - 14, y1 - banda / 2, f"{plan.total_km:.0f} km", 34, color="white", ha="right", peso="black", z=5)
    # salida y llegada arriba
    p0, pn = plan.puntos[0], plan.puntos[-1]
    _texto(ax, x0 + 14, y0 + 36, p0.nombre.upper(), _cabe(ax, p0.nombre.upper(), 40, (x1 - x0) * 0.42), peso="black", z=6)
    _texto(ax, x0 + 14, y0 + 80, f"{p0.alt:.0f} m", 30, peso="bold", z=6)
    if abs(pn.km - p0.km) > 0.01:
        _texto(ax, x1 - 14, y0 + 36, pn.nombre.upper(), _cabe(ax, pn.nombre.upper(), 40, (x1 - x0) * 0.42), ha="right",
               peso="black", z=6)
        _texto(ax, x1 - 14, y0 + 80, f"{pn.alt:.0f} m", 30, ha="right", peso="bold", z=6)
    _icono(ax, x0 + 40, y0 + 140, "salida", 30, _color_tipo("salida"))
    _icono(ax, x1 - 40, y0 + 140, "llegada", 30, _color_tipo("llegada"))
    # puntos intermedios: los que se muestran en los mapas o tienen tipo; los puertos que puntúan, también
    marcas = []
    for p in plan.puntos[1:-1]:
        if p.extra.get("mostrar") or p.tipo_parada or p.es_control:
            marcas.append((p.km, p.alt, p.nombre, p.tipo_parada or ("otra" if not p.es_control else "salida"), p.es_control))
    for pu in puertos:
        cerca = sorted([m for m in marcas if abs(m[0] - pu["km1"]) < 1.0], key=lambda m: (m[3] != "puerto", abs(m[0] - pu["km1"])))
        etq = (f"{pu['categoria'].replace(' categoría', '')} · {pu['longitud']:.1f} km al {pu['pendiente_media']:.1f} %").replace(".", ",")
        etq = etq.replace("1,ª", "1.ª").replace("2,ª", "2.ª").replace("3,ª", "3.ª").replace("4,ª", "4.ª")
        if cerca:
            i = marcas.index(cerca[0])
            marcas[i] = (*marcas[i][:2], f"{marcas[i][2]}\n{etq}", "puerto", marcas[i][4])
        else:
            marcas.append((pu["km1"], pu["alt_cima"], f"Puerto\n{etq}", "puerto", False))
    # prioridad: los puertos que puntúan (llevan su categoría), los demás puertos, los controles y el resto; cada rótulo
    # en la fila más baja libre por encima del perfil
    prio = lambda m: (0 if "\n" in m[2] else 1 if m[3] == "puerto" else 2 if m[4] else 3, m[0])
    filas_y = [gy_top - 30 - i * 175 for i in range(5)]
    filas_y = [y for y in filas_y if y >= y0 + 175]
    puestos = {i: [] for i in range(len(filas_y))}
    km_puestos = []
    for kmp, alt, nombre, tipo, ctrl in sorted(marcas, key=prio):
        x = fx(kmp)
        if x < gx0 + 130 or x > gx1 - 130:
            continue
        yp = fy(np.interp(kmp, km, ele))
        lineas = nombre.upper().split("\n")
        ancho = max(_ancho(ax, l, 26, peso="bold")[0] for l in lineas + [f"{alt:.0f} m"])
        ancho = min(ancho, 330) + 24
        def libre(i):
            if filas_y[i] + 30 * len(lineas) >= yp - 30:
                return False                                    # la fila no queda por encima del perfil aquí
            if any(abs(x - ox) <= (ancho + ow) / 2 for ox, ow in puestos[i]):
                return False                                    # choca con otro rótulo de la misma fila
            # su línea no puede cruzar un rótulo de una fila más baja, ni la línea de uno más alto el suyo
            if any(abs(x - ox) <= ow / 2 + 6 for j in range(i) for ox, ow in puestos[j]):
                return False
            return not any(abs(ox - x) <= ancho / 2 + 6 for j in range(i + 1, len(filas_y)) for ox, _ in puestos[j])
        fila = next((i for i in range(len(filas_y)) if libre(i)), None)
        if fila is None:
            continue
        puestos[fila].append((x, ancho))
        ytxt = filas_y[fila]
        ax.plot([x, x], [yp, ytxt + 8 + 30 * len(lineas)], color="black", lw=3, zorder=6)
        _texto(ax, x, ytxt, f"{alt:.0f} m", 26, ha="center", va="bottom", peso="black", z=7)
        for j, l in enumerate(lineas):
            _texto(ax, x, ytxt + 6 + j * 30, l, _cabe(ax, l, 26, 330), ha="center", va="top", peso="bold", z=7)
        _icono(ax, x, ytxt - 64, tipo, 28, _color_tipo(tipo))
        km_puestos.append(x)
    ultimo = gx0 + 60
    for x in sorted(km_puestos):
        if x - ultimo < 80 or gx1 - x < 160:
            continue
        kmp = (x - gx0) / (gx1 - gx0) * km[-1]
        _texto(ax, x, y1 - banda / 2, f"{kmp:.1f}".replace(".", ",").replace(",0", ""), 28, color="white", ha="center",
               peso="bold", z=5)
        ultimo = x


def _alto_leyenda(plan):
    usados = [k for k in E.NOMBRES_TIPO if any(p.tipo_parada == k for p in plan.puntos)]
    return usados, 120 + 62 * (len(usados) + 1)


def _mapa(proyecto, plan, osm, cfg, x0, y0, x1, y1, ax, tmp, ley=None):
    """Mapa del estilo elegido en (x0, y0)–(x1, y1) del cartel, con el track y flechas de sentido; la leyenda va fuera
    del mapa, en (lx, ly) = `ley` (4.10: dentro tapaba parte del track)."""
    estilo = cfg.get("mapa", "personal")
    Wm, Hm = int(x1 - x0), int(y1 - y0)
    tr = plan.track
    X, Y = a_mercator(tr.lon, tr.lat)
    ley_w = 470
    usados, ley_h = _alto_leyenda(plan)
    if estilo in ("personal", "alballut", "tronos"):
        from .ilustrado import _generar_estilo
        ruta = os.path.join(tmp, "ficha_mapa.png")
        # el mapa se dibuja al doble de detalle que el sitio que ocupa no hace falta: al tamaño del hueco
        opciones = {"W": Wm, "H": Hm, "ruta": ruta, "F": 1.5, "margen": 0.12}
        _, caja = _generar_estilo(proyecto, plan, osm or {}, estilo, ficha=opciones)
        img = Image.open(ruta).convert("RGB")
        xmin, ymin, xmax, ymax = caja
        atrib = "Mapa: " + opciones.get("fuentes", "© OpenStreetMap contributors")
    else:
        from .ilustrado import _encuadre_fijo
        _, _, xmin, ymin, xmax, ymax = _encuadre_fijo(tr, Wm, Hm, 0.12)
        z = zoom_para(xmin, xmax, Wm, estilo)
        if estilo.startswith("ign_") and not cubre(estilo, z, X, Y):
            estilo = "topo"
            z = zoom_para(xmin, xmax, Wm, estilo)
        img = mapa_base(xmin, ymin, xmax, ymax, z, estilo).resize((Wm, Hm), Image.LANCZOS)
        atrib = ESTILOS[estilo][3]
    # marco redondeado: la imagen recortada a un rectángulo de esquinas redondas
    marco = FancyBboxPatch((x0, y0), Wm, Hm, boxstyle="round,pad=0,rounding_size=40", fc="none",
                           ec=_oscuro(cfg["color"], 0.2), lw=10, zorder=6)
    im = ax.imshow(np.asarray(img), extent=(x0, x1, y1, y0), zorder=3, interpolation="lanczos")
    clip = FancyBboxPatch((x0, y0), Wm, Hm, boxstyle="round,pad=0,rounding_size=40", transform=ax.transData)
    im.set_clip_path(clip)
    ax.add_patch(marco)
    px = lambda xx, yy: (x0 + (xx - xmin) / (xmax - xmin) * Wm, y0 + (ymax - yy) / (ymax - ymin) * Hm)
    TX, TY = px(X, Y)
    color_track = "#d81b60"
    if estilo not in ("personal", "alballut", "tronos"):     # en los ilustrados el track ya va dibujado
        ax.plot(TX, TY, color="white", lw=13, zorder=4, solid_capstyle="round", clip_path=clip)
        ax.plot(TX, TY, color=color_track, lw=7, zorder=4.1, solid_capstyle="round", clip_path=clip)
    # flechas de sentido: cada ~1/6 de la ruta
    km = np.asarray(tr.km, float)
    for f in (0.15, 0.32, 0.5, 0.68, 0.85):
        i = int(np.searchsorted(km, km[-1] * f))
        j = min(i + max(3, len(km) // 80), len(km) - 1)
        if j <= i:
            continue
        dx, dy = TX[j] - TX[i], TY[j] - TY[i]
        n = float(np.hypot(dx, dy)) or 1.0
        ux, uy = dx / n, dy / n
        nx_, ny_ = -uy, ux
        cx, cy = TX[i] + nx_ * 26, TY[i] + ny_ * 26          # flechas pequeñas: no deben tapar el track
        ax.annotate("", xy=(cx + ux * 30, cy + uy * 30), xytext=(cx - ux * 30, cy - uy * 30),
                    arrowprops=dict(arrowstyle="-|>,head_length=0.6,head_width=0.35", color="white", lw=3.5,
                                    path_effects=[pe.withStroke(linewidth=6, foreground="#333333")]), zorder=7)
    # iconos de los puntos con tipo
    for p in plan.puntos:
        if not p.tipo_parada or p.tipo_parada in ("salida",) and p is not plan.puntos[0]:
            continue
        x, y = px(*a_mercator(np.array([p.lon]), np.array([p.lat])))
        _icono(ax, float(x[0]), float(y[0]), p.tipo_parada, 12, _color_tipo(p.tipo_parada), z=8)   # pequeños: el track se ve
    # leyenda, fuera del mapa (en la columna de la izquierda)
    lx, ly = ley if ley else (x0 + 45, y0 + 45)
    ax.add_patch(FancyBboxPatch((lx, ly), ley_w, ley_h, boxstyle="round,pad=0,rounding_size=24",
                                fc=(*_claro(cfg["color"], 0.78), 0.93), ec=_oscuro(cfg["color"], 0.1), lw=4, zorder=8))
    _texto(ax, lx + 30, ly + 55, "Leyenda:", 44, peso="bold", z=9)
    y = ly + 125
    for k in usados:
        _icono(ax, lx + 55, y, k, 22, _color_tipo(k), z=9)
        _texto(ax, lx + 95, y, E.NOMBRES_TIPO[k].capitalize(), 36, peso="medium", z=9)
        y += 62
    ax.annotate("", xy=(lx + 80, y - 18), xytext=(lx + 30, y + 18),
                arrowprops=dict(arrowstyle="-|>,head_length=0.7,head_width=0.4", color="white", lw=5,
                                path_effects=[pe.withStroke(linewidth=8, foreground="#333333")]), zorder=9)
    _texto(ax, lx + 95, y, "Sentido de la ruta", 36, peso="medium", z=9)
    return atrib


def generar(proyecto, plan, osm=None):
    cfg = dict(proyecto.seccion("ficha_club"))
    club = cfg.get("club") or {}
    # colores: los de esta ficha (Más opciones) o los del perfil del club
    color = cfg.get("color") or club.get("color") or "#d7322b"
    acento = cfg.get("acento") or club.get("acento") or "#f5c400"
    cfg["color"] = color
    # fondo claro (4.26): textos sobre el fondo en oscuro, logotipo que contraste y degradado hacia un gris medio
    es_claro = K.fondo_claro(color)
    tinta = K.OSCURO if es_claro else "white"
    color_barra = _oscuro(color, 0.3) if es_claro else color      # las barras claras se perderían sobre el fondo
    ocultar = set(cfg.get("ocultar") or [])          # "tiempo", "velocidad", "puertos"
    tr = plan.track
    fig = plt.figure(figsize=(W / 100, H / 100), dpi=100)
    ax = fig.add_axes([0, 0, 1, 1])
    ax.set_xlim(0, W)
    ax.set_ylim(H, 0)
    ax.axis("off")
    # fondo: color del club que pasa, abajo a la izquierda, a un rojo apagado, gris oscuro y casi negro (como los
    # carteles de los clubes); arriba a la derecha, algo más claro
    yy, xx = np.mgrid[0:1:340j, 0:1:240j]
    d = np.hypot(xx * (W / H), 1 - yy) / np.hypot(W / H, 1)        # 0 en la esquina inferior izquierda, 1 en la opuesta
    c = np.array(to_rgb(color))
    gris = np.array(_mezcla(color, "#808080", 0.55) if es_claro else to_rgb("#3a3535"))
    negro = np.array(_mezcla(color, "#808080", 0.75) if es_claro else to_rgb("#111111"))
    t1 = np.clip((0.62 - d) / 0.62, 0, 1) ** 1.4                    # hacia el gris
    t2 = np.clip((0.22 - d) / 0.22, 0, 1) ** 1.2                    # y, muy cerca de la esquina, al negro
    fondo = c[None, None, :] * (1 - t1[..., None]) + gris[None, None, :] * t1[..., None]
    fondo = fondo * (1 - t2[..., None]) + negro[None, None, :] * t2[..., None]
    claro = np.clip((d - 0.75) / 0.25, 0, 1)[..., None] * 0.10      # un brillo suave arriba a la derecha
    fondo = fondo * (1 - claro) + 1.0 * claro
    ax.imshow(np.clip(fondo, 0, 1), extent=(0, W, H, 0), zorder=0, interpolation="bicubic", aspect="auto")
    M = 80

    # ---- cabecera: logotipo blanco + etapa (o nombre) + hora y fecha
    logo = club.get("logo_blanco")
    if logo and os.path.exists(logo):
        im = _logo_cabecera(logo, club.get("logo"), color)
        caja_w, caja_h = 760, 520
        f = min(caja_w / im.width, caja_h / im.height)
        w, h = im.width * f, im.height * f
        ax.imshow(np.asarray(im), extent=(M, M + w, M + (caja_h + h) / 2, M + (caja_h - h) / 2), zorder=4,
                  interpolation="lanczos", url=club.get("web") or None)
    bx0, bx1, by0, by1 = 900, W - M, M + 20, M + 380
    etapa = str(cfg.get("etapa") or "").strip()
    titulo = (str(cfg.get("palabra_etapa") or "ETAPA").strip().upper() or "ETAPA") if etapa else proyecto.nombre.upper()
    corte = bx1 - (560 if etapa else 0)
    if etapa:
        _degradado(ax, bx0, by0, bx1, by1, _mezcla(acento, "#ffb300", 0.2), "#ff8f00",
                   clip=Rectangle((bx0, by0), bx1 - bx0, by1 - by0), z=2)
    _degradado(ax, bx0, by0, corte, by1, _claro(color, 0.3), "#fff3f3" if etapa else _claro(acento, 0.2),
               clip=Polygon(_flecha(bx0, by0, corte, by1, 150) if etapa else [(bx0, by0), (bx1, by0), (bx1, by1), (bx0, by1)]), z=3)
    tam = _cabe(ax, titulo, 260 if etapa else 200, (corte - bx0) - (260 if etapa else 80), minimo=0.3, peso="black")
    _texto(ax, bx0 + (corte - 150 - bx0) / 2 if etapa else (bx0 + bx1) / 2, (by0 + by1) / 2, titulo, tam, ha="center",
           peso="black", z=5)
    if etapa:
        tam = _cabe(ax, etapa, 330, 480, peso="black")
        _texto(ax, (corte + bx1) / 2 + 40, (by0 + by1) / 2, etapa, tam, color="white", ha="center", peso="black", z=5)
    sub = (proyecto.cfg.get("subtitulo") or "").strip()
    yfila = by1 + 40
    if con_salida(plan):
        hx0 = bx0 + 20
        ax.add_patch(Rectangle((hx0, yfila), 200, 130, fc="white", ec="none", zorder=4))
        _texto(ax, hx0 + 18, yfila + 40, "HORA/", 44, peso="medium", z=5)
        _texto(ax, hx0 + 18, yfila + 92, "FECHA", 44, peso="medium", z=5)
        _texto(ax, hx0 + 230, yfila + 70, f"{plan.salida:%H:%M}H", 140, color=tinta, peso="black", z=5)
        dx0 = hx0 + 230 + _ancho(ax, f"{plan.salida:%H:%M}H", 140, peso="black")[0] + 40
        _degradado(ax, dx0, yfila, bx1, yfila + 130, acento, "#ff8f00", clip=Rectangle((dx0, yfila), bx1 - dx0, 130), z=3)
        fecha = f"{plan.salida:%d / %m / %Y}"
        _texto(ax, (dx0 + bx1) / 2, yfila + 70, fecha, _cabe(ax, fecha, 120, bx1 - dx0 - 40, peso="black"), color="white",
               ha="center", peso="black", z=5)
        yfila += 130
    # nombre de la ruta (si la banda dice «ETAPA») y subtítulo
    linea = (proyecto.nombre if etapa else "") + (("  ·  " if etapa else "") + sub if sub else "")
    if linea:
        _texto(ax, bx1, yfila + 60, linea, _cabe(ax, linea, 64, bx1 - bx0, peso="bold"), color=tinta, ha="right",
               peso="bold", z=5, borde=None if es_claro else (5, _oscuro(color, 0.4)))
        yfila += 90
    y_datos = max(yfila + 50, M + 640)

    # ---- datos
    # los del plan (los de Perfiles de puertos, si la ruta tiene análisis); sin ellos, los que se detecten en el track
    puertos = cfg.get("puertos_ruta")
    puertos = _puertos(tr) if puertos is None else [p for p in puertos if p.get("cat") in dict(CATEGORIAS)]
    pts = club.get("puntos") or {}
    coef = _coef_ruta(tr)
    dificultad = (cfg.get("dificultad") or _nivel(coef)).upper()
    ibp = str(cfg.get("ibp") or "").strip()
    tiempo = plan.llegada_final - plan.salida
    paradas = sum(p.parada_min for p in plan.puntos[:-1])
    mov_h = max(tiempo.total_seconds() / 3600 - paradas / 60, 0.1)
    vel = plan.total_km / mov_h
    n_cat = {k: sum(p["cat"] == k for p in puertos) for k, _ in CATEGORIAS}
    puntuacion = str(cfg.get("puntuacion") or "").strip()
    if not puntuacion and pts:
        puntuacion = str(sum(pts.get(p["cat"], 0) for p in puertos))
    alto, sep = 92, 26
    col1, col2, col3 = (M, 1040), (1070, 1980), (2010, W - M)
    tipo = TIPOS_RUTA.get(cfg.get("tipo_ruta"), cfg.get("tipo_ruta") or "")
    izq = [("TIPO DE RUTA", tipo.upper(), "")] if tipo else []
    izq += [("KM", f"{plan.total_km:.0f}", ""), ("DESNIVEL +", f"{plan.total_asc:,.0f}".replace(",", "."), "M")]
    if "puertos" not in ocultar:
        izq.append(("PUERTOS PUNTUABLES", str(len(puertos)), ""))
    der = [("DIFICULTAD", f"{dificultad} / {ibp or round(coef)}", "IBP" if ibp else "CD")]
    if "tiempo" not in ocultar:
        der.append(("TIEMPO ESTIMADO", fmt_dur(tiempo), "H"))
    if "velocidad" not in ocultar:
        der.append(("VELOCIDAD MEDIA", f"{vel:.0f}", "KM/H"))
    if puntuacion:
        der.append(("PUNTUACIÓN RUTA", puntuacion, ""))
    for i, (e_, v, u) in enumerate(izq):
        _barra_dato(ax, *col1, y_datos + i * (alto + sep), alto, e_, v, color_barra, acento, u, ancho_etq=600)
    for i, (e_, v, u) in enumerate(der):
        _barra_dato(ax, *col2, y_datos + i * (alto + sep), alto, e_, v, color_barra, acento, u, ancho_etq=560)
    filas = max(len(izq), len(der))
    y_cat = y_datos + filas * (alto + sep)
    # puertos por categoría (y sus puntos, si el club puntúa)
    if (puertos or pts) and "puertos" not in ocultar:
        x = M
        if pts:
            etq = "/".join(str(pts.get(k, 0)) for k, _ in CATEGORIAS if k in pts)
            w = _ancho(ax, etq, 62, peso="black")[0] + 40
            _degradado(ax, x, y_cat, x + w, y_cat + 80, acento, "#ff8f00", clip=Rectangle((x, y_cat), w, 80), z=3)
            _texto(ax, x + w / 2, y_cat + 42, etq, 62, color="white", ha="center", peso="black", z=5,
                   borde=(4, _oscuro(acento, 0.3)))
            x += w + 20
        for k, t in CATEGORIAS:
            w = 220
            _degradado(ax, x, y_cat, x + w, y_cat + 80, "#ffffff", _claro(color_barra, 0.45),
                       clip=Polygon(_flecha(x, y_cat, x + w * 0.6, y_cat + 80, 30)), z=3)
            _texto(ax, x + 18, y_cat + 42, t, 54, peso="black", z=5)
            ax.add_patch(Rectangle((x + w * 0.62, y_cat), w * 0.38, 80, fc=acento, ec="none", zorder=3))
            _texto(ax, x + w * 0.81, y_cat + 42, str(n_cat[k]), 60, color="white", ha="center", peso="black", z=5,
                   borde=(4, _oscuro(acento, 0.3)))
            x += w + 14
        y_cat += 80 + sep
    # QR del track
    url = str(cfg.get("url_track") or "").strip()
    if url:
        lado = col3[1] - col3[0]
        q = _qr(url, lado)
        if q is not None:
            ax.add_patch(Rectangle((col3[0] - 10, y_datos - 10), lado + 20, lado + 20, fc="white", ec="none", zorder=3))
            ax.imshow(np.asarray(q), extent=(col3[0], col3[1], y_datos + lado, y_datos), zorder=4, interpolation="nearest")
            lineas = [l.strip().upper() for l in str(cfg.get("texto_qr") or "Descarga tu track").replace("\\n", "\n").split("\n") if l.strip()]
            if len(lineas) == 1 and _ancho(ax, lineas[0], 48, peso="black")[0] > lado:
                palabras = lineas[0].split()
                lineas = [" ".join(palabras[:len(palabras) // 2]), " ".join(palabras[len(palabras) // 2:])]
            for k, l in enumerate(lineas[:3]):
                _texto(ax, (col3[0] + col3[1]) / 2, y_datos + lado + 60 + k * 52, l, _cabe(ax, l, 48, lado + 40, peso="black"),
                       color=tinta, ha="center", peso="black", z=5)

    # ---- perfil
    y_perfil = max(y_cat, y_datos + 4 * (alto + sep)) + 40
    alto_perfil = 860
    _perfil(ax, plan, M, y_perfil, W - M, y_perfil + alto_perfil, color, acento, puertos)

    # ---- texto y mapa
    y_bajo = y_perfil + alto_perfil + 50
    y_pie = H - 330
    texto = str(cfg.get("texto") or "").strip()
    # columna de la izquierda: el texto arriba y la leyenda del mapa abajo; el mapa, a la derecha, sin nada encima
    _, ley_h = _alto_leyenda(plan)
    ley_y = y_pie - 20 - ley_h
    if texto:
        _justificado(ax, M, y_bajo, 640, ley_y - 30 - y_bajo, texto, 44, color=tinta)
    xm = M + 640 + 50
    import tempfile
    with tempfile.TemporaryDirectory() as tmp:
        try:
            atrib = _mapa(proyecto, plan, osm, cfg, xm, y_bajo, W - M, y_pie - 20, ax, tmp, ley=(M + (640 - 470) / 2, ley_y))
        except Exception as ex:
            print(f"  aviso: mapa de la ficha sin generar ({ex})", file=sys.stderr)
            atrib = ""

    # ---- pie: bandera y texto grande con contorno
    x = M
    bandera = cfg.get("bandera")
    if bandera and os.path.exists(bandera):
        x += _bandera(ax, bandera, M, H - 70, 250)
    pie = str(cfg.get("pie") or "").strip().upper()
    if pie:
        tam = _cabe(ax, pie, 260, W - M - x - 20, minimo=0.25, peso="black")
        t = _texto(ax, W - M, H - 175, pie, tam, color=(*to_rgb(tinta), 0.12), ha="right", peso="black", z=4)
        t.set_path_effects([pe.withStroke(linewidth=4, foreground=(*to_rgb(tinta), 0.85))])
    credito = "Ficha: VenB · vivirenbici.es" + (f"  ·  {atrib}" if atrib else "")
    _texto(ax, W - M, H - 22, credito, 22, color=(*to_rgb(tinta), 0.75), ha="right", peso="medium", z=6)

    creditos.enlazar(fig, proyecto.seccion("marca"))
    nombre = proyecto.salida_dir / "ficha_club"
    fig.savefig(f"{nombre}.png", dpi=100)
    fig.savefig(f"{nombre}.pdf", dpi=100)
    plt.close(fig)
    return [f"{nombre}.png", f"{nombre}.pdf"]
