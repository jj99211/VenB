"""Enlaces de los créditos: el club u organizador, VenB y las fuentes de los datos, en los documentos dibujados con
matplotlib (PDF y SVG) y en las páginas web. Los textos no cambian de sitio ni de aspecto: solo se pueden pulsar.

VenB © José A. Jiménez (https://www.vivirenbici.es). Licencia CC BY-NC-SA 4.0.
"""
import html
import re
import sys

VENB = "https://www.vivirenbici.es"
FUENTES = [      # (lo que aparece en el texto, dirección)
    (r"(?:VenB: |VenB · )?vivirenbici\.es(?![\w/])", VENB),
    (r"altimetrias\.net(?= \(| *$|:)", "https://www.altimetrias.net"),
    (r"© OpenStreetMap contributors", "https://www.openstreetmap.org/copyright"),
    (r"(?:© )?OpenTopoMap", "https://opentopomap.org"),
    (r"© Instituto Geográfico Nacional de España|© IGN España", "https://www.ign.es"),
    (r"scne\.es", "https://www.scne.es"),
    (r"Open-Meteo\.com", "https://open-meteo.com"),
    (r"OpenTopoData", "https://www.opentopodata.org"),
    (r"Wikidata", "https://www.wikidata.org"),
]
_URL = r"https?://[^\s,;)]+[^\s,;).]"


def web_marca(marca):
    """Dirección de la web de la marca: la del club o la escrita en el texto de la marca; '' si no hay."""
    marca = marca or {}
    if marca.get("club"):
        return marca["club"].get("web") or ""
    m = re.search(_URL, marca.get("texto") or "") or re.search(_URL, marca.get("web") or "")
    return m.group(0) if m else ""


def trozos(texto, marca=None):
    """[(trozo, dirección o None)] del texto, en orden."""
    marca = marca or {}
    patrones = []
    propio = (marca.get("texto") or "").rsplit(" · VenB: ", 1)[0].strip()
    web = web_marca(marca)
    if propio and web and marca.get("club"):       # «Club» o «Club - web»: solo donde se firma, junto a VenB
        patrones.append((re.escape(propio) + r"(?= · VenB: )", web))
    patrones += [(_URL, None)] + FUENTES
    sal, i = [], 0
    while i < len(texto):
        hallados = [(m.start(), n, m, url) for n, (p, url) in enumerate(patrones) for m in [re.compile(p).search(texto, i)] if m]
        if not hallados:
            break
        ini, _, m, url = min(hallados, key=lambda h: h[:2])
        if ini > i:
            sal.append((texto[i:ini], None))
        sal.append((m.group(0), url or m.group(0)))
        i = m.end()
    if i < len(texto):
        sal.append((texto[i:], None))
    return sal


def en_html(texto, marca=None):
    """El texto como HTML, con sus enlaces."""
    return "".join(f'<a href="{html.escape(u)}" target="_blank" rel="noopener">{html.escape(t)}</a>' if u else html.escape(t)
                   for t, u in trozos(texto, marca))


def _enlace_imagen(fig, im):
    """Enlace sobre una imagen en el PDF: matplotlib solo lo pone en los textos (en el SVG, también en las imágenes)."""
    from matplotlib.artist import Artist

    class Zona(Artist):
        def draw(self, renderer):
            try:
                from matplotlib.backends.backend_pdf import _get_link_annotation
                fichero = getattr(renderer, "file", None)
                if fichero is None or not hasattr(fichero, "_annotations"):
                    return
                gc = renderer.new_gc()
                gc.set_url(im.get_url())
                c = im.get_window_extent(renderer)
                fichero._annotations[-1][1].append(_get_link_annotation(gc, c.x0, c.y0, c.width, c.height))
                gc.restore()
            except Exception as ex:     # otra versión de matplotlib: el logotipo se queda sin enlace
                print(f"  aviso: logotipo sin enlace ({ex})", file=sys.stderr)
    fig.add_artist(Zona())


def enlazar(fig, marca=None):
    """Pone los enlaces en los textos de crédito de la figura, justo antes de guardarla. Cada texto con enlaces se parte
    en trozos colocados en el mismo sitio. Si algo falla, el texto se queda como estaba."""
    from matplotlib.image import AxesImage
    from matplotlib.text import Text
    for im in fig.findobj(AxesImage):
        if im.get_url():
            _enlace_imagen(fig, im)
    r = fig.canvas.get_renderer()
    for t in fig.findobj(lambda a: type(a) is Text):
        s = t.get_text()
        if not s or "\n" in s or "$" in s or not t.get_visible() or t.get_rotation() % 360:
            continue
        partes = trozos(s, marca)
        if not any(u for _, u in partes):
            continue
        nuevos = []
        try:
            if len(partes) == 1:
                t.set_url(partes[0][1])
                continue
            fp = t.get_fontproperties()
            medir = lambda x: r.get_text_width_height_descent(x, fp, False)
            caja = t.get_window_extent(renderer=r)
            base = caja.y0 + max(medir(s)[2], medir("lp")[2])
            inv = t.get_transform().inverted()
            hecho = ""
            for trozo, url in partes:
                x = caja.x0 + (medir(hecho + "|")[0] - medir("|")[0] if hecho else 0)
                n = Text(*inv.transform((x, base)), trozo)
                n.update_from(t)
                n.set(ha="left", va="baseline", transform=t.get_transform(), zorder=t.get_zorder(), url=url)
                (t.axes or fig).add_artist(n)
                n.set_clip_on(t.get_clip_on())
                nuevos.append(n)
                hecho += trozo
            t.set_visible(False)
        except Exception as ex:
            for n in nuevos:
                n.remove()
            print(f"  aviso: crédito sin enlace ({ex})", file=sys.stderr)
