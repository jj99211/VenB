"""Perfiles de club u organizador (VenB y VenB Rutas): nombre, web, texto de la marca, uno o varios logotipos,
colores y puntos por categoría de puerto (ficha «versión club»).

Cada logotipo se guarda con un tamaño estándar (sin márgenes, lado mayor LADO_LOGO px como mucho) y con una versión
monocroma blanca sobre transparente (<logo>_blanco.png) para fondos de color.

Al generar los documentos de una ruta se elige el club, y su marca va en mapas, infografías y página interactiva.
La marca de VenB (logotipo pequeño y vivirenbici.es) va siempre al lado: no se puede quitar.
Cada perfil vive en VenB-datos/planificador/clubes/<id>/ (club.json y los logotipos).
VenB © José A. Jiménez (https://www.vivirenbici.es). Licencia CC BY-NC-SA 4.0.
"""
import json
import os
import re
import secrets
import shutil
import unicodedata

import rutas

DIR = os.path.join(rutas.PERSISTE, 'planificador', 'clubes')
AQUI = os.path.dirname(os.path.abspath(__file__))
LOGO_VENB = os.path.join(AQUI, 'generador', 'recursos', 'logo_marca.png')
MARCA_VENB = 'VenB: vivirenbici.es'
EXT_LOGO = ('.png', '.jpg', '.jpeg', '.webp')
MAX_LOGOS = 4
LADO_LOGO = 1024        # lado mayor de los logotipos guardados (los menores no se amplían)
FORMATO = 2             # 2 (4.00): logotipos estándar y versión blanca; los perfiles anteriores se adaptan al abrir Ajustes
COLOR = '#d7322b'       # colores por defecto de la ficha «versión club»: fondo y acento (degradados y relleno del perfil)
ACENTO = '#f5c400'
MACIZO = 0.85           # versión blanca que llena más de esto de su silueta (un disco blanco): la ficha usa el color
CATEGORIAS_PUNTOS = ('E', '1', '2', '3')    # puertos que puntúan en la ficha: Especial y de 1.ª a 3.ª


class ErrorClub(Exception):
    pass


def _carpeta(cid):
    if not re.fullmatch(r'[a-z0-9-]{1,40}', cid or ''):
        raise KeyError(cid)
    return os.path.join(DIR, cid)


def club(cid):
    try:
        with open(os.path.join(_carpeta(cid), 'club.json'), encoding='utf-8') as f:
            c = json.load(f)
    except (OSError, ValueError, KeyError):
        return None
    c['id'] = cid
    c['logos'] = [n for n in c.get('logos', []) if os.path.exists(os.path.join(_carpeta(cid), n))]
    c.setdefault('color', COLOR)
    c.setdefault('acento', ACENTO)
    c.setdefault('puntos', {})
    c.setdefault('invertidos', [])
    # logotipos cuya versión blanca pierde el dibujo: en la ficha van en color (no se guarda: se mide al abrir)
    c['en_color'] = [n for n in c['logos'] if blanca_maciza(os.path.join(_carpeta(cid), blanco(n)))]
    c['modo_logo'] = _modos(c)
    return c


def _modos(c):
    """Cómo irá cada logotipo en la cabecera de la ficha: 'blanco', 'color' u 'oscuro' (los dos últimos, con un fondo
    claro o si en blanco se pierde el dibujo)."""
    from generador import contraste
    if not contraste.fondo_claro(c['color']):
        return {n: 'color' if n in c['en_color'] else 'blanco' for n in c['logos']}
    from PIL import Image
    modos = {}
    for n in c['logos']:
        try:
            modos[n] = contraste.modo_logo(Image.open(os.path.join(_carpeta(c['id']), n)), c['color'])
        except Exception:
            modos[n] = 'color'
    return modos


_macizas = {}


def blanca_maciza(ruta):
    """¿La versión blanca es una mancha sin dibujo? Mide qué parte de su silueta (envolvente convexa) es blanca: un
    escudo de colores en un disco queda como un disco blanco con apenas unas letras (0,94), mientras que las letras, las
    ruedas o una llave inglesa dejan huecos (0,46–0,70 en los clubes probados). Con caché por fecha del fichero."""
    try:
        clave = (ruta, os.path.getmtime(ruta))
    except OSError:
        return False
    if clave not in _macizas:
        import numpy as np
        from PIL import Image, ImageDraw
        from scipy.spatial import ConvexHull
        try:
            im = Image.open(ruta).convert('RGBA')
            m = np.asarray(im)[..., 3] > 127
            ys, xs = np.nonzero(m)
            lleno = 0.0
            if len(xs) >= 50:
                h = ConvexHull(np.c_[xs, ys])
                env = Image.new('L', im.size, 0)
                ImageDraw.Draw(env).polygon([(float(xs[i]), float(ys[i])) for i in h.vertices], fill=1)
                lleno = float(m.sum() / max(1, np.asarray(env).sum()))
        except Exception:
            lleno = 0.0
        _macizas[clave] = lleno > MACIZO
    return _macizas[clave]


def logo_ficha(cid, n):
    """Logotipo n del club para la cabecera de la ficha «versión club»: la versión blanca o, si en blanco se pierde
    el dibujo (`blanca_maciza`), el logotipo en color."""
    ruta = ruta_blanco(cid, n)
    return os.path.join(_carpeta(cid), n) if blanca_maciza(ruta) else ruta


def blanco(n):
    """Nombre de la versión blanca de un logotipo."""
    return n[:-4] + '_blanco.png'


def ruta_blanco(cid, n):
    """Versión blanca del logotipo n del club (la crea si falta)."""
    c = club(cid)
    d = _carpeta(cid)
    ruta = os.path.join(d, blanco(n))
    if not os.path.exists(ruta) and c and n in c['logos']:
        _hacer_blanco(d, n, n in c['invertidos'])
    return ruta


def lista():
    if not os.path.isdir(DIR):
        return []
    return sorted((c for c in (club(n) for n in os.listdir(DIR)) if c), key=lambda c: c['nombre'].lower())


def ruta_logo(cid, nombre):
    if nombre != os.path.basename(nombre):
        raise KeyError(nombre)
    ruta = os.path.join(_carpeta(cid), nombre)
    if not os.path.exists(ruta) and nombre.endswith('_blanco.png'):
        ruta = ruta_blanco(cid, nombre[:-len('_blanco.png')] + '.png')
    if not os.path.exists(ruta):
        raise KeyError(nombre)
    return ruta


def _id_nuevo(nombre):
    base = unicodedata.normalize('NFKD', nombre).encode('ascii', 'ignore').decode().lower()
    base = re.sub(r'[^a-z0-9]+', '-', base).strip('-')[:30] or 'club'
    return f'{base}-{secrets.token_hex(2)}'


def guardar(cid, nombre, web, texto, logos_nuevos=(), quitar=(), fondo_nuevos=False, fondo_quitar=(), fondo_restaurar=(),
            color=None, acento=None, puntos=None, invertir=()):
    """Crea (cid None) o cambia un perfil. logos_nuevos: ficheros subidos (werkzeug); quitar: nombres de logos;
    fondo_nuevos: quitar el fondo liso a los que se suben ahora; fondo_quitar / fondo_restaurar: logos ya guardados
    a los que quitar el fondo o devolver el original; color, acento: colores de la ficha «versión club» (#rrggbb);
    puntos: {categoría: puntos} de los puertos; invertir: logos cuya versión blanca se invierte (o se deja de invertir).
    Devuelve (id, avisos)."""
    from PIL import Image
    nombre = (nombre or '').strip()[:80]
    if not nombre:
        raise ErrorClub('Escribe el nombre del club u organizador.')
    web = (web or '').strip()[:200]
    if web and not re.match(r'https?://', web):
        web = 'https://' + web
    c = club(cid) if cid else None
    if cid and not c:
        raise KeyError(cid)
    cid = cid or _id_nuevo(nombre)
    d = _carpeta(cid)
    os.makedirs(d, exist_ok=True)
    logos = [n for n in (c['logos'] if c else []) if n not in quitar]
    originales = {k: v for k, v in (c.get('originales') or {}).items() if k in logos} if c else {}
    for n in quitar:
        for x in (n, (c.get('originales') or {}).get(n) if c else None, blanco(n), 'subido_' + n):
            if x and x == os.path.basename(x) and os.path.exists(os.path.join(d, x)):
                os.remove(os.path.join(d, x))
    avisos = []
    for n in fondo_quitar:
        if n in logos and n not in originales:
            if not _fondo_fuera(d, n, originales):
                avisos.append('Uno de los logotipos no tiene un fondo de color liso (o ya es transparente): se queda como estaba.')
    for n in fondo_restaurar:
        o = originales.pop(n, None)
        if o and os.path.exists(os.path.join(d, o)):
            os.replace(os.path.join(d, o), os.path.join(d, n))
    for f in logos_nuevos:
        if not f or not f.filename:
            continue
        if os.path.splitext(f.filename)[1].lower() not in EXT_LOGO:
            raise ErrorClub('Los logotipos deben ser PNG, JPG o WEBP (mejor PNG con fondo transparente).')
        if len(logos) >= MAX_LOGOS:
            raise ErrorClub(f'Como mucho {MAX_LOGOS} logotipos por club.')
        try:
            im = Image.open(f.stream)
            im.load()
        except Exception:
            raise ErrorClub(f'No se puede leer la imagen {f.filename}.')
        n = f'logo_{secrets.token_hex(3)}.png'
        im = im.convert('RGBA')
        im.save(os.path.join(d, 'subido_' + n), 'PNG', optimize=True)     # tal como se subió, por si hace falta
        _estandar(im).save(os.path.join(d, n), 'PNG', optimize=True)
        logos.append(n)
        if fondo_nuevos and not _fondo_fuera(d, n, originales):
            avisos.append(f'{f.filename}: no tiene un fondo de color liso (o ya es transparente); se ha guardado tal cual.')
    invertidos = [n for n in (c.get('invertidos') or [] if c else []) if n in logos]
    for n in invertir:
        if n in logos:
            invertidos.remove(n) if n in invertidos else invertidos.append(n)
    hechos = set()
    for n in logos:     # versión blanca: la de los logos nuevos o cambiados
        if (n not in (c['logos'] if c else []) or n in fondo_quitar or n in fondo_restaurar or n in invertir
                or not os.path.exists(os.path.join(d, blanco(n)))):
            _hacer_blanco(d, n, n in invertidos)
            hechos.add(n)
    previo = c or {}
    pts = {}
    for k in CATEGORIAS_PUNTOS:
        v = (puntos or {}).get(k) if puntos is not None else previo.get('puntos', {}).get(k)
        try:
            v = int(str(v).strip())
        except (TypeError, ValueError):
            continue
        if 0 <= v <= 999:
            pts[k] = v
    datos = {'nombre': nombre, 'web': web, 'texto': (texto or '').strip()[:120], 'logos': logos, 'originales': originales,
             'color': _color(color, previo.get('color', COLOR)), 'acento': _color(acento, previo.get('acento', ACENTO)),
             'puntos': pts, 'invertidos': invertidos, 'formato': FORMATO}
    with open(os.path.join(d, 'club.json.tmp'), 'w', encoding='utf-8') as fh:
        json.dump(datos, fh, ensure_ascii=False, indent=1)
    os.replace(os.path.join(d, 'club.json.tmp'), os.path.join(d, 'club.json'))
    for x in os.listdir(d):     # originales que ya no corresponden a ningún logo
        if (x.startswith('original_') and x not in originales.values()) or \
                (x.startswith('subido_') and x[len('subido_'):] not in logos):
            os.remove(os.path.join(d, x))
    return cid, avisos


def _color(v, defecto):
    v = (v or '').strip().lower()
    return v if re.fullmatch(r'#[0-9a-f]{6}', v) else defecto


def _recortar_margen(im):
    """Quita los márgenes transparentes (los que no lo son, como un fondo blanco, se quedan)."""
    caja = im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
    return im.crop(caja) if caja else im


def _estandar(im):
    """Logotipo sin márgenes transparentes y con el lado mayor de LADO_LOGO px como mucho (sin ampliar)."""
    from PIL import Image
    im = _recortar_margen(im.convert('RGBA'))
    if max(im.size) > LADO_LOGO:
        f = LADO_LOGO / max(im.size)
        im = im.resize((max(1, round(im.width * f)), max(1, round(im.height * f))), Image.LANCZOS)
    return im


def version_blanca(im, invertir=False):
    """Versión monocroma blanca sobre transparente de un logotipo RGBA (con el fondo ya transparente).
    Lo blanco o casi blanco del logotipo (el interior de unas ruedas, letras blancas sobre un disco de color, un fondo
    blanco que no se ha quitado) queda transparente y todo lo demás (colores y negro) pasa a blanco, para que el dibujo
    se siga leyendo sobre el color del club. Con invertir, al revés: solo lo blanco queda en blanco (para un logotipo
    blanco al que no se le ha podido quitar del todo un fondo de color). Si el logotipo es todo blanco o no tiene
    blanco, todo lo visible pasa a blanco. Un logotipo de color sin blanco dentro (un escudo morado y amarillo) se separa
    por tonos: lo oscuro a blanco y lo claro transparente (o al revés, con invertir)."""
    import numpy as np
    from PIL import Image
    a = np.asarray(im.convert('RGBA'), dtype=np.float32)
    alfa = a[..., 3] / 255
    rgb = a[..., :3]
    lum = rgb @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    sat = rgb.max(axis=2) - rgb.min(axis=2)
    # «blancura» de cada píxel: 1 en el blanco, 0 en lo oscuro o de color (con transición suave para el antialias)
    blancura = np.clip((lum - 200) / 35, 0, 1) * np.clip((60 - sat) / 30, 0, 1)
    vis = alfa > 0.5
    opaco = np.ones_like(alfa)
    if vis.sum() > 50:
        from scipy import ndimage
        blanco_px = vis & (blancura > 0.5)
        frac = float(blanco_px.sum() / vis.sum())
        # blanco dentro del dibujo (no unido al borde de la imagen, que sería un fondo blanco sin quitar)
        etiq, _ = ndimage.label(blanco_px)
        en_borde = np.unique(np.concatenate([etiq[0], etiq[-1], etiq[:, 0], etiq[:, -1]]))
        interior = blanco_px & ~np.isin(etiq, en_borde[en_borde > 0])
        color = vis & ~blanco_px
        dos_tonos = None
        if color.sum() > 50 and interior.sum() < 0.03 * color.sum():
            # sin blanco dentro (un escudo morado y amarillo): lo oscuro a blanco y lo claro transparente, si hay dos
            # tonos bien separados (umbral de Otsu sobre la luminancia de lo que no es blanco)
            v = lum[color]
            hist, bordes = np.histogram(v, bins=64, range=(0, 255))
            p = hist / hist.sum()
            centros = (bordes[:-1] + bordes[1:]) / 2
            w0, m = np.cumsum(p), np.cumsum(p * centros)
            with np.errstate(divide='ignore', invalid='ignore'):
                entre = (m[-1] * w0 - m) ** 2 / (w0 * (1 - w0))
            umbral = centros[int(np.nanargmax(entre))]
            claros = float((v > umbral).mean())
            if 0.08 < claros < 0.92 and v[v > umbral].mean() - v[v <= umbral].mean() > 60:
                # solo si un tono se dibuja sobre el otro (el escudo): si son figuras sueltas (letras rojas y negras
                # separadas por transparente), pasarlo todo a blanco no pierde nada y separar tonos borraría la mitad
                oscuro = color & (lum <= umbral)
                claro = color & (lum > umbral)
                borde = claro & ~ndimage.binary_erosion(claro, iterations=2)
                junto = borde & ndimage.binary_dilation(oscuro, iterations=3)
                if junto.sum() > 0.5 * max(1, borde.sum()):
                    dos_tonos = np.clip((umbral + 15 - lum) / 30, 0, 1)    # 1 en lo oscuro, 0 en lo claro
        if dos_tonos is not None:
            opaco = (1 - blancura) * ((1 - dos_tonos) if invertir else dos_tonos)
        elif 0.02 < frac < 0.97:
            opaco = blancura if invertir else 1 - blancura
    sal = np.zeros(a.shape, dtype=np.uint8)
    sal[..., :3] = 255
    sal[..., 3] = np.clip(alfa * opaco * 255, 0, 255).astype(np.uint8)
    return Image.fromarray(sal, 'RGBA')


def _hacer_blanco(d, n, invertir=False):
    from PIL import Image
    version_blanca(Image.open(os.path.join(d, n)), invertir).save(os.path.join(d, blanco(n)), 'PNG', optimize=True)


def migrar():
    """Perfiles anteriores a la 4.00: logotipos al tamaño estándar (el original se guarda como subido_<logo>) y versión
    blanca. Se llama al abrir Ajustes y al generar; no hace nada si ya están al día."""
    from PIL import Image
    if not os.path.isdir(DIR):
        return
    for cid in os.listdir(DIR):
        try:
            d = _carpeta(cid)
            with open(os.path.join(d, 'club.json'), encoding='utf-8') as f:
                datos = json.load(f)
        except (OSError, ValueError, KeyError):
            continue
        if datos.get('formato', 1) >= FORMATO:
            continue
        for n in datos.get('logos', []):
            ruta = os.path.join(d, n)
            if not os.path.exists(ruta):
                continue
            im = Image.open(ruta).convert('RGBA')
            if not os.path.exists(os.path.join(d, 'subido_' + n)):
                shutil.copyfile(ruta, os.path.join(d, 'subido_' + n))
            est = _estandar(im)
            if est.size != im.size:
                est.save(ruta, 'PNG', optimize=True)
            _hacer_blanco(d, n)
        datos.update(formato=FORMATO)
        datos.setdefault('color', COLOR)
        datos.setdefault('acento', ACENTO)
        with open(os.path.join(d, 'club.json.tmp'), 'w', encoding='utf-8') as fh:
            json.dump(datos, fh, ensure_ascii=False, indent=1)
        os.replace(os.path.join(d, 'club.json.tmp'), os.path.join(d, 'club.json'))


def _fondo_fuera(d, n, originales):
    """Quita el fondo liso del logo n (en la carpeta d) y guarda antes el original. False si no se puede."""
    from PIL import Image
    ruta = os.path.join(d, n)
    nuevo = quitar_fondo(Image.open(ruta).convert('RGBA'))
    if nuevo is None:
        return False
    o = 'original_' + n
    os.replace(ruta, os.path.join(d, o))
    _estandar(nuevo).save(ruta, 'PNG', optimize=True)
    originales[n] = o
    return True


def quitar_fondo(im, tolerancia=28, suave=22):
    """Vuelve transparente el fondo de color uniforme de una imagen RGBA: el color de las esquinas, solo en la zona
    unida a los bordes (no borra el interior del mismo color), con el borde suavizado y sin halo de ese color.
    None si las esquinas no comparten color o la imagen ya tiene fondo transparente."""
    import numpy as np
    from PIL import Image
    from scipy import ndimage
    a = np.asarray(im, dtype=np.float32)
    rgb, alfa = a[..., :3], a[..., 3]
    h, w = alfa.shape
    k = max(2, min(h, w) // 40)
    esquinas = [a[:k, :k], a[:k, -k:], a[-k:, :k], a[-k:, -k:]]
    if min(e[..., 3].mean() for e in esquinas) < 250:
        return None                                     # ya transparente (o casi)
    colores = np.array([np.median(e[..., :3].reshape(-1, 3), axis=0) for e in esquinas])
    fondo = np.median(colores, axis=0)
    if sum(np.linalg.norm(colores - fondo, axis=1) <= tolerancia) < 3:
        return None                                     # el fondo no es liso
    dist = np.linalg.norm(rgb - fondo, axis=2)
    cerca = dist <= tolerancia + suave
    etiquetas, _ = ndimage.label(cerca)
    borde = np.unique(np.concatenate([etiquetas[0], etiquetas[-1], etiquetas[:, 0], etiquetas[:, -1]]))
    zona = np.isin(etiquetas, borde[borde > 0])
    if not zona.any():
        return None
    # opacidad: 0 en el color del fondo, 1 a partir de tolerancia + suave
    op = np.clip((dist - tolerancia) / suave, 0, 1)
    nuevo_a = np.where(zona, op * alfa, alfa)
    # quita el tinte del fondo en los píxeles semitransparentes del borde: c = (c' - (1 - a)·fondo) / a
    p = np.where(zona, op, 1)[..., None]
    limpio = np.where(p > 0.02, (rgb - (1 - p) * fondo) / np.maximum(p, 0.02), rgb)
    sal = np.dstack([np.clip(limpio, 0, 255), nuevo_a]).astype(np.uint8)
    return Image.fromarray(sal, 'RGBA')


def borrar(cid):
    d = _carpeta(cid)
    if os.path.isdir(d):
        shutil.rmtree(d)


def _recortar(im):
    caja = im.getchannel('A').point(lambda a: 255 if a > 20 else 0).getbbox()
    return im.crop(caja) if caja else im


def marca(cid):
    """Sección [marca] del generador para un club: logotipos del club seguidos, siempre, del de VenB (más pequeño),
    en una sola imagen, y el texto «Club - web · VenB: vivirenbici.es». None si el club no existe."""
    from PIL import Image, ImageDraw
    c = club(cid)
    if not c:
        return None
    alto = 400
    piezas = []
    for n in c['logos']:
        im = _recortar(Image.open(os.path.join(_carpeta(cid), n)).convert('RGBA'))
        piezas.append(im.resize((max(1, round(im.width * alto / im.height)), alto), Image.LANCZOS))
    venb = _recortar(Image.open(LOGO_VENB).convert('RGBA'))
    alto_v = alto // 2 if piezas else alto
    venb = venb.resize((max(1, round(venb.width * alto_v / venb.height)), alto_v), Image.LANCZOS)
    hueco = 50
    ancho = sum(p.width for p in piezas) + hueco * len(piezas) + (6 + hueco if piezas else 0) + venb.width
    lienzo = Image.new('RGBA', (ancho, alto), (0, 0, 0, 0))
    x = 0
    for p in piezas:
        lienzo.alpha_composite(p, (x, 0))
        x += p.width + hueco
    if piezas:      # línea fina entre la marca del club y la de VenB
        ImageDraw.Draw(lienzo).rectangle([x, alto // 4, x + 5, alto - 1], fill=(150, 150, 150, 200))
        x += 6 + hueco
    lienzo.alpha_composite(venb, (x, alto - alto_v))
    ruta = os.path.join(_carpeta(cid), 'marca_compuesta.png')
    lienzo.save(ruta, 'PNG', optimize=True)
    propio = c['texto'] or ' - '.join(t for t in (c['nombre'], c['web'].removeprefix('https://').removeprefix('http://')) if t)
    # «club»: lo mismo por separado, para la cabecera de la página interactiva (club destacado; VenB, al pie)
    return {'texto': f'{propio} · {MARCA_VENB}', 'logo': ruta,
            'club': {'nombre': c['nombre'], 'web': c['web'],
                     'logos': [os.path.join(_carpeta(cid), n) for n in c['logos']]}}
