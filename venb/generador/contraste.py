"""Contraste del logotipo y de los textos de la ficha «versión club» con el color de fondo elegido: con un fondo claro
(blanco, amarillo pálido), el logotipo va en color y los textos en oscuro.

VenB © José A. Jiménez (https://www.vivirenbici.es). Licencia CC BY-NC-SA 4.0.
"""
import numpy as np

CLARO = 0.5             # luminancia a partir de la que un texto blanco ya no se lee sobre el fondo (contraste < 1,9)
OSCURO = "#1c1c1c"      # tinta de los textos y del logotipo monocromo sobre fondo claro


def luminancia(rgb):
    """Luminancia relativa (WCAG, de 0 a 1) de un color o de una matriz de colores con componentes de 0 a 1."""
    c = np.asarray(rgb, dtype=float)[..., :3]
    lin = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    return lin @ np.array([0.2126, 0.7152, 0.0722])


def _rgb(color):
    c = str(color).lstrip("#")
    return [int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)] if isinstance(color, str) else color


def fondo_claro(color):
    return float(luminancia(_rgb(color))) > CLARO


def se_ve(im, color):
    """¿Se distingue el logotipo `im` (RGBA) sobre ese fondo? Al menos la mitad de lo visible, con contraste 2:1."""
    a = np.asarray(im.convert("RGBA"), dtype=float) / 255
    v = a[a[..., 3] > 0.5]
    if not len(v):
        return True
    l, f = luminancia(v), float(luminancia(_rgb(color)))
    return float(np.mean((np.maximum(l, f) + 0.05) / (np.minimum(l, f) + 0.05) >= 2)) >= 0.5


def oscurecer(blanco):
    """La versión monocroma blanca de un logotipo, en oscuro."""
    from PIL import Image
    a = np.array(blanco.convert("RGBA"))
    a[..., :3] = [int(OSCURO[i:i + 2], 16) for i in (1, 3, 5)]
    return Image.fromarray(a, "RGBA")


def modo_logo(im_color, color):
    """Cómo va el logotipo sobre un fondo claro: 'color' o, si en color no se distingue, 'oscuro'."""
    return "color" if se_ve(im_color, color) else "oscuro"
