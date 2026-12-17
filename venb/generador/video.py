"""Vídeo de la ruta (desde la 4.06): el track se dibuja solo, con el perfil creciendo debajo, los km y el desnivel
acumulado, y los controles con su nombre completo en vertical (tenues hasta que el punto llega). Para montarlo en
la esquina de un vídeo: fondo transparente (WebM VP9 con alfa y MOV ProRes 4444) o MP4 sobre un color (verde croma,
negro para la fusión «Pantalla», u otro) o, desde la 4.15, sobre el mapa real de la zona (IGN Base o la ortofoto
del IGN; fuera de España, OpenTopoMap), oscurecido para que se lean el track y los textos.

El dibujo es el de VideoRuta (la aplicación de escritorio de José), con Pillow en vez de Qt: lo recorrido se pinta
poco a poco sobre capas que se conservan entre fotogramas (no se redibuja todo cada vez), a doble resolución y
reducido después, para que las líneas salgan suavizadas. Necesita ffmpeg: el del sistema o el de imageio-ffmpeg.
VenB © José A. Jiménez. Licencia CC BY-NC-SA 4.0.
"""
import math
import os
import shutil
import subprocess

import numpy as np
from PIL import Image, ImageDraw, ImageFont

FPS = 30
DURACIONES = (6, 10, 15)          # s de recorrido (José: 10 por defecto; 6 resultó demasiado rápido)
PAUSA = 3                         # s con la ruta completa al final
LADO = 720                        # px (cuadrado)
SS = 2                            # supermuestreo
FONDOS = {'transparente': 'Transparente (WebM y MOV)', 'croma': 'Verde croma (MP4)', 'negro': 'Negro, fusión «Pantalla» (MP4)',
          'color': 'Otro color (MP4)', 'mapa': 'Mapa de la zona (MP4)', 'orto': 'Ortofoto de la zona (MP4)'}
# fondo de mapa (4.15): teselas del IGN (solo España); fuera de España, el topográfico de OpenStreetMap
MAPAS = {'mapa': 'ign_base', 'orto': 'ign_orto'}
OSCURECER = (.28, .62)            # velo negro sobre el mapa: en la zona del track y bajo los nombres y el perfil
COLORES = {'croma': (0, 255, 0), 'negro': (0, 0, 0)}
BLANCO = (255, 255, 255)


class SinFfmpeg(Exception):
    pass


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


def _texto(d, xy, cadena, fuente, anchor='ls', alfa=255):
    """Texto blanco con contorno oscuro (como en VideoRuta)."""
    d.text(xy, cadena, font=fuente, anchor=anchor, fill=(255, 255, 255, alfa),
           stroke_width=max(2, round(fuente.size * 0.11)), stroke_fill=(0, 0, 0, int(150 * alfa / 255)))


def _vertical(base, x, y, cadena, fuente, alfa):
    """Nombre girado 90° (se lee de abajo arriba), con su pie en (x, y)."""
    l, t, r, b = fuente.getbbox(cadena, stroke_width=3)
    im = Image.new('RGBA', (r - l + 8, b - t + 8), (0, 0, 0, 0))
    _texto(ImageDraw.Draw(im), (4 - l, 4 - t), cadena, fuente, 'la', alfa)
    im = im.rotate(90, expand=True)
    base.alpha_composite(im, (int(x - im.width / 2), int(y - im.height)))


def _punto(d, c, r, alfa=255, relleno=True):
    d.ellipse([c[0] - r, c[1] - r, c[0] + r, c[1] + r], fill=(255, 255, 255, alfa) if relleno else None,
              outline=(0, 0, 0, int(160 * alfa / 255)), width=max(2, round(r * 0.3)))


def _linea(d, pts, ancho, color):
    if len(pts) < 2:
        return
    d.line(pts, fill=color, width=round(ancho), joint='curve')
    r = ancho / 2
    for q in (pts[0], pts[-1]):
        d.ellipse([q[0] - r, q[1] - r, q[0] + r, q[1] + r], fill=color)


def _recortar(nombre, fuente, largo):
    if fuente.getlength(nombre) <= largo:
        return nombre
    while nombre and fuente.getlength(nombre + '…') > largo:
        nombre = nombre[:-1]
    return nombre + '…'


class Escena:
    """Geometría del vídeo para un lado S (a doble resolución) y dibujo incremental de cada fotograma."""

    def __init__(self, plan, titulo, controles, S):
        tr = plan.track
        self.S = S
        km, ele = np.asarray(tr.km, float), np.asarray(tr.ele, float)
        # puntos cada ~ 1 px del mapa como mucho (los tracks largos traen decenas de miles)
        n = min(len(km), 4000)
        idx = np.unique(np.linspace(0, len(km) - 1, n).round().astype(int))
        self.km, self.ele = km[idx], ele[idx]
        lat, lon = np.asarray(tr.lat, float)[idx], np.asarray(tr.lon, float)[idx]
        self.total = float(self.km[-1])
        sube = np.maximum(np.diff(self.ele, prepend=self.ele[0]), 0).cumsum()
        real = float(getattr(plan, 'total_asc', 0) or 0)
        self.acum = sube * (real / sube[-1]) if sube[-1] > 0 and real > 0 else sube
        self.con_altitud = float(self.ele.max() - self.ele.min()) > 1
        self.titulo = titulo
        hay = bool(controles)
        self.f_tit, self.f_cnt, self.f_ctl = _fuente(round(S * .040)), _fuente(round(S * .050)), _fuente(round(S * .022))
        # título largo: letra más pequeña hasta caber en el ancho (con un mínimo) y, si aun así no cabe, recortado
        ancho = S * .92
        px = self.f_tit.size
        while self.f_tit.getlength(titulo) > ancho and px > S * .026:
            px -= 1
            self.f_tit = _fuente(px)
        self.titulo = _recortar(titulo, self.f_tit, ancho)
        self.r_mapa = (S * .06, S * .10, S * .94, S * (.45 if hay else .64))
        self.r_nombres = (S * .06, S * .465, S * .94, S * .69) if hay else None
        self.r_perfil = (S * .06, S * (.70 if hay else .68), S * .94, S * (.87 if hay else .88))
        # mapa (con el norte arriba), en Web Mercator como las teselas del fondo de mapa
        from .teselas import a_mercator
        mx, my = a_mercator(lon, lat)
        x, y = mx, -my
        x0, x1, y0, y1 = x.min(), x.max(), y.min(), y.max()
        rx0, ry0, rx1, ry1 = self.r_mapa
        e = min((rx1 - rx0) / max(x1 - x0, 1e-9), (ry1 - ry0) / max(y1 - y0, 1e-9))
        cx, cy = (rx0 + rx1) / 2 - (x0 + x1) / 2 * e, (ry0 + ry1) / 2 - (y0 + y1) / 2 * e
        self.pm = list(zip(cx + x * e, cy + y * e))
        self.geo = (cx, cy, e, mx, my)        # píxel = (cx + X·e, cy − Y·e), en metros Mercator
        self.base = None                      # fondo de mapa (RGBA opaco), si se pide
        # perfil
        emin, emax = float(self.ele.min()), float(self.ele.max())
        rango = max(emax - emin, 1.0)
        bajo, alto = emin - .08 * rango, emax + .05 * rango
        px0, py0, px1, py1 = self.r_perfil
        self.pp = list(zip(px0 + self.km / self.total * (px1 - px0), py1 - (self.ele - bajo) / (alto - bajo) * (py1 - py0)))
        # controles: nombre completo en vertical, sin solaparse
        self.ctl = []
        paso, ultimo = self.f_ctl.size * 1.25, -1e9
        largo = (self.r_nombres[3] - self.r_nombres[1] - S * .01) if hay else 0
        for nombre, k in sorted(controles, key=lambda c: c[1]):
            i = int(np.searchsorted(self.km, k).clip(0, len(self.km) - 1))
            xl = max(self.pp[i][0], ultimo + paso)
            ultimo = xl
            self.ctl.append({'km': k, 'i': i, 'nombre': _recortar(nombre, self.f_ctl, largo), 'xl': xl})
        if self.ctl and self.ctl[-1]['xl'] > S * .97:
            desplaza = self.ctl[-1]['xl'] - S * .97
            for c in self.ctl:
                c['xl'] -= desplaza
        self.preparar()

    def preparar(self):
        """Capas que se conservan: lo fijo (título, ruta completa tenue) y lo recorrido (sombra, trazo, área)."""
        S = self.S
        tam = (S, S)
        self.fija = Image.new('RGBA', tam, (0, 0, 0, 0))
        d = ImageDraw.Draw(self.fija)
        _linea(d, self.pm, S * .0028, (255, 255, 255, 60))
        if self.ctl:     # perfil pendiente, tenue, para que los controles no queden en el aire
            _linea(d, self.pp, S * .0028, (255, 255, 255, 60))
        _texto(d, (S * .5, S * .065), self.titulo, self.f_tit, 'ms')
        self.sombra = Image.new('RGBA', tam, (0, 0, 0, 0))
        self.trazo = Image.new('RGBA', tam, (0, 0, 0, 0))
        self.area = Image.new('RGBA', tam, (0, 0, 0, 0))
        self.hasta = 0          # último índice ya pintado en las capas de lo recorrido

    def _avanzar(self, i):
        """Pinta en las capas de lo recorrido los tramos hasta el índice i."""
        if i <= self.hasta:
            return
        S, a = self.S, self.hasta
        ds, dt, da = ImageDraw.Draw(self.sombra), ImageDraw.Draw(self.trazo), ImageDraw.Draw(self.area)
        fondo = self.r_perfil[3]
        for capa, ancho, color in ((ds, S * .0045 + 3.5 * SS, (0, 0, 0, 140)), (dt, S * .0045, BLANCO + (255,))):
            _linea(capa, self.pm[a:i + 1], ancho, color)
        for capa, ancho, color in ((ds, S * .003 + 3.5 * SS, (0, 0, 0, 140)), (dt, S * .003, BLANCO + (255,))):
            _linea(capa, self.pp[a:i + 1], ancho, color)
        da.polygon([(self.pp[a][0], fondo)] + self.pp[a:i + 1] + [(self.pp[i][0], fondo)], fill=(255, 255, 255, 46))
        self.hasta = i

    def poner_mapa(self, clase, aviso=print):
        """Fondo de mapa ('mapa' u 'orto'): las teselas que cubren todo el fotograma, con un velo oscuro para que el
        track y los textos blancos se lean; más oscuro bajo los nombres y el perfil. Devuelve la atribución."""
        from . import teselas as TS
        S = self.S
        cx, cy, e, mx, my = self.geo
        xmin, xmax = (0 - cx) / e, (S - cx) / e
        ymax, ymin = cy / e, (cy - S) / e
        estilo = MAPAS.get(clase, 'ign_base')
        z = TS.zoom_para(xmin, xmax, S * .75, estilo)        # algo más de detalle que el vídeo final (S/2 px)
        if not TS.cubre(estilo, max(z - 3, 1), mx, my):
            estilo = 'topo'
            z = TS.zoom_para(xmin, xmax, S * .75, estilo)
        aviso(f'  vídeo: mapa de fondo ({estilo}, zoom {z})')
        mapa = TS.mapa_base(xmin, ymin, xmax, ymax, z, estilo).resize((S, S), Image.LANCZOS).convert('RGBA')
        velo = Image.new('RGBA', (S, S), (0, 0, 0, 0))
        dv = ImageDraw.Draw(velo)
        arriba, abajo = int(OSCURECER[0] * 255), int(OSCURECER[1] * 255)
        y0 = int(self.r_mapa[3] + S * .01)
        dv.rectangle((0, 0, S, y0), fill=(0, 0, 0, arriba))
        trans = int(S * .04)
        for j in range(trans):               # paso suave al velo de abajo
            dv.line((0, y0 + j, S, y0 + j), fill=(0, 0, 0, int(arriba + (abajo - arriba) * j / trans)))
        dv.rectangle((0, y0 + trans, S, S), fill=(0, 0, 0, abajo))
        mapa.alpha_composite(velo)
        # la ruta completa, algo más visible que sobre negro
        _linea(ImageDraw.Draw(mapa), self.pm, S * .0028, (255, 255, 255, 110))
        atrib = TS.ESTILOS[estilo][3]
        f = _fuente(round(S * .014))
        ImageDraw.Draw(mapa).text((S * .5, S * .992), atrib, font=f, anchor='ms', fill=(255, 255, 255, 170))
        self.base = mapa
        return atrib

    def fotograma(self, t, fondo, final=False):
        """Imagen RGBA del fotograma de avance t (0–1), ya reducida al tamaño final."""
        S = self.S
        k = t * self.total
        i = int(np.searchsorted(self.km, k).clip(0, len(self.km) - 1))
        self._avanzar(i)
        img = self.base.copy() if self.base is not None else Image.new('RGBA', (S, S), fondo)
        for capa in (self.fija, self.area, self.sombra, self.trazo):
            img.alpha_composite(capa)
        d = ImageDraw.Draw(img)
        base_y = self.r_nombres[3] if self.r_nombres else 0
        for c in self.ctl:
            alcanzado = k >= c['km'] - 1e-6
            alfa = 255 if alcanzado else 105
            q = self.pp[c['i']]
            guia = [(q[0], q[1] - S * .012), (q[0], self.r_perfil[1] - S * .004), (c['xl'], base_y)]
            d.line(guia, fill=(255, 255, 255, int(alfa * .55)), width=max(1, round(S * .0012)))
            _punto(d, q, S * .0105, alfa)
            _punto(d, self.pm[c['i']], S * .0075, alfa, relleno=alcanzado)
            _vertical(img, c['xl'], base_y - S * .006, c['nombre'], self.f_ctl, alfa)
            d = ImageDraw.Draw(img)
        if not final:
            _punto(d, self.pm[i], S * .0125)
            _punto(d, self.pp[i], S * .0085)
        _texto(d, (S * .06, S * .955), f'{num(k, 1)} km', self.f_cnt)
        if self.con_altitud:
            des = float(self.acum[-1]) if t >= 1 else float(np.interp(k, self.km, self.acum))
            _texto(d, (S * .94, S * .955), f'{num(des)} m D+', self.f_cnt, 'rs')
        return img.resize((S // SS, S // SS), Image.LANCZOS)


def generar(proyecto, plan, fondo='transparente', color=None, segundos=10, lado=LADO, aviso=print):
    """Escribe en la carpeta de salida video_ruta.webm y .mov (fondo transparente) o video_ruta.mp4 (sobre un color),
    y video_ruta.png (la ruta completa, para la vista previa). Lanza SinFfmpeg si no hay ffmpeg."""
    exe = ffmpeg()
    if not exe:
        raise SinFfmpeg('falta ffmpeg (en Linux: sudo apt install ffmpeg)')
    segundos = segundos if segundos in DURACIONES else 10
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
        cod = ['-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '3M', '-auto-alt-ref', '0', str(salidas[0]),
               '-c:v', 'prores_ks', '-profile:v', '4444', '-pix_fmt', 'yuva444p10le', str(salidas[1])]
    else:
        salidas = [sal / 'video_ruta.mp4']
        cod = ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-movflags', '+faststart', str(salidas[0])]
    controles = [(p.nombre, p.km) for p in plan.controles] if plan.controles else []
    esc = Escena(plan, plan.nombre or '', controles, lado * SS)
    if fondo in MAPAS:
        esc.poner_mapa(fondo, aviso)
    n, npausa = FPS * segundos, FPS * PAUSA
    ff = subprocess.Popen([exe, '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', f'{lado}x{lado}',
                           '-r', str(FPS), '-i', '-'] + cod, stdin=subprocess.PIPE, stderr=subprocess.PIPE)
    ultimo = None
    try:
        for fr in range(n + 1):
            if fr % (FPS * 2) == 0:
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
