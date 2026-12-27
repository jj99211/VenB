"""Vídeo de la ruta (desde la 4.06): el track se dibuja solo, con el perfil creciendo debajo, los km y el desnivel
acumulado, y los controles con su nombre completo en vertical (tenues hasta que el punto llega). Para montarlo en
la esquina de un vídeo: fondo transparente (WebM VP9 con alfa y MOV ProRes 4444) o MP4 sobre un color (verde croma,
negro para la fusión «Pantalla», u otro) o, desde la 4.15, sobre el mapa real de la zona (IGN Base o la ortofoto
del IGN; fuera de España, OpenTopoMap), oscurecido para que se lean el track y los textos.

Desde la 4.28, el dibujo y las proporciones son los del recorrido animado de VenB móvil (app/animado.js): trazo y letra
mayores, punto rosa y nombres que no se pisan; formato cuadrado, horizontal o vertical, 720 o 1080 y 30 o 60 imágenes/s.
Se dibuja con Pillow a doble resolución y se reduce después, para que las líneas salgan suavizadas. Lo recorrido se pinta
poco a poco sobre capas que se conservan, y de cada fotograma solo se recompone lo que cambia. Necesita ffmpeg: el del
sistema o el de imageio-ffmpeg.
VenB © José A. Jiménez. Licencia CC BY-NC-SA 4.0.
"""
import math
import os
import shutil
import subprocess

import numpy as np
from PIL import Image, ImageDraw, ImageFont

FPS = (30, 60)                    # imágenes/s; por defecto, la primera de cada lista
DURACIONES = (6, 10, 15)          # s de recorrido (José: 10 por defecto; 6 resultó demasiado rápido)
PAUSA = 3                         # s con la ruta completa al final
LADOS = (720, 1080)               # px del lado corto
FORMATOS = {'cuadrado': 'Cuadrado', 'horizontal': 'Horizontal (16:9)', 'vertical': 'Vertical (9:16)'}
SS = 2                            # supermuestreo
FONDOS = {'transparente': 'Transparente (WebM y MOV)', 'croma': 'Verde croma (MP4)', 'negro': 'Negro, fusión «Pantalla» (MP4)',
          'color': 'Otro color (MP4)', 'mapa': 'Mapa de la zona (MP4)', 'orto': 'Ortofoto de la zona (MP4)'}
# fondo de mapa (4.15): teselas del IGN (solo España); fuera de España, el topográfico de OpenStreetMap
MAPAS = {'mapa': 'ign_base', 'orto': 'ign_orto'}
OSCURECER = (.25, .68)            # velo negro sobre el mapa: en la zona del track y bajo los nombres y el perfil
COLORES = {'croma': (0, 255, 0), 'negro': (0, 0, 0)}
BLANCO, NEGRO, ROSA = (255, 255, 255), (17, 17, 17), (216, 27, 96)


class SinFfmpeg(Exception):
    pass


class SinMapa(Exception):
    """No se ha podido descargar el mapa de fondo."""


def medidas(formato, lado):
    """(ancho, alto) del vídeo en píxeles."""
    largo = lado * 16 // 9
    return {'horizontal': (largo, lado), 'vertical': (lado, largo)}.get(formato, (lado, lado))


def ffmpeg():
    """Ruta de ffmpeg: el del sistema o, si no hay, el que trae imageio-ffmpeg (Windows). None si no hay ninguno."""
    f = shutil.which('ffmpeg')
    if f:
        return f
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return None


def _fuente(px):
    import matplotlib       # trae DejaVu Sans en todos los sistemas
    return ImageFont.truetype(os.path.join(matplotlib.get_data_path(), 'fonts', 'ttf', 'DejaVuSans-Bold.ttf'), px)


def num(v, dec=0):
    s = f'{v:,.{dec}f}'
    return s.replace(',', '_').replace('.', ',').replace('_', '.')


def _texto(d, xy, cadena, fuente, anchor='ls'):
    """Texto blanco con contorno oscuro."""
    d.text(xy, cadena, font=fuente, anchor=anchor, fill=BLANCO + (255,),
           stroke_width=max(1, round(fuente.size * .1)), stroke_fill=(0, 0, 0, 191))


def _vertical(base, x, y, cadena, fuente, alfa):
    """Nombre girado 90° (se lee de abajo arriba), con su línea base en x y su pie en y."""
    g = max(1, round(fuente.size * .1)) + 1
    asc, desc = fuente.getmetrics()
    im = Image.new('RGBA', (int(fuente.getlength(cadena)) + 2 * g + 2, asc + desc + 2 * g), (0, 0, 0, 0))
    _texto(ImageDraw.Draw(im), (g, g + asc), cadena, fuente)
    if alfa < 1:
        im.putalpha(im.getchannel('A').point(lambda v: round(v * alfa)))
    im = im.rotate(90, expand=True)
    # puede asomar por arriba si el nombre no cabe del todo: alpha_composite no admite posiciones negativas
    base.alpha_composite(im, (max(0, round(x - g - asc)), max(0, round(y - im.height + g))))


def _circulo(d, c, r, relleno, borde, ancho):
    """Círculo de radio r con el borde centrado en el contorno, como en el lienzo del navegador."""
    r += ancho / 2
    d.ellipse([c[0] - r, c[1] - r, c[0] + r, c[1] + r], fill=relleno, outline=borde, width=max(1, round(ancho)))


def _linea(d, pts, ancho, color):
    if len(pts) < 2:
        return
    d.line(pts, fill=color, width=max(1, round(ancho)), joint='curve')
    r = ancho / 2
    for q in (pts[0], pts[-1]):
        d.ellipse([q[0] - r, q[1] - r, q[0] + r, q[1] + r], fill=color)


def _recortar(nombre, fuente, largo):
    if fuente.getlength(nombre) <= largo:
        return nombre
    while nombre and fuente.getlength(nombre + '…') > largo:
        nombre = nombre[:-1]
    return nombre.rstrip() + '…'


def _ajustar(cadena, px, minimo, largo):
    """(fuente, cadena): la letra baja hasta que quepa, con un mínimo; si ni así cabe, se recorta."""
    px, minimo = round(px), max(6, round(minimo))
    while _fuente(px).getlength(cadena) > largo and px > minimo:
        px -= 1
    return _fuente(px), _recortar(cadena, _fuente(px), largo)


class Escena:
    """Geometría del vídeo de ancho × alto px y dibujo incremental de cada fotograma. Todas las medidas internas van a doble
    resolución (SS). Las del dibujo se dan en u, el «px» de una pantalla de móvil de 400 de ancho (480 de alto en apaisado)."""

    def __init__(self, plan, titulo, controles, ancho, alto):
        tr = plan.track
        self.tam = (ancho, alto)
        W, H = self.W, self.H = ancho * SS, alto * SS
        km, ele = np.asarray(tr.km, float), np.asarray(tr.ele, float)
        # puntos cada ~ 1 px del mapa como mucho (los tracks largos traen decenas de miles)
        n = min(len(km), 6000)
        idx = np.unique(np.linspace(0, len(km) - 1, n).round().astype(int))
        self.km, self.ele = km[idx], ele[idx]
        lat, lon = np.asarray(tr.lat, float)[idx], np.asarray(tr.lon, float)[idx]
        self.total = float(self.km[-1])
        sube = np.maximum(np.diff(self.ele, prepend=self.ele[0]), 0).cumsum()
        real = float(getattr(plan, 'total_asc', 0) or 0)
        self.acum = sube * (real / sube[-1]) if sube[-1] > 0 and real > 0 else sube
        self.con_altitud = float(self.ele.max() - self.ele.min()) > 1
        # reparto: título, mapa, nombres en vertical, perfil y cifras; en apaisado, el mapa a la izquierda y lo demás a la derecha
        hay = bool(controles)
        apaisado = W > H * 1.2
        cuadrado = not apaisado and H < W * 1.2
        u = self.u = H / 480 if apaisado else W / 400
        izq = self.izq = W * .5 if apaisado else 0
        m = self.m = 16 * u
        nombres = (H * .3 if apaisado else H * .22 if cuadrado else min(150 * u, H * .2)) if hay else 0
        alto_perfil = H * (.26 if apaisado else .15 if hay or not cuadrado else .2)
        self.y_perfil1 = H - 58 * u
        self.y_perfil0 = self.y_perfil1 - alto_perfil
        self.y_nombres = self.y_perfil0 - 14 * u
        self.y_mapa1 = H - 16 * u if apaisado else self.y_nombres - nombres - (8 * u if hay else 0)
        y_mapa0, w_mapa = 50 * u, izq if apaisado else W
        self.f_tit, self.titulo = _ajustar(titulo, 19 * u, 11 * u, W - 2 * m)
        self.f_cnt = _fuente(round(22 * u))
        # mapa (con el norte arriba), en Web Mercator como las teselas del fondo de mapa
        from .teselas import a_mercator
        mx, my = a_mercator(lon, lat)
        x, y = mx, -my
        x0, x1, y0, y1 = x.min(), x.max(), y.min(), y.max()
        e = min((w_mapa - 2 * m - 12 * u) / max(x1 - x0, 1e-9), (self.y_mapa1 - y_mapa0 - 24 * u) / max(y1 - y0, 1e-9))
        cx, cy = w_mapa / 2 - (x0 + x1) / 2 * e, (y_mapa0 + self.y_mapa1) / 2 - (y0 + y1) / 2 * e
        self.pm = np.column_stack((cx + x * e, cy + y * e))
        self.geo = (cx, cy, e, mx, my)        # píxel = (cx + X·e, cy − Y·e), en metros Mercator
        self.mapa = None                      # fondo de mapa (RGBA opaco), si se pide
        # perfil
        emin = float(self.ele.min())
        rango = max(float(self.ele.max()) - emin, 50.0)
        self.pp = np.column_stack((izq + m + self.km / self.total * (W - izq - 2 * m),
                                   self.y_perfil1 - (self.ele - emin + rango * .06) / (rango * 1.1) * alto_perfil))
        self._colocar(sorted(controles, key=lambda c: c[1]), nombres - 4 * u, izq + m, W - m)
        self.fondo = None

    def _en(self, pts, k):
        return float(np.interp(k, self.km, pts[:, 0])), float(np.interp(k, self.km, pts[:, 1]))

    def _colocar(self, controles, hueco, x_min, x_max):
        """Letra y sitio de los nombres. Si no caben todos, la salida y el final primero; los demás quedan solo con su punto."""
        self.ctl, u = [], self.u
        if not controles:
            return
        px = round(13 * u)           # si algún nombre no cabe, letra menor, con un mínimo
        while px > 8.8 * u and max(_fuente(px).getlength(n) for n, _ in controles) > hueco:
            px -= 1
        f = self.f_ctl = _fuente(px)
        paso, n = px * 1.35, len(controles)
        con_nombre = set(sorted(range(n), key=lambda i: (i not in (0, n - 1), i))[:max(2, int((x_max - x_min) / paso))])
        self.ctl = [{'km': k, 'm': self._en(self.pm, k), 'q': self._en(self.pp, k),
                     'nombre': _recortar(nombre, f, hueco) if i in con_nombre else None} for i, (nombre, k) in enumerate(controles)]
        # sin pisarse: de izquierda a derecha y vuelta desde el margen derecho
        lista = [c for c in self.ctl if c['nombre'] is not None]
        previo = x_min + px * .5 - paso
        for c in lista:
            c['x'] = previo = max(c['q'][0], previo + paso)
        tope = x_max
        for c in reversed(lista):
            c['x'] = min(c['x'], tope)
            tope = c['x'] - paso

    def poner_mapa(self, clase, aviso=print):
        """Fondo de mapa ('mapa' u 'orto'): las teselas que cubren todo el fotograma, con un velo oscuro para que el track y
        los textos blancos se lean; más oscuro bajo los nombres y el perfil. Lanza SinMapa si no se puede descargar."""
        from . import teselas as TS
        W, H, u = self.W, self.H, self.u
        cx, cy, e, mx, my = self.geo
        xmin, xmax = (0 - cx) / e, (W - cx) / e
        ymax, ymin = cy / e, (cy - H) / e
        estilo = MAPAS.get(clase, 'ign_base')
        z = TS.zoom_para(xmin, xmax, W * .75, estilo)        # algo más de detalle que el vídeo final (W/2 px)
        try:
            # sin respuesta del servidor no se sabe si hay mapa: no se cambia a otro sin decirlo
            # y se mira al zoom que se va a usar: el IGN tiene mapa de Francia, por ejemplo, pero solo hasta el zoom 10
            if not TS.cubre(estilo, z, mx, my, estricto=True):
                estilo = 'topo'
                z = TS.zoom_para(xmin, xmax, W * .75, estilo)
            aviso(f'  vídeo: mapa de fondo ({estilo}, zoom {z})')
            try:
                mapa = TS.mapa_base(xmin, ymin, xmax, ymax, z, estilo)
            except RuntimeError as ex:
                aviso(f'  vídeo: {ex}; se prueba con un mapa de menos detalle')
                mapa = TS.mapa_base(xmin, ymin, xmax, ymax, max(1, z - 1), estilo)
        except RuntimeError as ex:
            raise SinMapa(f'no se ha podido descargar el mapa de fondo ({ex}). Vuelve a generarlo más tarde o elige otro fondo') from ex
        mapa = mapa.resize((W, H), Image.LANCZOS).convert('RGBA')
        # velo, con un paso suave entre las dos zonas
        a, b = (self.izq - 24 * u, self.izq + 4 * u) if self.izq else (self.y_mapa1 - 10 * u, self.y_mapa1 + 24 * u)
        largo = W if self.izq else H
        v = np.interp(np.arange(largo), (a, b), OSCURECER) * 255
        v = np.tile(v, (H, 1)) if self.izq else np.tile(v[:, None], (1, W))
        negro = Image.new('RGBA', (W, H), (0, 0, 0, 255))
        negro.putalpha(Image.fromarray(v.round().astype(np.uint8)))
        mapa.alpha_composite(negro)
        f, atrib = _ajustar(TS.ESTILOS[estilo][3], 9 * u, 5 * u, W - 8 * u)
        capa = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        ImageDraw.Draw(capa).text((W / 2, H - 4 * u), atrib, font=f, anchor='ms', fill=(255, 255, 255, 204))
        mapa.alpha_composite(capa)
        self.mapa = mapa
        self.fondo = None

    def preparar(self, color):
        """Capas que se conservan: lo fijo (fondo, ruta completa tenue y título), lo recorrido (relleno, sombra y trazo) y los
        controles; y el fotograma ya reducido, sin los puntos que avanzan ni las cifras."""
        tam, u = (self.W, self.H), self.u
        self.fondo = color
        self.fija = self.mapa.copy() if self.mapa is not None else Image.new('RGBA', tam, color)
        capa = Image.new('RGBA', tam, (0, 0, 0, 0))
        d = ImageDraw.Draw(capa)
        for pts in (self.pm, self.pp):
            _linea(d, [tuple(q) for q in pts], 2 * u, (255, 255, 255, 128))
        _texto(d, (self.W / 2, 32 * u), self.titulo, self.f_tit, 'ms')
        self.fija.alpha_composite(capa)
        self.area, self.sombra, self.trazo = (Image.new('RGBA', tam, (0, 0, 0, 0)) for _ in range(3))
        self.k = 0.0             # km hasta el que están pintadas las capas de lo recorrido
        self.alcanzados = None
        self.limpio = Image.new('RGBA', self.tam)

    def _pintar_controles(self, k):
        u = self.u
        self.capa_ctl = Image.new('RGBA', (self.W, self.H), (0, 0, 0, 0))
        d = ImageDraw.Draw(self.capa_ctl)
        for c in self.ctl:           # guías, de la cota del control a la base de su nombre
            if c['nombre'] is not None:
                alfa = 1 if k >= c['km'] - 1e-6 else .6
                d.line([c['q'], (c['q'][0], self.y_perfil0 - 4 * u), (c['x'], self.y_nombres)],
                       fill=BLANCO + (round(153 * alfa),), width=max(1, round(u)))
        for c in self.ctl:
            ya = k >= c['km'] - 1e-6
            for q, r, alfa in ((c['q'], 4, 1 if ya else .6), (c['m'], 5.5, 1 if ya else .85)):
                relleno, borde = (BLANCO + (255,), NEGRO + (255,)) if ya else ((0, 0, 0, 128), BLANCO + (round(255 * alfa),))
                _circulo(d, q, r * u, relleno, borde, 2 * u)
            if c['nombre'] is not None:
                _vertical(self.capa_ctl, c['x'] + self.f_ctl.size * .35, self.y_nombres - 3 * u, c['nombre'], self.f_ctl, 1 if ya else .6)

    def _tramo(self, pts, a, b):
        i, j = np.searchsorted(self.km, a, 'right'), np.searchsorted(self.km, b, 'left')
        return [self._en(pts, a)] + [tuple(q) for q in pts[i:j]] + [self._en(pts, b)]

    def _caja(self, pts, margen):
        """Rectángulo (en píxeles del vídeo) que contiene los puntos con un margen (en px de dibujo)."""
        xs, ys = [q[0] for q in pts], [q[1] for q in pts]
        return (max(0, math.floor((min(xs) - margen) / SS)), max(0, math.floor((min(ys) - margen) / SS)),
                min(self.tam[0], math.ceil((max(xs) + margen) / SS)), min(self.tam[1], math.ceil((max(ys) + margen) / SS)))

    def _componer(self, caja):
        """Las capas superpuestas en ese rectángulo, a doble resolución."""
        c = tuple(v * SS for v in caja)
        img = self.fija.crop(c)
        for capa in (self.area, self.sombra, self.trazo, self.capa_ctl):
            img.alpha_composite(capa.crop(c))
        return img

    def fotograma(self, t, color, final=False):
        """Imagen RGBA del fotograma de avance t (0–1), a su tamaño final. Los fotogramas se piden en orden."""
        u, k = self.u, t * self.total
        if self.fondo != color or k < self.k:
            self.preparar(color)
        cajas = []
        if k > self.k:
            ds, dt = ImageDraw.Draw(self.sombra), ImageDraw.Draw(self.trazo)
            for pts, ancho in ((self.pm, 4.5 * u), (self.pp, 3 * u)):
                tramo = self._tramo(pts, self.k, k)
                _linea(ds, tramo, ancho + 3 * u, (0, 0, 0, 153))
                _linea(dt, tramo, ancho, BLANCO + (255,))
                if pts is self.pp:
                    pie = self.y_perfil1
                    ImageDraw.Draw(self.area).polygon([(tramo[0][0], pie)] + tramo + [(tramo[-1][0], pie)], fill=(255, 255, 255, 51))
                    tramo = tramo + [(tramo[0][0], pie)]
                cajas.append(self._caja(tramo, 6 * u))
            self.k = k
        alcanzados = sum(k >= c['km'] - 1e-6 for c in self.ctl)
        if alcanzados != self.alcanzados:
            self.alcanzados = alcanzados
            self._pintar_controles(k)
            cajas = [(0, 0) + self.tam]
        for caja in cajas:
            self.limpio.paste(self._componer(caja).reduce(SS), caja[:2])
        # lo que se mueve: los puntos que avanzan y las cifras
        img = self.limpio.copy()
        a, b = self._en(self.pm, k), self._en(self.pp, k)
        y = self.H - 22 * u
        moviles = [self._caja([(self.izq, y - 24 * u), (self.W, y + 6 * u)], 0)]
        if not final:
            moviles += [self._caja([a], 11 * u), self._caja([b], 9 * u)]
        # si dos se tocan (el punto del mapa junto al del perfil), una sola caja para no borrar parte de lo ya puesto
        if len(moviles) == 3 and _tocan(moviles[1], moviles[2]):
            p, q = moviles.pop(), moviles.pop()
            moviles.append((min(p[0], q[0]), min(p[1], q[1]), max(p[2], q[2]), max(p[3], q[3])))
        for caja in moviles:
            trozo = self._componer(caja)
            d = ImageDraw.Draw(trozo)
            x0, y0 = caja[0] * SS, caja[1] * SS
            if not final:
                for q, r in ((a, 8), (b, 6)):
                    _circulo(d, (q[0] - x0, q[1] - y0), r * u, ROSA + (255,), BLANCO + (255,), 2.5 * u)
            _texto(d, (self.izq + self.m - x0, y - y0), f'{num(k, 1)} km', self.f_cnt)
            if self.con_altitud:
                des = float(self.acum[-1]) if t >= 1 else float(np.interp(k, self.km, self.acum))
                _texto(d, (self.W - self.m - x0, y - y0), f'{num(des)} m D+', self.f_cnt, 'rs')
            img.paste(trozo.reduce(SS), caja[:2])
        return img


def _tocan(p, q):
    return p[0] < q[2] and q[0] < p[2] and p[1] < q[3] and q[1] < p[3]


def generar(proyecto, plan, fondo='transparente', color=None, segundos=10, formato='cuadrado', lado=LADOS[0], fps=FPS[0],
            aviso=print):
    """Escribe en la carpeta de salida video_ruta.webm y .mov (fondo transparente) o video_ruta.mp4 (sobre un color),
    y video_ruta.png (la ruta completa, para la vista previa). Lanza SinFfmpeg si no hay ffmpeg y
    SinMapa si no se puede descargar el mapa de fondo."""
    exe = ffmpeg()
    if not exe:
        raise SinFfmpeg('falta ffmpeg (en Linux: sudo apt install ffmpeg)')
    segundos = segundos if segundos in DURACIONES else 10
    fps = fps if fps in FPS else FPS[0]
    ancho, alto = medidas(formato, lado if lado in LADOS else LADOS[0])
    if fondo == 'transparente':
        rgba = (0, 0, 0, 0)
    elif fondo in MAPAS:
        rgba = (0, 0, 0, 255)
    else:
        c = COLORES.get(fondo) or _hex(color) or COLORES['croma']
        rgba = c + (255,)
    sal = proyecto.salida_dir
    for viejo in ('video_ruta.webm', 'video_ruta.mov', 'video_ruta.mp4', 'video_ruta.png'):
        try:
            os.remove(sal / viejo)
        except OSError:
            pass
    if fondo == 'transparente':
        salidas = [sal / 'video_ruta.webm', sal / 'video_ruta.mov']
        cod = ['-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', f'{3 * ancho * alto * fps / (720 * 720 * 30):.1f}M', '-row-mt', '1', '-auto-alt-ref', '0', str(salidas[0]),
               '-c:v', 'prores_ks', '-profile:v', '4444', '-pix_fmt', 'yuva444p10le', str(salidas[1])]
    else:
        salidas = [sal / 'video_ruta.mp4']
        cod = ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-movflags', '+faststart', str(salidas[0])]
    controles = [(p.nombre, p.km) for p in plan.controles] if plan.controles else []
    esc = Escena(plan, plan.nombre or '', controles, ancho, alto)
    if fondo in MAPAS:
        esc.poner_mapa(fondo, aviso)
    n, npausa = fps * segundos, fps * PAUSA
    ff = subprocess.Popen([exe, '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', f'{ancho}x{alto}',
                           '-r', str(fps), '-i', '-'] + cod, stdin=subprocess.PIPE, stderr=subprocess.PIPE)
    ultimo = None
    try:
        for fr in range(n + 1):
            if fr % (fps * 2) == 0:
                aviso(f'  vídeo: {round(100 * fr / n)} %')
            ultimo = esc.fotograma(min(1.0, fr / n), rgba, final=fr >= n)
            ff.stdin.write(ultimo.tobytes())
        datos = ultimo.tobytes()
        for _ in range(npausa - 1):         # la pausa final: el último fotograma repetido
            ff.stdin.write(datos)
    except BrokenPipeError:
        pass
    ff.stdin.close()
    err = ff.stderr.read().decode(errors='replace')
    ff.wait()
    if ff.returncode:
        raise RuntimeError(f'ffmpeg ha fallado: {err[-400:]}')
    # vista previa: sobre gris oscuro si es transparente (en blanco no se vería)
    vista = Image.new('RGBA', ultimo.size, (60, 60, 60, 255) if fondo == 'transparente' else rgba)
    vista.alpha_composite(ultimo)
    vista.convert('RGB').save(sal / 'video_ruta.png', optimize=True)
    return salidas


def _hex(c):
    try:
        c = (c or '').lstrip('#')
        return tuple(int(c[i:i + 2], 16) for i in (0, 2, 4)) if len(c) == 6 else None
    except ValueError:
        return None
