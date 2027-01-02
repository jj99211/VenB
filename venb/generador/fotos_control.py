"""Fotos de los puntos de control de una Super Randonnée (4.38): en una SR el ciclista se hace una foto en cada control, con
un encuadre como el de la muestra que publica el organizador. Aquí se sacan esas muestras, con su texto, de la página web de
la prueba, de un PDF o de la hoja de cálculo, y se emparejan con los controles del plan.

Cada fuente se convierte en una secuencia de textos e imágenes en orden de lectura; un título («Control 3», «Punto de
control nº 3», «3- KM98: …») abre un control. Unos organizadores ponen la foto debajo del título y otros encima: se prueban
las dos formas y se queda la que deja más controles con foto.
"""
import io
import os
import re
import unicodedata
from difflib import SequenceMatcher
from html.parser import HTMLParser

LADO = 1200             # px del lado mayor: nítida en el móvil a pantalla completa, unos 150 KB
MAX_FOTOS = 60
MAX_DESCARGA = 25 * 1024 ** 2
MIN_PX = 150            # más pequeñas: iconos y logotipos

_TITULO = re.compile(r'^\W*(?:puntos?\s+de\s+)?control\s*(?:n\s*[.ºo°]*\s*)?[:.]?\s*(\d{1,2})\b\s*[-–—.:,)]*\s*(.*)$', re.I | re.S)
_NUMERO = re.compile(r'^\s*(\d{1,2})\s*[.,]?\s*[-–—.)]+\s*(?=\D)(.*\S)\s*$', re.S)
_KM = re.compile(r'\b(?:km|pk)\.?\s*:?\s*(\d+(?:[.,]\d+)?|O\b)', re.I)


class ErrorFotos(Exception):
    pass


def _limpio(t):
    return ' '.join(str(t or '').replace('\xa0', ' ').split())


def _titulo(t, sueltos=True):
    m = _TITULO.match(t) or (_NUMERO.match(t) if sueltos else None)
    return (int(m.group(1)), _limpio(m.group(2))) if m else None


def _km(texto):
    m = _KM.search(texto)
    return None if not m else 0.0 if m.group(1).upper() == 'O' else float(m.group(1).replace(',', '.'))


# ------------------------------------------------------------------ secuencia → controles

def _agrupar(sec, debajo):
    """Controles con sus fotos: [{'n', 'texto', 'fotos': [ref]}]. `debajo`: la foto va después del título."""
    sale, actual, sueltas, cerrado = [], None, [], False
    for tipo, x in sec:
        if tipo == 'img':
            if debajo:
                if actual is not None and not cerrado:
                    actual['fotos'].append(x)
            else:
                sueltas.append(x)
            continue
        t = _titulo(x)
        if t:
            actual, cerrado = {'n': t[0], 'texto': t[1], 'fotos': [] if debajo else sueltas[-2:]}, False
            sueltas = []
            sale.append(actual)
        elif actual is not None:
            if debajo and actual['fotos']:
                cerrado = True              # texto después de la foto: lo que siga ya no es de este control
            elif debajo and len(actual['texto']) < 200:
                actual['texto'] = _limpio(actual['texto'] + ' ' + x)
            else:
                sueltas = []
    return sale


def _controles(sec):
    """El mejor reparto de las fotos. Solo valen los títulos numerados en orden (una lista cualquiera del texto no lo está)."""
    def nota(cs):
        return sum(1 for c in cs if c['fotos'])
    mejor = max((_agrupar(sec, True), _agrupar(sec, False)), key=nota)
    sale, n = [], -1
    for c in mejor:
        if c['fotos'] and c['n'] > n:
            n = c['n']
            sale.append({'n': n, 'texto': c['texto'][:300], 'km': _km(c['texto']), 'fotos': c['fotos'][:2]})
    return sale[:MAX_FOTOS]


# ------------------------------------------------------------------ lectura de cada formato

class _Pagina(HTMLParser):
    """Textos (un elemento por bloque) e imágenes de una página, en orden."""
    BLOQUE = {'p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'ul', 'ol', 'br', 'td', 'tr', 'table', 'section', 'article',
              'header', 'footer', 'figure', 'figcaption', 'blockquote', 'nav', 'main'}
    MUDO = {'script', 'style', 'noscript', 'template'}

    def __init__(self):
        super().__init__()
        self.sec, self.t, self.mudo, self.enlace = [], [], 0, None

    def _corta(self):
        t = _limpio(''.join(self.t))
        self.t = []
        if t:
            self.sec.append(('txt', t))

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in self.MUDO:
            self.mudo += 1
        elif tag in self.BLOQUE:
            self._corta()
        elif tag == 'a':
            self.enlace = a.get('href')
        elif tag == 'img' and not self.mudo:
            self._corta()
            fuente = a.get('data-src') or a.get('data-lazy-src') or a.get('data-orig-file') or a.get('src') or ''
            grande = self.enlace if re.search(r'\.(jpe?g|png|webp)(\?|$)', self.enlace or '', re.I) else None
            if fuente and not fuente.startswith('data:'):
                self.sec.append(('img', (grande, fuente)))

    def handle_endtag(self, tag):
        if tag in self.MUDO:
            self.mudo = max(0, self.mudo - 1)
        elif tag in self.BLOQUE:
            self._corta()
        elif tag == 'a':
            self.enlace = None

    def handle_data(self, d):
        if not self.mudo:
            self.t.append(d)


def _descargar(url, maximo=MAX_DESCARGA):
    import urllib.parse
    import urllib.request
    p = urllib.parse.urlsplit(url)
    if p.scheme not in ('http', 'https') or not p.hostname:
        raise ErrorFotos('La dirección debe empezar por https:// o http://.')
    url = urllib.parse.urlunsplit((p.scheme, p.netloc.encode('idna').decode(), urllib.parse.quote(p.path, safe='/%:@!$&\'()*+,;=~-._'),
                                   urllib.parse.quote(p.query, safe='/%:@!$&\'()*+,;=?~-._'), ''))
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (VenB)'}), timeout=25) as r:
        datos = r.read(maximo + 1)
        if len(datos) > maximo:
            raise ErrorFotos('El archivo es demasiado grande.')
        return datos, (r.headers.get_content_type() or ''), r.headers.get_content_charset(), r.url


def _de_html(texto, base):
    from concurrent.futures import ThreadPoolExecutor
    from urllib.parse import urljoin
    p = _Pagina()
    p.feed(texto)
    p._corta()
    cs = _controles(p.sec)

    def baja(ref):
        for u in ref:
            if u:
                try:
                    return _jpeg(_descargar(urljoin(base, u))[0])
                except Exception:
                    continue
        return None
    with ThreadPoolExecutor(4) as ex:       # pocas a la vez: es la web de un club
        for c, fs in [(c, [ex.submit(baja, r) for r in c['fotos']]) for c in cs]:
            c['fotos'] = [x for x in (f.result() for f in fs) if x]
    return [c for c in cs if c['fotos']]


def _de_pdf(ruta):
    import pdfplumber
    with pdfplumber.open(ruta) as pdf:
        paginas = []
        for q in pdf.pages[:80]:
            lineas = [(l['top'], 'txt', _limpio(l['text'])) for l in q.extract_text_lines()]
            fotos = [(m['top'], 'img', (q.page_number - 1, (max(0, m['x0']), max(0, m['top']), min(q.width, m['x1']), min(q.height, m['bottom']))))
                     for m in q.images if min(m['width'], m['height']) > 70 and min(m['srcsize']) >= MIN_PX]
            paginas.append(lineas + fotos)
        # lo que se repite en casi todas las páginas (cabecera, pie) no es texto de ningún control
        veces = {}
        for pg in paginas:
            for t in {x for _, k, x in pg if k == 'txt'}:
                veces[t] = veces.get(t, 0) + 1
        sec = []
        for pg in paginas:
            for _, k, x in sorted(pg, key=lambda z: (z[0], z[1])):
                if k == 'img' or not (veces[x] > 2 or re.fullmatch(r'[-–\s]*\d+[-–\s]*', x)):
                    sec.append((k, x))
        cs = _controles(sec)
        for c in cs:
            sale = []
            for pag, caja in c['fotos']:
                buf = io.BytesIO()
                ppp = max(110, min(300, LADO / max(caja[2] - caja[0], caja[3] - caja[1]) * 72))
                pdf.pages[pag].crop(caja).to_image(resolution=ppp).original.convert('RGB').save(buf, 'PNG')
                sale.append(_jpeg(buf.getvalue()))
            c['fotos'] = [x for x in sale if x]
    return [c for c in cs if c['fotos']]


def _de_xlsx(ruta):
    """Fotos pegadas en una hoja: el texto de cada una es el de su celda o el de la más cercana por encima o por debajo."""
    import openpyxl
    wb = openpyxl.load_workbook(ruta, data_only=True)
    mejor = []
    for h in wb.worksheets:
        if h.sheet_state != 'visible':
            continue
        titulos = []
        for fila in h.iter_rows():
            for c in fila:
                t = _titulo(_limpio(c.value)) if isinstance(c.value, str) else None
                if t:
                    titulos.append((c.row - 1, c.column - 1, t))
        fotos = []
        for m in getattr(h, '_images', []):
            a, ext = getattr(m.anchor, '_from', None), getattr(m.anchor, 'ext', None)
            visto = min(ext.width, ext.height) / 9525 if ext is not None else min(m.width, m.height)      # px en la hoja, no los del fichero
            if a is not None and visto >= 70 and min(m.width, m.height) >= MIN_PX:
                fotos.append((a.row, a.col, m))
        if not titulos or not fotos:
            continue
        for encima in (True, False):        # el título, encima de la foto o debajo
            # cada título, con la foto más cercana de su columna: una foto de más no corre las otras
            pares = sorted((abs(tf - f), i, k) for k, (f, c, _) in enumerate(fotos) for i, (tf, tc, _) in enumerate(titulos)
                           if tc == c and (tf <= f if encima else tf >= f) and abs(tf - f) <= 30)
            cs, con_titulo, con_foto = [], set(), set()
            for _, i, k in pares:
                if i not in con_titulo and k not in con_foto:
                    con_titulo.add(i)
                    con_foto.add(k)
                    n, texto = titulos[i][2]
                    cs.append({'n': n, 'texto': texto[:300], 'km': _km(texto), 'fotos': [fotos[k][2]]})
            if len(cs) > len(mejor):
                mejor = cs
    for c in mejor:
        try:
            c['fotos'] = [x for x in (_jpeg(c['fotos'][0]._data()),) if x]
        except Exception:
            c['fotos'] = []
    return sorted((c for c in mejor if c['fotos']), key=lambda c: c['n'])


def _jpeg(datos):
    """La imagen en JPEG, derecha y como mucho de LADO px. None si es un icono."""
    from PIL import Image, ImageOps
    im = ImageOps.exif_transpose(Image.open(io.BytesIO(datos)))
    if min(im.size) < MIN_PX:
        return None
    im = im.convert('RGB')
    im.thumbnail((LADO, LADO), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, 'JPEG', quality=78, optimize=True)
    return buf.getvalue()


def suelta(datos, nombre):
    """Una foto subida por el usuario: {'n', 'texto', 'km', 'fotos'}. El número y el texto de partida salen del nombre del
    fichero («03 Setenil.jpg»); sin nombre útil («IMG_2031.jpg»), se escriben a mano."""
    t = _limpio(re.sub(r'[_]+', ' ', os.path.splitext(os.path.basename(nombre or ''))[0]))
    m = re.match(r'^(?:control|c)?\s*(\d{1,2})\b[\s.\-–]*(.*)$', t, re.I)
    n, texto = (int(m.group(1)), m.group(2)) if m else (None, t)
    if re.match(r'^(img|dsc|dscn|pxl|photo|foto|image|imagen|whatsapp|screenshot|captura|mvimg|p)?[\s\-]*\d{3,}', texto, re.I):
        texto = ''
    try:
        im = _jpeg(datos)
    except Exception:
        im = None
    if not im:
        raise ErrorFotos(f'«{os.path.basename(nombre or "foto")[:60]}» no es una foto JPG, PNG o WEBP de tamaño suficiente.')
    return {'n': n, 'texto': texto[:300], 'km': _km(texto), 'fotos': [im]}


def de_archivo(ruta):
    ext = os.path.splitext(ruta)[1].lower()
    if ext == '.pdf':
        return _de_pdf(ruta)
    if ext == '.xlsx':
        return _de_xlsx(ruta)
    raise ErrorFotos('Las fotos se leen de una página web, un PDF o una hoja XLSX.')


def de_web(url):
    """Fotos de la página de la prueba; si la dirección es la de un PDF o un XLSX, de ese archivo."""
    import tempfile
    import urllib.error
    url = url.strip()
    if not re.match(r'[a-z]+://', url, re.I):
        url = 'https://' + url
    try:
        datos, tipo, juego, final = _descargar(url)
    except (urllib.error.URLError, OSError, ValueError) as e:
        raise ErrorFotos(f'No se ha podido abrir la página ({getattr(e, "reason", e)}).')
    ext = '.pdf' if datos[:5] == b'%PDF-' else '.xlsx' if datos[:2] == b'PK' else None
    if ext:
        with tempfile.TemporaryDirectory(prefix='venb-fotos-') as d:
            ruta = os.path.join(d, 'fotos' + ext)
            with open(ruta, 'wb') as f:
                f.write(datos)
            return de_archivo(ruta)
    if 'html' not in tipo:
        raise ErrorFotos('Esa dirección no es una página web ni un PDF.')
    return _de_html(datos.decode(juego or 'utf-8', 'replace'), final)


# ------------------------------------------------------------------ emparejar con los controles del plan

def _palabras(t):
    t = unicodedata.normalize('NFD', str(t).lower())
    return re.sub(r'[^a-z0-9 ]+', ' ', ''.join(c for c in t if unicodedata.category(c) != 'Mn')).split()


_VACIAS = {'de', 'del', 'la', 'las', 'el', 'los', 'en', 'y', 'a', 'km', 'pk', 'control', 'foto', 'cartel', 'entrada', 'poblacion', 'pueblo'}


def parecido(nombre, texto):
    """0-1: cuántas palabras del nombre del control están (o casi) en el texto de la foto."""
    a, b = [p for p in _palabras(nombre) if p not in _VACIAS], [p for p in _palabras(texto) if p not in _VACIAS]
    if not a or not b:
        return 0.0
    return sum(max(x if (x := SequenceMatcher(None, p, q).ratio()) > .75 else 0 for q in b) for p in a) / len(a)


def emparejar(cs, controles):
    """Índice del control de cada foto (o None). controles: [(id, nombre, km)] en orden. Se respeta el orden de los dos
    (alineación): cuentan el nombre, el km y el número; así una foto de más o de menos no desplaza las demás."""
    n, m = len(cs), len(controles)
    if not n or not m:
        return [None] * n
    salto = {(c['n'] or 0) - i for i, c in enumerate(cs)}
    mismos = n == m > 1 and len(salto) == 1       # tantas fotos como controles y numeradas seguidas: van una a una

    def nota(i, j):
        c, (cid, nombre, km) = cs[i], controles[j]
        v = 2 * parecido(nombre, c['texto'])
        if c['km'] is not None and km is not None:
            d = abs(c['km'] - km)
            v += 1.5 if d <= 3 else .7 if d <= 15 else -.5      # mismo número pero otro sitio: no es ese control
        v += .8 if re.fullmatch(rf'C0*{c["n"]}', cid or '') else 0
        return v + (.6 if mismos and i == j else 0)
    M = [[0.0] * (m + 1) for _ in range(n + 1)]
    paso = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            v = nota(i - 1, j - 1)
            op = [(M[i - 1][j], 1), (M[i][j - 1], 2)] + ([(M[i - 1][j - 1] + v, 3)] if v >= .6 else [])
            M[i][j], paso[i][j] = max(op)
    sale, i, j = [None] * n, n, m
    while i and j:
        p = paso[i][j]
        if p == 3:
            i, j = i - 1, j - 1
            sale[i] = j
        elif p == 1:
            i -= 1
        else:
            j -= 1
    return sale
