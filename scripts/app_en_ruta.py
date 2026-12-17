"""VenB móvil (la aplicación para el móvil que vive en la web de VenB): empaquetarla por versión y comprobar cuál está subida.

    python scripts/app_en_ruta.py zip [X.YZ]      escribe VenB-movil-X.YZ.zip en la raíz de PROYECTO_VenB (lo hace empaquetar.py)
    python scripts/app_en_ruta.py comprobar [ZIP] compara la app de la web con un ZIP (por defecto, el de la versión más alta)

Desde la 4.02 la aplicación lleva el número de versión de VenB y solo se sube a la web la de una versión publicada, siempre
desde su ZIP: se descomprime y se sube su contenido a https://www.vivirenbici.es/uploads/rutas/app/ (planificador.APP_EN_RUTA),
sustituyendo lo que haya, con su .htaccess (muchos programas de FTP ocultan los ficheros que empiezan por punto). Un arreglo
urgente de la aplicación es una versión nueva de VenB. Es la única copia de la aplicación: las rutas de cualquier web la abren
con su botón «Llevar en el móvil». Ejecuta «comprobar» antes y después de cada subida.
"""
import glob
import hashlib
import io
import os
import re
import sys
import time
import urllib.request
import zipfile

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(AQUI)
PROYECTO = os.path.dirname(RAIZ)     # donde deja los ZIP empaquetar.py
sys.path.insert(0, os.path.join(RAIZ, 'venb'))
import planificador as PL  # noqa: E402

HTACCESS = """# VenB móvil: el navegador debe preguntar siempre si hay versión nueva de la aplicación (si no, mezcla ficheros
# nuevos y viejos tras una actualización). Las imágenes del mapa no están aquí y no se ven afectadas.
<IfModule mod_headers.c>
  <FilesMatch "\\.(html|js|css|json)$">
    Header set Cache-Control "no-cache"
  </FilesMatch>
</IfModule>
"""


def ficheros(version=None):
    f = PL.archivos_app(version)
    # sin esto el navegador reutiliza ficheros viejos de su memoria y, tras actualizar, mezcla index.html nuevo con
    # app.js viejo (03/12/2026: «Añadir una ruta» no hacía nada hasta reinstalar)
    f['.htaccess'] = HTACCESS.encode('utf-8')
    return f


def empaquetar(version, carpeta=PROYECTO):
    """VenB-movil-X.YZ.zip con la carpeta app/ lista para subir."""
    destino = os.path.join(carpeta, f'VenB-movil-{version}.zip')
    # Fecha real del empaquetado, no una fija: el servidor calcula el ETag con la fecha y el tamaño, y con una fecha fija
    # un sw.js nuevo del mismo tamaño que el anterior recibe un 304 y los móviles no se actualizan nunca.
    ahora = time.localtime()[:6]
    with zipfile.ZipFile(destino, 'w', zipfile.ZIP_DEFLATED) as z:
        d = zipfile.ZipInfo('app/', date_time=ahora)
        d.create_system, d.external_attr = 3, (0o40755 << 16) | 0x10
        z.writestr(d, b'')
        for nombre, datos in sorted(ficheros(version).items()):
            # permisos 644 (y 755 en la carpeta): sin ellos, Plesk extrae los ficheros como 600 y la web da 403
            i = zipfile.ZipInfo(f'app/{nombre}', date_time=ahora)
            i.create_system, i.external_attr, i.compress_type = 3, 0o100644 << 16, zipfile.ZIP_DEFLATED
            z.writestr(i, datos)
        # 4.1: el listado de rutas/propuestas/ (eventos y propuestas), que lee VenB móvil y la página del blog
        d = zipfile.ZipInfo('propuestas/', date_time=ahora)
        d.create_system, d.external_attr = 3, (0o40755 << 16) | 0x10
        z.writestr(d, b'')
        i = zipfile.ZipInfo('propuestas/listado.php', date_time=ahora)
        i.create_system, i.external_attr, i.compress_type = 3, 0o100644 << 16, zipfile.ZIP_DEFLATED
        with open(os.path.join(RAIZ, 'venb', 'generador', 'propuestas', 'listado.php'), 'rb') as fh:
            z.writestr(i, fh.read())
        # 4.10: contador anónimo de instalaciones y aperturas (sus datos, fuera de la web si se puede)
        d = zipfile.ZipInfo('contador/', date_time=ahora)
        d.create_system, d.external_attr = 3, (0o40755 << 16) | 0x10
        z.writestr(d, b'')
        for nombre in ('contador.php', 'descarga.php', '.htaccess'):   # descarga.php: descargas de VenB (15/12/2026)
            i = zipfile.ZipInfo(f'contador/{nombre}', date_time=ahora)
            i.create_system, i.external_attr, i.compress_type = 3, 0o100644 << 16, zipfile.ZIP_DEFLATED
            with open(os.path.join(RAIZ, 'venb', 'generador', 'contador', nombre), 'rb') as fh:
                z.writestr(i, fh.read())
    return destino


def _version_zip(ruta):
    m = re.search(r'VenB-(?:en-ruta|movil)-(\d+)\.(\d+)\.zip$', ruta)
    return (int(m.group(1)), int(m.group(2))) if m else (0, 0)


def _version_sw(texto):
    m = re.search(r'const VERSION = "venb-app-([^"]+)"', texto)
    return m.group(1) if m else 'desconocida'


def comprobar(zip_ruta=None):
    if not zip_ruta:
        zips = sorted(glob.glob(os.path.join(PROYECTO, 'VenB-movil-*.zip')), key=_version_zip)
        if not zips:
            sys.exit('No hay ningún VenB-movil-X.YZ.zip en la carpeta del proyecto: ejecuta scripts/empaquetar.py.')
        zip_ruta = zips[-1]
    with zipfile.ZipFile(zip_ruta) as z:
        local = {n[len('app/'):]: z.read(n) for n in z.namelist() if n.startswith('app/') and not n.endswith('/')}
    distintos, faltan = [], []
    subida = None
    for nombre, datos in sorted(local.items()):
        if nombre == '.htaccess':
            continue      # el servidor no lo sirve
        url = PL.APP_EN_RUTA + nombre
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'VenB', 'Cache-Control': 'no-cache'})
            with urllib.request.urlopen(req, timeout=20) as r:
                web = r.read()
        except Exception:
            faltan.append(nombre)
            continue
        if nombre == 'sw.js':
            subida = _version_sw(web.decode('utf-8', 'replace'))
        if hashlib.md5(web).hexdigest() != hashlib.md5(datos).hexdigest():
            distintos.append(nombre)
    print(f'ZIP comparado: {os.path.basename(zip_ruta)} (versión {_version_sw(local["sw.js"].decode())})')
    print(f'Versión subida a la web: {subida or "no se pudo leer sw.js"}')
    if not distintos and not faltan:
        print('La web tiene exactamente la aplicación de ese ZIP.')
        return 0
    if faltan:
        print('No se pudieron leer: ' + ', '.join(faltan))
    if distintos:
        print('Distintos del ZIP: ' + ', '.join(distintos))
    return 1


def main():
    if len(sys.argv) < 2 or sys.argv[1] not in ('zip', 'comprobar'):
        sys.exit(__doc__)
    if sys.argv[1] == 'zip':
        if len(sys.argv) > 2:
            version = sys.argv[2]
        else:
            from version import VERSION as version
        print(empaquetar(version))
    else:
        sys.exit(comprobar(sys.argv[2] if len(sys.argv) > 2 else None))


if __name__ == '__main__':
    main()
