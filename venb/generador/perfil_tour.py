"""Perfil de un puerto en perspectiva, estilo de las etapas del Tour (desde la 4.06): el perfil visto un poco desde
la izquierda y desde arriba (la base sube hacia la derecha), con la carretera encima como una cinta con la línea
discontinua blanca en el centro, y una base oscura (o de colores) con los kilómetros. PNG y PDF, 16:9, con la
cabecera del perfil suelto.

Variantes (José eligió el 09/12/2026 la de por defecto: carretera del color de la pendiente y color solo en la base,
con el frente amarillo):
  carretera: 'gris' (asfalto gris oscuro) o 'pendiente' (del color de la pendiente de cada tramo)
  color:     'cuerpo' (franjas de color de la pendiente en todo el frente) o 'base' (solo en la base; frente neutro)
VenB © José A. Jiménez. Licencia CC BY-NC-SA 4.0.
"""
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
from matplotlib.patches import Polygon  # noqa: E402

from . import estilo as E  # noqa: E402
from .altimetria import TINTA, _cabecera, _claro, _pie, leyenda_pendientes, num  # noqa: E402

ASFALTO = "#4b4b4b"
NEUTRO = "#ffe500"          # frente sin franjas: amarillo intenso, como el de los perfiles del Tour
BASE = "#1d1d1d"


def _mezcla(color, con, f):
    a, b = np.array(matplotlib.colors.to_rgb(color)), np.array(matplotlib.colors.to_rgb(con))
    return tuple(a * (1 - f) + b * f)


def _oscuro(c, f=0.25):
    return _mezcla(c, "#000000", f)


def generar(puerto, km, ele, puntos, nombre, subtitulo, ruta_base, marca=None, carretera="pendiente", color="base"):
    """Escribe <ruta_base>.png y .pdf. km desde el pie; puntos: [{'n', 'nombre', 'km', 'alt'}]. Devuelve las rutas."""
    W, H, F = 2400, 1350, 1.5
    fam = E.SANS
    km, ele = np.asarray(km, float), np.asarray(ele, float)
    largo = float(km[-1])
    fig = plt.figure(figsize=(W / 100, H / 100), dpi=100)
    fig.patch.set_facecolor("white")
    _cabecera(fig, puerto, nombre, subtitulo, F, 0.985, 0.20)
    ax = fig.add_axes([0.03, 0.10, 0.94, 0.66])
    aw, ah = 0.94 * W, 0.66 * H                     # se dibuja en px del eje para controlar la perspectiva
    ax.set_xlim(0, aw); ax.set_ylim(0, ah); ax.axis("off")
    x0, x1 = aw * 0.05, aw * 0.90
    sube = ah * 0.10                                # la base sube esto de izquierda a derecha (vista desde la izquierda)
    dx, dy = aw * 0.010, ah * 0.032                 # grosor aparente de la carretera (profundidad)
    hb = ah * 0.065                                 # alto de la base
    suelo, techo = ah * 0.14, ah * 0.66
    emin = float(ele.min())
    rango = max(float(ele.max()) - emin, 30.0)
    base_e = emin - rango * 0.10
    X = lambda k: x0 + np.asarray(k, float) / max(largo, 0.01) * (x1 - x0)         # noqa: E731
    B = lambda x: suelo + (np.asarray(x, float) - x0) / (x1 - x0) * sube           # noqa: E731
    Y = lambda k, e: B(X(k)) + (np.asarray(e, float) - base_e) / (float(ele.max()) - base_e) * (techo - suelo)  # noqa: E731
    tramos = puerto.get("bloques") or puerto["por_km"]
    col_tramo = [E.color_pendiente_puerto(t["pendiente"]) for t in tramos]
    # ---- base (abajo): losa oscura, o de colores por tramo
    xb0, xb1 = X(0), X(largo)
    for t, col in zip(tramos, col_tramo):
        a, b = X(t["km0"]), X(t["km1"])
        fc = col if color == "base" else BASE
        ax.add_patch(Polygon([(a, B(a)), (b, B(b)), (b, B(b) - hb), (a, B(a) - hb)], closed=True, fc=fc,
                             ec=fc if color != "base" else "white", lw=0.8 if color == "base" else 0, zorder=2))
    ax.add_patch(Polygon([(xb1, B(xb1)), (xb1 + dx, B(xb1) + dy), (xb1 + dx, B(xb1) + dy - hb), (xb1, B(xb1) - hb)],
                         closed=True, fc=_oscuro(BASE if color != "base" else col_tramo[-1], .35), lw=0, zorder=2))
    # sombra en el suelo
    ax.add_patch(Polygon([(xb0 + 8, B(xb0) - hb - 4), (xb1 + dx + 30, B(xb1) - hb - 4), (xb1 + dx + 30, B(xb1) - hb - 16),
                          (xb0 + 8, B(xb0) - hb - 16)], closed=True, fc="#000000", alpha=0.07, lw=0, zorder=1))
    # ---- frente: franjas de color en todo el alto o neutro
    for t, col in zip(tramos, col_tramo):
        sel = (km >= t["km0"] - 1e-9) & (km <= t["km1"] + 1e-9)
        k = np.r_[t["km0"], km[sel], t["km1"]]
        e = np.interp(k, km, ele)
        xs, ys = X(k), Y(k, e)
        fc = col if color == "cuerpo" else NEUTRO
        ax.add_patch(Polygon([(xs[0], B(xs[0]))] + list(zip(xs, ys)) + [(xs[-1], B(xs[-1]))], closed=True, fc=fc, lw=0, zorder=3))
        # separación de tramos: línea discontinua, como en el ejemplo
        ax.plot([xs[-1]] * 2, [B(xs[-1]), ys[-1]], color=TINTA, lw=0.9, ls=(0, (4, 3)), alpha=.45, zorder=3.2)
        # pendiente del tramo, abajo en el frente
        ancho = xs[-1] - xs[0]
        texto = num(t["pendiente"], 1)
        tam = 13 * F
        if ancho >= tam * 1.4 and min(ys) - B(xs[0]) > tam * 2.2:
            cabe = ancho > len(texto) * tam * 0.6 * 100 / 72 + 4
            tinta = "white" if (color == "cuerpo" and not _claro(col)) else TINTA
            ax.text((xs[0] + xs[-1]) / 2, B((xs[0] + xs[-1]) / 2) + (12 if cabe else 34) * F, texto,
                    rotation=0 if cabe else 90, ha="center", va="bottom" if cabe else "center", fontsize=tam, family=fam,
                    weight="bold", color=tinta, zorder=4)
    # cara lateral del final
    ef = float(ele[-1])
    yf = float(Y(largo, ef))
    lat = _oscuro(col_tramo[-1] if color == "cuerpo" else NEUTRO, .18)
    ax.add_patch(Polygon([(xb1, B(xb1)), (xb1, yf), (xb1 + dx, yf + dy), (xb1 + dx, B(xb1) + dy)], closed=True, fc=lat, lw=0, zorder=3))
    # ---- carretera: cinta entre el borde de delante y el de detrás, con su línea discontinua blanca
    for t, col in zip(tramos, col_tramo):
        sel = (km >= t["km0"] - 1e-9) & (km <= t["km1"] + 1e-9)
        k = np.r_[t["km0"], km[sel], t["km1"]]
        xs, ys = X(k), Y(k, np.interp(k, km, ele))
        fc = col if carretera == "pendiente" else ASFALTO
        ax.add_patch(Polygon(list(zip(xs, ys)) + list(zip(xs[::-1] + dx, ys[::-1] + dy)), closed=True, fc=fc,
                             ec=fc, lw=0.5, zorder=5))
    xs, ys = X(km), Y(km, ele)
    ax.plot(xs, ys, color=_oscuro(ASFALTO, .4), lw=1.6 * F, zorder=5.5, solid_capstyle="round")      # canto de delante
    ax.plot(xs + dx / 2, ys + dy / 2, color="white", lw=1.5 * F, ls=(0, (5, 4)), zorder=5.6)          # línea central
    # ---- km en la base
    px_km = (x1 - x0) / max(largo, 0.01)
    paso = next(p for p in (1, 2, 5, 10, 20, 50) if p * px_km >= 45 * F)
    for kk in np.arange(paso, largo + 1e-6, paso):
        xk = float(X(kk))
        t = next((t for t in tramos if t["km0"] - 1e-9 <= kk - 0.01 <= t["km1"] + 1e-9), tramos[-1])
        fondo = E.color_pendiente_puerto(t["pendiente"]) if color == "base" else BASE
        ax.text(xk - 6, B(xk) - hb / 2, f"{kk:.0f}", ha="right", va="center", fontsize=15 * F, family=fam, weight="bold",
                color=TINTA if _claro(fondo) else ("#ffd400" if color != "base" else "white"), zorder=6)
    # ---- pie y cima
    im = int(np.argmax(ele))
    if not any(p["km"] < 0.2 for p in puntos):
        ax.text(X(0) - 8, float(Y(0, ele[0])), f"{num(ele[0])} m", ha="right", va="center", fontsize=13 * F, family=fam, color=TINTA, zorder=6)
    if not any(abs(p["km"] - km[im]) < 0.2 for p in puntos):
        ax.text(float(X(km[im])) + dx, float(Y(km[im], ele[im])) + dy + 10, f"{num(ele[im])} m", ha="center", va="bottom",
                fontsize=15 * F, family=fam, weight="bold", color=TINTA, zorder=6)
    # ---- puntos de paso: línea desde la carretera y nombre en vertical
    for pt in sorted(puntos, key=lambda p: p["km"]):
        x = float(X(pt["km"])) + dx / 2
        y = float(Y(pt["km"], np.interp(pt["km"], km, ele))) + dy / 2
        alto = ah * 0.09
        ax.plot([x, x], [y, y + alto], color=TINTA, lw=1.0 * F, zorder=6)
        ax.text(x, y + alto + 6, f"{pt['nombre']} · {num(pt['alt'])} m", rotation=90, ha="center", va="bottom",
                fontsize=12 * F, family=fam, color=TINTA, zorder=6)
    leyenda_pendientes(fig, 0.04, 0.065, F * 0.9, ancho_caja=0.055)
    _pie(fig, F * 0.95, 0.004, marca_texto=(marca or {}).get("texto_pie", ""))
    rutas = [f"{ruta_base}.png", f"{ruta_base}.pdf"]
    from .creditos import enlazar
    enlazar(fig, marca)
    fig.savefig(rutas[0], dpi=100, facecolor="white")
    fig.savefig(rutas[1], facecolor="white")
    plt.close(fig)
    return rutas
