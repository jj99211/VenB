"""Tiempo previsto a tu paso: documento A4 vertical con el viento en el mapa y la previsión a lo largo de la ruta.

Previsión horaria de Open-Meteo (sin clave, CC BY 4.0) en puntos repartidos por el track (cada 2 km; en rutas largas,
como mucho MAX_PUNTOS), todos en una consulta, a la hora de paso que calcula VenB. Arriba, el mapa: fondo IGN aclarado,
líneas de corriente del viento (interpoladas desde los puntos de paso) y el track coloreado por el viento respecto a la
marcha (de cara, de costado, a favor), con las horas de paso. Debajo, sobre el km: temperatura y sensación, dirección del
viento con el norte arriba, componente de cara o a favor, probabilidad de lluvia y perfil.

Límites: hace falta hora de salida; Open-Meteo da hasta 16 días; los puntos que pasan de ahí quedan sin datos.
"""
import json
import math
import urllib.parse
import urllib.request
from datetime import datetime, timedelta

import numpy as np

URL = "https://api.open-meteo.com/v1/forecast"
VARIABLES = ("temperature_2m,apparent_temperature,precipitation_probability,precipitation,wind_speed_10m,"
             "wind_direction_10m,wind_gusts_10m,weather_code,is_day")
DIAS = 16                  # alcance de la previsión de Open-Meteo
MAX_PUNTOS = 80            # una sola consulta (la dirección no puede ser muy larga)
ATRIBUCION = "Previsión: Open-Meteo.com (CC BY 4.0)"


class SinPrevision(Exception):
    """No se puede hacer el documento (sin hora de salida, demasiado pronto, ruta ya pasada…): el texto lo explica."""


def _rumbo(la1, lo1, la2, lo2):
    la1, lo1, la2, lo2 = map(math.radians, (la1, lo1, la2, lo2))
    return (math.degrees(math.atan2(math.sin(lo2 - lo1) * math.cos(la2),
                                    math.cos(la1) * math.sin(la2) - math.sin(la1) * math.cos(la2) * math.cos(lo2 - lo1))) + 360) % 360


def puntos_paso(plan):
    """Puntos de consulta: km, lat, lon, rumbo de la marcha y hora de paso prevista."""
    tr = plan.track
    total = float(tr.total_km)
    paso = max(2.0, total / MAX_PUNTOS)
    kp = [pt.km for pt in plan.puntos]
    tp = [(pt.llegada - plan.salida).total_seconds() for pt in plan.puntos]
    kms = list(np.arange(0, total, paso)) + [total]
    mu = []
    for k in kms:
        i = min(int(np.searchsorted(tr.km, k)), len(tr.km) - 2)
        j = min(int(np.searchsorted(tr.km, k + 0.3)), len(tr.km) - 1)
        j = max(j, i + 1)
        mu.append(dict(km=float(k), lat=float(tr.lat[i]), lon=float(tr.lon[i]),
                       rumbo=_rumbo(tr.lat[i], tr.lon[i], tr.lat[j], tr.lon[j]),
                       t=plan.salida + timedelta(seconds=float(np.interp(k, kp, tp)))))
    return mu, paso, kp, tp


def consultar(mu, ahora=None):
    """Rellena cada punto con la previsión a su hora de paso (interpolada entre horas). Devuelve la hora de la consulta."""
    ahora = ahora or datetime.now()
    t0, t1 = mu[0]["t"], mu[-1]["t"]
    tope = ahora + timedelta(days=DIAS - 1)
    if t1 < ahora - timedelta(hours=1):
        raise SinPrevision("la ruta ya ha pasado: cambia la hora de salida")
    if t0 > tope:
        raise SinPrevision(f"todavía no hay previsión para la salida: estará disponible a partir del {(t0 - timedelta(days=DIAS - 1)):%d/%m/%Y}")
    # una hora más: para interpolar entre las 23:00 y las 24:00 hace falta el dato de las 00:00 del día siguiente
    ini, fin = max(t0, ahora).date(), min(t1 + timedelta(hours=1), tope).date()
    q = dict(latitude=",".join(f"{m['lat']:.4f}" for m in mu), longitude=",".join(f"{m['lon']:.4f}" for m in mu),
             hourly=VARIABLES, timezone="auto", start_date=f"{ini:%Y-%m-%d}", end_date=f"{fin:%Y-%m-%d}")
    req = urllib.request.Request(URL + "?" + urllib.parse.urlencode(q), headers={"User-Agent": "VenB"})
    with urllib.request.urlopen(req, timeout=60) as r:
        datos = json.load(r)
    if isinstance(datos, dict):
        datos = [datos]
    for m, loc in zip(mu, datos):
        h = loc["hourly"]
        ts = [datetime.fromisoformat(x) for x in h["time"]]
        x = (m["t"] - ts[0]).total_seconds() / 3600
        if x < 0 or x > len(ts) - 1:
            m["sin_datos"] = True
            continue
        i = min(int(x), len(ts) - 2)
        f = x - i

        def g(k):
            a, b = h[k][i], h[k][i + 1]
            return float("nan") if a is None or b is None else a * (1 - f) + b * f
        m.update(T=g("temperature_2m"), sens=g("apparent_temperature"), pp=g("precipitation_probability"),
                 mm=g("precipitation"), v=g("wind_speed_10m"), rachas=g("wind_gusts_10m"),
                 wd=h["wind_direction_10m"][min(round(x), len(ts) - 1)] or 0,
                 cod=(h.get("weather_code") or [None] * len(ts))[min(round(x), len(ts) - 1)],
                 dia=(h.get("is_day") or [1] * len(ts))[min(round(x), len(ts) - 1)])
        rel = math.radians((m["wd"] - m["rumbo"] + 360) % 360)    # 0: el viento viene de frente
        m["cara"] = m["v"] * math.cos(rel)                          # + de cara, − a favor
        m["tipo"] = "de cara" if m["cara"] > abs(m["v"] * math.sin(rel)) else "a favor" if -m["cara"] > abs(m["v"] * math.sin(rel)) else "de costado"
    if all(m.get("sin_datos") for m in mu):
        raise SinPrevision("Open-Meteo no ha devuelto previsión para las horas de paso")
    return ahora


def sol(lat, lon, dia):
    """(orto, ocaso) en hora local del sistema (datetime sin zona) de un sitio y un día; None en noche o día polar.
    Algoritmo de la NOAA (±1 min), el mismo que VenBTiempo.sol en tiempo.js."""
    from datetime import timezone
    r = math.pi / 180
    J = datetime(dia.year, dia.month, dia.day, 12, tzinfo=timezone.utc).timestamp() / 86400 + 2440587.5
    n = round(J - 2451545 + 0.0008 + lon / 360)
    Js = n - lon / 360
    M = (357.5291 + 0.98560028 * Js) % 360
    C = 1.9148 * math.sin(M * r) + 0.02 * math.sin(2 * M * r) + 0.0003 * math.sin(3 * M * r)
    lam = (M + C + 180 + 102.9372) % 360
    Jt = 2451545 + Js + 0.0053 * math.sin(M * r) - 0.0069 * math.sin(2 * lam * r)
    dec = math.asin(math.sin(lam * r) * math.sin(23.44 * r))
    cw = (math.sin(-0.833 * r) - math.sin(lat * r) * math.sin(dec)) / (math.cos(lat * r) * math.cos(dec))
    if abs(cw) > 1:
        return None
    w = math.acos(cw) / r / 360
    local = lambda j: datetime.fromtimestamp((j - 2440587.5) * 86400)  # noqa: E731
    return local(Jt - w), local(Jt + w)


def es_noche(lat, lon, t):
    s = sol(lat, lon, t)
    if s is None:
        return False
    return t < s[0] or t > s[1]


def noches(plan, kp, tp):
    """Tramos de noche [(km0, km1)] según la hora de paso prevista y el sol en cada sitio."""
    tr = plan.track
    total = float(tr.total_km)
    paso = max(0.25, total / 600)
    out, ini = [], None
    for k in np.arange(0, total + paso / 2, paso):
        k = min(float(k), total)
        i = min(int(np.searchsorted(tr.km, k)), len(tr.km) - 1)
        t = plan.salida + timedelta(seconds=float(np.interp(k, kp, tp)))
        n = es_noche(float(tr.lat[i]), float(tr.lon[i]), t)
        if n and ini is None:
            ini = k
        if not n and ini is not None:
            out.append((ini, k))
            ini = None
    if ini is not None:
        out.append((ini, total))
    return out


def cielo(cod, dia=1):
    """Tipo de cielo según el código WMO de Open-Meteo (los mismos grupos que tiempo.js)."""
    if cod is None:
        return None, ""
    if cod == 0:
        return ("sol" if dia else "luna"), "despejado"
    if cod <= 2:
        return ("sol_nube" if dia else "luna"), "poco nuboso"
    if cod == 3:
        return "nube", "cubierto"
    if cod <= 48:
        return "niebla", "niebla"
    if cod <= 57:
        return "llovizna", "llovizna"
    if cod <= 67 or 80 <= cod <= 82:
        return "lluvia", "lluvia"
    if cod <= 77 or cod in (85, 86):
        return "nieve", "nieve"
    return "tormenta", "tormenta"


def _icono_cielo(tipo, lado=22):
    """Icono vectorial del cielo (DrawingArea de `lado` puntos) para colocarlo sobre una gráfica."""
    from matplotlib.offsetbox import DrawingArea
    from matplotlib.patches import Circle, Ellipse, Polygon, Wedge
    from matplotlib.lines import Line2D
    da = DrawingArea(lado, lado, 0, 0)
    c, u = lado / 2, lado / 22
    AMAR, NUBE, BORDE, AZUL = "#f5b800", "#e3e6ea", "#7d8691", "#2f6db3"

    def sol_(x, y, r):
        for a in range(0, 360, 45):
            ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
            da.add_artist(Line2D([x + ca * r * 1.35, x + ca * r * 1.85], [y + sa * r * 1.35, y + sa * r * 1.85], color=AMAR, lw=1.4 * u, solid_capstyle="round"))
        da.add_artist(Circle((x, y), r, fc=AMAR, ec="#d99a00", lw=0.8))

    def nube(x, y, e=1.0):
        for dx, dy, w, h in ((-4, -1, 9, 7), (2, 1, 10, 9), (6, -1.5, 8, 6.5), (0, -2.5, 14, 5.5)):
            da.add_artist(Ellipse((x + dx * u * e, y + dy * u * e), w * u * e, h * u * e, fc=NUBE, ec=BORDE, lw=0.7))
        da.add_artist(Ellipse((x, y - 2.5 * u * e), 13 * u * e, 5 * u * e, fc=NUBE, ec="none"))
    if tipo == "sol":
        sol_(c, c, 5 * u)
    elif tipo == "luna":
        da.add_artist(Wedge((c, c), 7 * u, 0, 360, fc="#c9cdd8", ec="#7d8691", lw=0.8))
        da.add_artist(Circle((c + 3.5 * u, c + 2.5 * u), 6 * u, fc="white", ec="none"))
    elif tipo == "sol_nube":
        sol_(c - 3 * u, c + 3 * u, 4 * u)
        nube(c + 2 * u, c - 3 * u, 0.85)
    elif tipo == "nube":
        nube(c, c)
    elif tipo == "niebla":
        for i, y in enumerate((c + 5 * u, c, c - 5 * u)):
            da.add_artist(Line2D([c - 8 * u + i * u, c + 8 * u - i * u], [y, y], color=BORDE, lw=2 * u, solid_capstyle="round"))
    elif tipo in ("llovizna", "lluvia", "nieve", "tormenta"):
        nube(c, c + 3 * u)
        if tipo == "tormenta":
            da.add_artist(Polygon([(c, c - 1 * u), (c - 3 * u, c - 6 * u), (c, c - 6 * u), (c - 2 * u, c - 10 * u), (c + 3.5 * u, c - 4.5 * u), (c + 0.5 * u, c - 4.5 * u)],
                                  closed=True, fc="#f5b800", ec="#a87700", lw=0.6))
        elif tipo == "nieve":
            for x in (c - 5 * u, c, c + 5 * u):
                da.add_artist(Line2D([x], [c - 6 * u], marker=(6, 2, 0), ms=4.5 * u, color=AZUL, mew=0.9))
        else:
            n = 2 if tipo == "llovizna" else 3
            for x in np.linspace(c - 5 * u, c + 5 * u, n):
                da.add_artist(Line2D([x, x - 1.5 * u], [c - 3 * u, c - 8 * u], color=AZUL, lw=1.3 * u, solid_capstyle="round"))
    return da


def generar(proyecto, plan, ahora=None):
    """Escribe tiempo_ruta.pdf y .png en la carpeta de salida. Lanza SinPrevision si no se puede."""
    if not proyecto.seccion("horario").get("salida", True):
        raise SinPrevision("hace falta una hora de salida concreta (quita «Sin hora de salida concreta»)")
    mu, paso, kp, tp = puntos_paso(plan)
    consulta = consultar(mu, ahora)
    _dibujar(proyecto, plan, mu, paso, kp, tp, consulta)


def _dibujar(proyecto, plan, mu, paso, kp, tp, consulta):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.patheffects as pe
    import matplotlib.pyplot as plt
    from matplotlib.collections import LineCollection
    from matplotlib.colors import LinearSegmentedColormap, Normalize
    from matplotlib.lines import Line2D
    from scipy.ndimage import gaussian_filter

    from . import estilo as E
    from .teselas import a_mercator, mapa_base

    tr = plan.track
    total = float(tr.total_km)
    con = [m for m in mu if not m.get("sin_datos")]
    K = np.array([m["km"] for m in con])
    g = lambda k: np.array([m[k] for m in con], dtype=float)  # noqa: E731
    tramos = con[:-1] if len(con) > 1 else con
    n = len(tramos)
    rep = {t: 100 * sum(m["tipo"] == t for m in tramos) / n for t in ("de cara", "de costado", "a favor")}

    TINTA, SUAVE, REJ = "#222222", "#6b6b6b", "#e4e4e4"
    ROJO, VERDE, AZUL, GRIS = "#c0392b", "#2e8b57", "#2f6db3", "#9a9a9a"
    plt.rcParams.update({"font.family": [E.SANS, "DejaVu Sans"], "font.size": 9, "axes.edgecolor": "#bbbbbb",
                         "axes.labelcolor": SUAVE, "xtick.color": SUAVE, "ytick.color": SUAVE,
                         "axes.spines.top": False, "axes.spines.right": False})
    fig = plt.figure(figsize=(8.27, 11.69))
    gs = fig.add_gridspec(6, 1, height_ratios=[3.6, 1.0, 0.36, 1.0, 0.55, 0.75], hspace=0.42, left=0.085, right=0.965,
                          top=0.862, bottom=0.07)
    axm = fig.add_subplot(gs[0])
    axs = [fig.add_subplot(gs[1])]
    axs += [fig.add_subplot(gs[i], sharex=axs[0]) for i in range(2, 6)]
    for a in axs[:-1]:
        a.tick_params(labelbottom=False)
    coma = lambda v, d=0: f"{v:.{d}f}".replace(".", ",")  # noqa: E731
    nombre = proyecto.cfg.get("nombre") or "Ruta"
    varios_dias = plan.llegada_final.date() != plan.salida.date()
    fig.text(0.085, 0.968, "Tiempo previsto a tu paso", fontsize=19, weight="bold", color=TINTA)
    fig.text(0.085, 0.948, f"{nombre} · salida {plan.salida:%d/%m/%Y %H:%M} · llegada prevista "
             + (f"{plan.llegada_final:%d/%m/%Y %H:%M}" if varios_dias else f"{plan.llegada_final:%H:%M}"), fontsize=10.5, color=SUAVE)
    res = (f"Temperatura {coma(np.nanmin(g('T')))}–{coma(np.nanmax(g('T')))} °C (sensación {coma(np.nanmin(g('sens')))}–{coma(np.nanmax(g('sens')))})   ·   "
           f"Lluvia: máx. {coma(np.nanmax(g('pp')))} %, {coma(np.nansum([m['mm'] for m in tramos]), 1)} mm en ruta\n"
           f"Viento: de cara el {coma(rep['de cara'])} % del recorrido, de costado el {coma(rep['de costado'])} %, "
           f"a favor el {coma(rep['a favor'])} %   ·   rachas hasta {coma(np.nanmax(g('rachas')))} km/h")
    fig.text(0.085, 0.913, res, fontsize=9.5, color=TINTA, va="center", linespacing=1.5)
    avisos = []
    dias = (mu[0]["t"] - consulta).total_seconds() / 86400
    if dias > 3:
        avisos.append(f"Previsión a {coma(dias)} días: poco fiable; vuelve a generarla en los días previos.")
    if mu[0].get("sin_datos"):
        avisos.append(f"Sin previsión hasta el km {coma(con[0]['km'])} (horas ya pasadas).")
    if mu[-1].get("sin_datos"):
        avisos.append(f"Sin previsión desde el km {coma(con[-1]['km'])} (más allá de {DIAS} días).")
    if avisos:
        fig.text(0.085, 0.886, "  ".join(avisos), fontsize=8.5, color=ROJO, va="center")

    a = axs[0]
    a.plot(K, g("T"), color=TINTA, lw=2, label="Temperatura")
    a.plot(K, g("sens"), color=TINTA, lw=1.5, ls=(0, (4, 3)), label="Sensación térmica")
    a.set_ylabel("°C")
    a.legend(loc="lower right", frameon=False, ncol=2, fontsize=8.5)
    # iconos del cielo (4.10) de izquierda a derecha, sobre la gráfica: como mucho 10, repartidos por la ruta
    from matplotlib.offsetbox import AnnotationBbox
    lo, hi = np.nanmin(np.r_[g("T"), g("sens")]), np.nanmax(np.r_[g("T"), g("sens")])
    a.set_ylim(lo - max(4, (hi - lo) * 0.6), hi + max(4, (hi - lo) * 0.9))
    nic = min(10, len(con))
    for j in range(nic):
        m_ = con[round(j * (len(con) - 1) / max(nic - 1, 1))]
        tipo, _ = cielo(m_.get("cod"), m_.get("dia", 1))
        if tipo:      # dentro de la gráfica, sin pisar los ejes
            xk = min(max(m_["km"], total * 0.03), total * 0.97)
            a.add_artist(AnnotationBbox(_icono_cielo(tipo, 20), (xk, 0.8), xycoords=("data", "axes fraction"), frameon=False, pad=0, zorder=5))
    # de noche (4.10): sombreado en todas las gráficas
    ns = noches(plan, kp, tp)
    for ax_ in axs:
        for k0, k1 in ns:
            ax_.axvspan(k0, k1, color="#1f2a44", alpha=0.09, lw=0, zorder=0)
    if ns:
        a.text(0, 1.02, "sombreado: de noche", transform=a.transAxes, ha="left", va="bottom", fontsize=8, color="#1f2a44")
    a.text(K[-1], g("T")[-1], f"  {g('T')[-1]:.0f}°", va="center", fontsize=8.5, color=TINTA)
    # horas de paso arriba (cada hora; en rutas largas, más espaciadas)
    duracion = (plan.llegada_final - plan.salida).total_seconds() / 3600
    cada = 1 if duracion <= 14 else 3 if duracion <= 40 else 6
    horas, t0 = [], plan.salida.replace(minute=0, second=0, microsecond=0) + timedelta(hours=1)
    while t0 <= plan.llegada_final:
        if t0.hour % cada == 0:
            horas.append(t0)
        t0 += timedelta(hours=1)
    kh = [float(np.interp((t - plan.salida).total_seconds(), tp, kp)) for t in horas]
    sec = a.secondary_xaxis("top")
    sec.set_xticks(kh, [f"{t:%H:%M}" if not varios_dias or t.hour else f"{t:%d/%m}" for t in horas])
    sec.tick_params(colors=TINTA, labelsize=8.5 if len(horas) < 16 else 7, length=3)
    sec.set_xlabel("hora de paso", color=SUAVE, fontsize=8)

    a = axs[1]
    a.set_ylim(-1, 1)
    a.set_yticks([])
    a.spines["left"].set_visible(False)
    salto = max(1, len(con) // 30)
    escala = total / 100
    for m in con[::salto]:
        rel = math.radians(m["wd"] % 360)
        dx, dy = math.sin(rel + math.pi), math.cos(rel + math.pi)     # hacia dónde va el aire, con el norte arriba (4.10)
        L = 0.55 + 0.45 * min(m["v"] / 15, 1)
        a.annotate("", xy=(m["km"] + dx * 0.9 * L * escala, dy * 0.8 * L), xytext=(m["km"] - dx * 0.9 * L * escala, -dy * 0.8 * L),
                   arrowprops=dict(arrowstyle="-|>", color=ROJO if m["tipo"] == "de cara" else VERDE if m["tipo"] == "a favor" else GRIS,
                                   lw=1.2, mutation_scale=8))
    a.set_title("Dirección del viento (hacia dónde sopla, con el norte arriba ↑ como en el mapa; el color, según la marcha; más larga, más viento)", loc="left", fontsize=9, color=SUAVE)

    a = axs[2]
    c = g("cara")
    w = paso * 0.8
    a.bar(K[:-1] + paso / 2, c[:-1], width=w, color=[ROJO if x > 0 else VERDE for x in c[:-1]], edgecolor="white", linewidth=0.5)
    a.axhline(0, color="#888888", lw=1)
    a.set_ylabel("km/h")
    lim = max(np.nanmax(np.abs(c)), 5) * 1.3
    a.set_ylim(-lim, lim)
    a.text(0.005, 0.95, "▲ de cara", transform=a.transAxes, color=ROJO, fontsize=8.5, va="top", weight="bold")
    a.text(0.005, 0.05, "▼ a favor", transform=a.transAxes, color=VERDE, fontsize=8.5, va="bottom", weight="bold")
    a.set_title("Viento respecto a la marcha (componente de cara o a favor)", loc="left", fontsize=9, color=SUAVE)

    a = axs[3]
    if np.nanmax(g("pp")) < 5:
        # más visual (4.10): el cielo que más se repite y el texto en un recuadro verde claro
        from matplotlib.offsetbox import AnnotationBbox
        tipos = [cielo(m_.get("cod"), m_.get("dia", 1))[0] for m_ in con]
        tipos = [t for t in tipos if t] or ["sol"]
        a.add_artist(AnnotationBbox(_icono_cielo(max(set(tipos), key=tipos.count), 30), (0.5, 0.5), xycoords="axes fraction",
                                    xybox=(-120, 0), boxcoords="offset points", frameon=False, zorder=6))
        a.text(0.5, 0.5, "Sin lluvia prevista en todo el recorrido", transform=a.transAxes, ha="center", va="center", fontsize=12,
               weight="bold", color="#1e6b45", zorder=5,
               bbox=dict(boxstyle="round,pad=0.7", fc="#e8f5ee", ec="#9fd3b8", lw=1))
    a.bar(K[:-1] + paso / 2, g("pp")[:-1], width=w, color=AZUL, edgecolor="white", linewidth=0.5)
    a.set_ylim(0, 100)
    a.set_yticks([0, 50, 100])
    a.set_ylabel("%")
    a.set_title("Probabilidad de lluvia", loc="left", fontsize=9, color=SUAVE)

    a = axs[4]
    ele = np.asarray(tr.ele, dtype=float)
    a.fill_between(tr.km, ele, ele.min() - 50, color="#d9d4c7", lw=0)
    a.plot(tr.km, ele, color="#7a6f55", lw=1)
    a.set_ylim(ele.min() - 50, ele.max() + 60)
    a.set_ylabel("m")
    a.set_xlabel("km")
    a.set_title("Perfil", loc="left", fontsize=9, color=SUAVE)
    for a in axs:
        a.set_xlim(0, total)
        if a is not axs[1]:
            a.grid(axis="y", color=REJ, lw=0.8)
            a.set_axisbelow(True)

    # ---------- mapa
    fig.canvas.draw()
    bb = axm.get_window_extent()
    asp = bb.height / bb.width
    X, Y = a_mercator(np.asarray(tr.lon), np.asarray(tr.lat))
    X, Y = np.asarray(X, dtype=float), np.asarray(Y, dtype=float)
    cx, cy = (X.min() + X.max()) / 2, (Y.min() + Y.max()) / 2
    w_, h_ = (X.max() - X.min()) * 1.12 + 1, (Y.max() - Y.min()) * 1.12 + 1
    if h_ / w_ < asp:
        h_ = w_ * asp
    else:
        w_ = h_ / asp
    x0, x1, y0, y1 = cx - w_ / 2, cx + w_ / 2, cy - h_ / 2, cy + h_ / 2
    z = int(max(7, min(12, round(math.log2(40075016 * 5.2 / w_)))))   # unas 2–3 teselas de ancho por cada 256 px
    fondo = ""
    for capa, texto in (("ign_mtn", "Mapa: MTN, © IGN (CC BY 4.0)"), ("topo", "Mapa: © OpenStreetMap, OpenTopoMap (CC BY-SA)")):
        try:
            base = mapa_base(x0, y0, x1, y1, z, capa)
            axm.imshow(base, extent=(x0, x1, y0, y1), zorder=0)
            axm.add_patch(plt.Rectangle((x0, y0), w_, h_, fc="white", alpha=0.45, zorder=1))
            fondo = texto
            break
        except Exception:
            continue
    axm.set_xlim(x0, x1)
    axm.set_ylim(y0, y1)
    axm.set_xticks([])
    axm.set_yticks([])
    for sp in axm.spines.values():
        sp.set_visible(True)
        sp.set_color("#999999")
    # campo de viento: componentes hacia dónde va el aire, interpoladas (inverso de la distancia) desde los puntos de paso
    PX, PY = a_mercator(np.array([m["lon"] for m in con]), np.array([m["lat"] for m in con]))
    U = np.array([-m["v"] * math.sin(math.radians(m["wd"])) for m in con])
    V = np.array([-m["v"] * math.cos(math.radians(m["wd"])) for m in con])
    gx, gy = np.linspace(x0, x1, 90), np.linspace(y0, y1, max(20, int(90 * asp)))
    GX, GY = np.meshgrid(gx, gy)
    d2 = (GX[..., None] - np.asarray(PX)) ** 2 + (GY[..., None] - np.asarray(PY)) ** 2 + (w_ / 200) ** 2
    wgt = 1 / d2 ** 1.2
    GU, GV = gaussian_filter((wgt * U).sum(-1) / wgt.sum(-1), 2), gaussian_filter((wgt * V).sum(-1) / wgt.sum(-1), 2)
    vel = np.hypot(GU, GV)
    tope = max(15, float(vel.max()))
    cmap = LinearSegmentedColormap.from_list("viento", ["#9ecae1", "#3a7dbf", "#173f78"])
    # 4.10: flechas en una rejilla (antes, líneas de corriente, que se confundían con las curvas de nivel): cada flecha va
    # hacia donde sopla el aire, más larga y más oscura cuanto más fuerte
    if vel.max() > 0.2:
        nx_ = 11
        sx = max(1, len(gx) // nx_)
        sl = (slice(sx // 2, None, sx), slice(sx // 2, None, sx))
        q = axm.quiver(GX[sl], GY[sl], GU[sl], GV[sl], vel[sl], cmap=cmap, norm=Normalize(-tope * 0.6, tope), scale=tope * 9,
                       scale_units="width", width=0.006, headwidth=4, headlength=4.5, headaxislength=4, alpha=0.9,
                       edgecolor="white", linewidth=0.6, zorder=2)
        axm.quiverkey(q, 0.86, 0.035, 10, "10 km/h", labelpos="E", coordinates="axes", color="#3a7dbf", fontproperties={"size": 7.5},
                      zorder=7)
    # track: borde oscuro y color según el viento respecto a la marcha en cada tramo
    segs = np.stack([np.c_[X[:-1], Y[:-1]], np.c_[X[1:], Y[1:]]], axis=1)
    idx = np.clip(np.searchsorted(K, np.asarray(tr.km[:-1]), side="right") - 1, 0, len(con) - 1)
    COLT = {"de cara": ROJO, "a favor": VERDE, "de costado": GRIS}
    cols = [COLT[con[i]["tipo"]] if tr.km[k] <= K[-1] else "#cccccc" for k, i in enumerate(idx)]
    axm.add_collection(LineCollection(segs, colors="#222222", linewidths=5.5, capstyle="round", zorder=3))
    axm.add_collection(LineCollection(segs, colors=cols, linewidths=3.6, capstyle="round", zorder=4))
    from .flechas import dibujar as flechas_sentido      # 4.10: sentido de la marcha
    flechas_sentido(axm, X, Y, tr.km, largo=10, lw=2, z=4.5)
    halo = [pe.withStroke(linewidth=2.5, foreground="white")]
    pendientes = []             # rótulos del mapa: se colocan al final, cuando se sabe qué sitio ocupa cada cosa

    def rotulo(i, k, texto, **estilo):
        """Anota un rótulo del mapa con la temperatura y el cielo a esa hora (4.24): «10:45 12° ☀»."""
        m_ = con[int(np.argmin(np.abs(K - k)))]
        if m_.get("T") is not None and np.isfinite(m_["T"]):
            texto += f" {round(m_['T'])}°"
        pendientes.append((i, texto, cielo(m_.get("cod"), m_.get("dia", 1))[0], estilo))

    def colocar(ocupado):
        """Pone cada rótulo junto a su punto, donde no pise otro, la leyenda ni (si se puede) el track. En píxeles."""
        rend, px = fig.canvas.get_renderer(), fig.dpi / 72
        tr_px = axm.transData.transform(np.c_[X, Y])
        marco = axm.get_window_extent()
        icono = 13 * px
        for i, texto, tipo, estilo in pendientes:
            t = axm.text(0, 0, texto, **estilo)
            bb_ = t.get_window_extent(rend)
            t.remove()
            wt, h = bb_.width, max(bb_.height, icono)
            w = wt + (icono + 3 * px if tipo else 0)
            x, y = axm.transData.transform((X[i], Y[i]))
            mejor = None
            for sep in (6, 14, 24, 36, 50):
                e = sep * px
                for ox, oy in ((e, e * 0.4), (e, -h - e * 0.4), (-w - e, e * 0.4), (-w - e, -h - e * 0.4), (e, -h / 2), (-w - e, -h / 2),
                               (-w / 2, e), (-w / 2, -h - e)):
                    a0, b0, a1, b1 = x + ox, y + oy, x + ox + w, y + oy + h
                    if a0 < marco.x0 + 3 or a1 > marco.x1 - 3 or b0 < marco.y0 + 3 or b1 > marco.y1 - 3:
                        continue
                    coste = sep + 1000 * sum(a0 < c[2] and a1 > c[0] and b0 < c[3] and b1 > c[1] for c in ocupado)
                    dentro = (tr_px[:, 0] > a0) & (tr_px[:, 0] < a1) & (tr_px[:, 1] > b0) & (tr_px[:, 1] < b1)
                    coste += 25 * bool(dentro.any())
                    if mejor is None or coste < mejor[0]:
                        mejor = (coste, a0, b0, a1, b1, sep)
            if mejor is None:
                continue
            _, a0, b0, a1, b1, sep = mejor
            ocupado.append((a0, b0, a1, b1))
            pos = lambda xx, yy: ((xx - x) / px, (yy - y) / px)  # noqa: E731
            if sep > 14:        # lejos del punto: una línea fina los une
                axm.annotate("", (X[i], Y[i]), xytext=pos(min(max(x, a0), a1), min(max(y, b0), b1)), textcoords="offset points",
                             arrowprops=dict(arrowstyle="-", color=TINTA, lw=0.8, shrinkA=0, shrinkB=0), zorder=5.5)
            axm.annotate(texto, (X[i], Y[i]), xytext=pos(a0, (b0 + b1) / 2), textcoords="offset points", va="center_baseline",
                         zorder=6, path_effects=halo, **estilo)
            if tipo:
                axm.add_artist(AnnotationBbox(_icono_cielo(tipo, 13), (X[i], Y[i]), xybox=pos(a1 - icono / 2, (b0 + b1) / 2),
                                              boxcoords="offset points", frameon=False, pad=0, zorder=6))
    ult = None
    for t, k in zip(horas, kh):
        i = min(int(np.searchsorted(tr.km, k)), len(X) - 1)
        if ult is not None and math.hypot(X[i] - ult[0], Y[i] - ult[1]) < w_ / 25:
            continue        # horas muy juntas en el mapa: solo una
        ult = (X[i], Y[i])
        axm.plot(X[i], Y[i], "o", ms=4.5, mfc="white", mec="#222222", zorder=5)
        rotulo(i, k, f"{t:%H:%M}", fontsize=8, color=TINTA, weight="bold")
    # día y noche en el mapa (4.10): una marca donde se pone y donde sale el sol, con la hora
    for k0, k1 in ns:
        for k, txt in ((k0, "anochece"), (k1, "amanece")):
            if 0 < k < total - 0.5:
                i = min(int(np.searchsorted(tr.km, k)), len(X) - 1)
                t = plan.salida + timedelta(seconds=float(np.interp(k, kp, tp)))
                axm.plot(X[i], Y[i], marker="D", ms=7, mfc="#1f2a44" if txt == "anochece" else "#f5b800", mec="white", mew=1.2, zorder=6)
                rotulo(i, k, f"{txt} {t:%H:%M}", fontsize=7.5, color="#1f2a44", style="italic")
    axm.plot(X[0], Y[0], marker="o", ms=9, mfc=TINTA, mec="white", mew=1.5, zorder=6)
    circular = math.hypot(X[0] - X[-1], Y[0] - Y[-1]) < w_ / 40
    rotulo(0, 0, "Salida y final" if circular else "Salida", fontsize=8.5, color=TINTA, weight="bold")
    if not circular:
        axm.plot(X[-1], Y[-1], marker="s", ms=8, mfc=TINTA, mec="white", mew=1.5, zorder=6)
        if len(con) == len(mu):
            rotulo(len(X) - 1, total, "Final", fontsize=8.5, color=TINTA, weight="bold")
        else:                   # más allá de la previsión: sin tiempo
            pendientes.append((len(X) - 1, "Final", None, dict(fontsize=8.5, color=TINTA, weight="bold")))
    axm.annotate("N", xy=(0.965, 0.93), xytext=(0.965, 0.80), xycoords="axes fraction", ha="center", fontsize=9,
                 weight="bold", color=TINTA, arrowprops=dict(arrowstyle="-|>", color=TINTA, lw=1.2))
    ley = [Line2D([], [], color=ROJO, lw=3.5, label="viento de cara"), Line2D([], [], color=GRIS, lw=3.5, label="de costado"),
           Line2D([], [], color=VERDE, lw=3.5, label="a favor"),
           Line2D([], [], color="#3a7dbf", lw=0, marker=r"$\rightarrow$", ms=12, label="viento a tu paso (hacia dónde sopla; más larga, más fuerte)"),
           Line2D([], [], color="white", lw=0, marker=r"$\blacktriangleright$", ms=10, mec="#222222", mew=0.8, label="sentido de la marcha")]
    # la leyenda, en la esquina de la izquierda o de abajo por la que menos pasa el track (arriba a la derecha está el norte)
    fx, fy = (X - x0) / w_, (Y - y0) / h_
    zonas = {"lower left": (fx < 0.5) & (fy < 0.24), "upper left": (fx < 0.5) & (fy > 0.76), "lower right": (fx > 0.5) & (fy < 0.3)}
    sitio = min(zonas, key=lambda q: int(zonas[q].sum()) + (5000 if zonas[q][0] or zonas[q][-1] else 0))
    leyenda = axm.legend(handles=ley, loc=sitio, fontsize=7.5, framealpha=0.9, ncol=2, borderpad=0.5,
                         bbox_to_anchor=(0, 0.07, 1, 0.93) if sitio == "lower right" else None)      # encima de la referencia del viento
    fig.canvas.draw()
    lb, mc = leyenda.get_window_extent(), axm.get_window_extent()
    colocar([(lb.x0, lb.y0, lb.x1, lb.y1), (mc.x0 + mc.width * 0.93, mc.y0 + mc.height * 0.78, mc.x1, mc.y1),
             (mc.x0 + mc.width * 0.76, mc.y0, mc.x1, mc.y0 + mc.height * 0.07)])
    axm.set_title("El viento en el recorrido", loc="left", fontsize=9, color=SUAVE)
    fig.text(0.965, 0.01, f"{ATRIBUCION}, consultada el {consulta:%d/%m/%Y %H:%M}. Un punto cada {coma(paso, 0 if paso >= 10 else 1)} km "
             "a la hora de paso prevista por VenB." + (f"  ·  {fondo}" if fondo else ""), ha="right", fontsize=7, color=SUAVE)
    nombre_f = proyecto.salida_dir / "tiempo_ruta"
    from .creditos import enlazar
    enlazar(fig, proyecto.seccion("marca"))
    fig.savefig(f"{nombre_f}.png", dpi=100)
    fig.savefig(f"{nombre_f}.pdf")
    plt.close(fig)
