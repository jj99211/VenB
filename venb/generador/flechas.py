"""Flechas del sentido de la marcha sobre el track en los mapas de matplotlib (4.10): infografía, mapas ilustrados y
mapa del documento del tiempo. La ficha club tiene las suyas, al lado del track (ficha_club._mapa).

Van sobre el propio track, repartidas por la ruta (más en rutas largas), orientadas según el track en un tramo corto y
calculadas en coordenadas de pantalla, para que sirvan con cualquier eje (invertido o no). Blancas con borde oscuro, como
las de la página interactiva y VenB móvil.
"""
import numpy as np
import matplotlib.patheffects as pe


def dibujar(ax, TX, TY, km, n=None, largo=11, lw=2.2, z=6, color="white", borde="#222222", visibles=None):
    """Llamar con los límites del eje ya fijados. Dibuja `n` flechas (por defecto, una cada ~1/8 de la ruta; de 6 a 14) sobre el track (TX, TY) en `ax`.
    largo: medio largo de la flecha en puntos; visibles: máscara booleana de los puntos que se ven (otros se saltan)."""
    TX, TY, km = np.asarray(TX, float), np.asarray(TY, float), np.asarray(km, float)
    if len(TX) < 3 or km[-1] <= 0:
        return
    if n is None:
        n = int(min(14, max(6, km[-1] / 25)))
    ventana = km[-1] * 0.012
    tr = ax.transData
    for k in range(1, n + 1):
        f = k / (n + 1)
        i = int(np.searchsorted(km, km[-1] * f))
        i = min(max(i, 1), len(km) - 2)
        a = int(np.searchsorted(km, km[i] - ventana))
        b = min(int(np.searchsorted(km, km[i] + ventana)), len(km) - 1)
        if b <= a or (visibles is not None and not (visibles[a] and visibles[i] and visibles[b])):
            continue
        p, q = tr.transform((TX[a], TY[a])), tr.transform((TX[b], TY[b]))
        d = q - p
        nrm = float(np.hypot(*d))
        if nrm < 1e-6:
            continue
        ux, uy = d / nrm
        # la cola, `2·largo` puntos por detrás de la punta, en la dirección de la marcha en la pantalla
        ax.annotate("", xy=(TX[i], TY[i]), xytext=(-ux * largo * 2, -uy * largo * 2),
                    textcoords="offset points",
                    arrowprops=dict(arrowstyle=f"-|>,head_length={0.5 * largo / 11:.2f},head_width={0.32 * largo / 11:.2f}",
                                    color=color, lw=lw, shrinkA=0, shrinkB=0,
                                    path_effects=[pe.withStroke(linewidth=lw + 2.6, foreground=borde)]),
                    zorder=z, annotation_clip=True)
