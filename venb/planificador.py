"""Planificador de rutas: GPX + hoja de ruta (PDF, ODT, ODS, XLSX o CSV) -> plan de tiempos, infografías,
mapas ilustrados y página interactiva. El motor es el paquete generador/ (del proyecto GENERADOR_MAPAS).

Cada plan vive en VenB-datos/planificador/<id>/: entrada/ (lo subido), puntos.json (si se editan a mano), analisis.json, parametros.json,
salida/ (lo generado), estado.json y registro.txt. La caché de teselas, altitudes y OpenStreetMap va en
~/.venb/mapas/cache. Analizar y generar pueden tardar minutos (descargas), así que se hacen en un proceso
aparte que la página consulta:  python planificador.py analizar|generar <carpeta del plan>"""
import filecmp
import glob
import json
import os
import re
import secrets
import shutil
import subprocess
import sys
import time
import traceback
import unicodedata
import zipfile
from datetime import date, datetime, timedelta

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(AQUI), 'scripts'))
import rutas as R  # noqa: E402

PLANES = os.path.join(R.PERSISTE, 'planificador')
CACHE = os.path.join(R.INTERNO, 'mapas', 'cache')
os.environ.setdefault('GENERADOR_CACHE', CACHE)


def aplicar_overpass():
    """Servidor de OpenStreetMap (Overpass) propio, si el usuario lo ha puesto en Ajustes: generador/osm.py lo usa primero
    (los públicos quedan de reserva). Va en el entorno, así que lo heredan los procesos de generación."""
    os.environ['GENERADOR_OVERPASS'] = (R.ajustes().get('overpass_servidor') or '').strip()


aplicar_overpass()
EXT_GPX = ('.gpx',)
EXT_HOJA = ('.pdf', '.odt', '.ods', '.xlsx', '.xlsm', '.csv')
SALIDAS = {'tabla': 'Tabla de tiempos (Excel)', 'infografia': 'Infografía - Plan de Ruta', 'ficha': 'Ficha «versión club»',
           'tiempo': 'Tiempo previsto (A4, mapa de viento)',
           'alballut': 'Mapa ilustrado (estilo Al-Ballut)', 'personal': 'Mapa personal', 'tronos': 'Mapa «Juego de Tronos»',
           'web': 'Página interactiva', 'webzip': 'Ruta para una web (ZIP)', 'movil': 'Llevar en el móvil (archivo y QR)',
           'video': 'Track y perfil animado (vídeo)', 'video3d': 'Vídeo 3D con fotos'}
# grupos de la casilla Generar (4.02); los perfiles de puertos tienen su propio análisis: en Generar, un acceso visible
GRUPOS_SALIDAS = [('Mapas básicos', ['tabla', 'infografia', 'tiempo']),          # + botón «Analizar puertos de la ruta»
                  ('Mapas ilustrados', ['ficha', 'alballut', 'personal', 'tronos']),
                  ('Web y móvil', ['web', 'webzip', 'movil'])]       # + «Track y perfil animado» (vídeo), aparte con sus opciones
NECESITAN_WEB = ('webzip', 'movil', 'video3d')     # salen de la página interactiva
MODALIDADES = {'brevet': 'Brevet (BRM)', 'sr': 'Super Randonnée', 'sb': 'Super Brevet (1.200 km o más)', 'libre': 'Recorrido libre'}
DISTANCIAS_BREVET = [200, 300, 400, 600, 1000]
MAX_ETAPAS = 7          # días; como mucho MAX_ETAPAS - 1 paradas para dormir
TIPOS_PARADA = {'': '—', 'salida': 'Salida', 'cafe': 'Café', 'comida': 'Comida', 'dormir': 'Dormir', 'agua': 'Agua', 'cruce': 'Cruce', 'peligro': 'Peligro',
                'interes': 'Punto de interés', 'poblacion': 'Población', 'panoramica': 'Panorámica', 'puerto': 'Puerto', 'llegada': 'Llegada', 'otra': 'Otra'}
PALETAS = ['verde', 'acuarela', 'bosque', 'pizarra', 'alballut']
ESTILOS_INFOGRAFIA = {'ign_mtn': 'IGN: topográfico (MTN)', 'ign_base': 'IGN Base', 'ign_orto': 'IGN: ortofoto con rótulos',
                      'topo': 'Topográfico (OpenStreetMap)', 'osm': 'OpenStreetMap', 'hot': 'Humanitario (OpenStreetMap)'}
BANDERAS_PROPIAS = os.path.join(PLANES, 'banderas')     # banderas subidas por el usuario (sirven para todos los planes)
MAX_TEXTO_FICHA = 900
_procesos = {}


class ErrorPlan(Exception):
    pass


class EnMarcha(ErrorPlan):
    """El plan ya tiene un análisis o una generación en marcha: la página muestra su progreso."""


LATIDO_S = 15       # el proceso de análisis o generación marca que sigue vivo cada LATIDO_S segundos
DETENER = 'detener.txt'     # si aparece en la carpeta del plan, el proceso en marcha termina enseguida
GENERAR_DESPUES = 'generar_despues.json'   # parámetros para generar al terminar el análisis (puntos actualizados desde «Generar»)


def _latir(d):
    try:
        with open(os.path.join(d, 'latido.txt'), 'w', encoding='utf-8') as f:
            f.write(datetime.now().isoformat(timespec='seconds'))
    except OSError:
        pass


def _tipo(t):
    """Tipo de parada válido o ''."""
    return t if t in TIPOS_PARADA else ''


# ------------------------------------------------------------------ planes guardados

def regla_de(p):
    """Regla de cierres de unos parámetros: RM (brevet o Super Brevet, con su tiempo oficial, que desde la 3.58 no se
    cambia: el ritmo propio va en el tiempo objetivo) o None (SR y libre: proporcional; en el libre mandan las horas de
    la hoja, si las trae)."""
    modalidad, dist = p.get('modalidad'), p.get('distancia_brm')
    if modalidad == 'brevet' and dist == 1200:      # planes anteriores a la 3.43: el 1200 era un brevet
        modalidad = 'sb'
    if modalidad in ('brevet', 'sb') and dist:
        return {'distancia': dist, 'prefijo': 'SB' if modalidad == 'sb' else 'BRM'}
    return None


def ver_etapas(modalidad, dist):
    """Se puede organizar en varias etapas: BRM de 400 km o más, SR, Super Brevets y recorridos libres."""
    return modalidad in ('sr', 'sb', 'libre') or (modalidad == 'brevet' and (dist or 0) >= 400)


def _carpeta(pid):
    if not re.fullmatch(r'[0-9]{8}-[0-9]{6}-[0-9a-f]{6}', pid or ''):
        raise KeyError(pid)
    d = os.path.join(PLANES, pid)
    if not os.path.isdir(d):
        raise KeyError(pid)
    return d


def _leer(d, nombre, defecto=None):
    try:
        with open(os.path.join(d, nombre), encoding='utf-8') as f:
            return json.load(f)
    except (OSError, ValueError):
        return defecto


def _escribir(d, nombre, datos):
    tmp = os.path.join(d, nombre + '.tmp')
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(datos, f, ensure_ascii=False, indent=1, default=str)
    os.replace(tmp, os.path.join(d, nombre))


DETECCION = 2      # 2 (4.22): con el perfil de Perfiles de puertos; 1: con el del plan


def _subidas_de(track, afinar=True):
    """Subidas con categoría de puerto y coeficiente de toda la ruta, en datos que se pueden guardar en JSON. Las subidas,
    con el mismo perfil y método que Perfiles de puertos; el coeficiente, con el perfil del plan. Sin `afinar`,
    sin descargar nada: con el perfil del plan."""
    from generador import mdt05
    from generador.puertos import coeficiente, detectar_ajustadas
    km, ele = track.km, track.ele
    coef = float(coeficiente(km, ele, 0.0, float(km[-1]))) if len(km) > 1 else 0.0
    try:
        fino = (mdt05.refinar(track, aviso=lambda m: print(m, flush=True)) if afinar else None) or track
    except Exception as ex:
        print(f'  aviso: puertos con el perfil del plan ({ex})', flush=True)
        fino = track
    subidas = [s for s in detectar_ajustadas(fino.km, fino.ele) if s['cat']]
    return json.loads(json.dumps(subidas, default=float)), coef


def _puertos_analizados(d):
    """Los puertos del último análisis de Perfiles de puertos de este plan, con los cambios del usuario y solo los
    marcados; None si no tiene análisis o es de otro track."""
    base, pid = os.path.join(R.PERSISTE, 'puertos'), os.path.basename(os.path.normpath(d))
    gpx = os.path.join(d, 'entrada', _leer(d, 'estado.json', {}).get('gpx') or '')
    for aid in sorted(os.listdir(base), reverse=True) if os.path.isdir(base) else []:
        da = os.path.join(base, aid)
        e = _leer(da, 'estado.json', {}) or {}
        if e.get('plan') != pid or e.get('fase') == 'error':
            continue
        ps = _leer(da, 'puertos.json')
        if not isinstance(ps, list):        # todavía analizándose
            continue
        try:
            if not filecmp.cmp(gpx, os.path.join(da, 'entrada', e.get('gpx') or ''), shallow=False):
                continue
        except OSError:
            continue
        return [p for p in ps if p.get('incluir') and p.get('cat')]
    return None


def _subidas(d, a=None, poner_al_dia=False):
    """(subidas, coeficiente) de la ruta: las de Perfiles de puertos si tiene análisis; si no, las detectadas al analizar
    el plan (analisis.json). Las de versiones anteriores se rehacen con `poner_al_dia` (al generar: puede haber que
    descargar el modelo del terreno); hasta entonces valen las guardadas, que son las de los documentos ya generados."""
    a = a if a is not None else _leer(d, 'analisis.json', {})
    analizados = _puertos_analizados(d)
    guardadas = isinstance(a.get('subidas'), list) and 'coef' in a
    vieja = a.get('deteccion') != DETECCION
    if guardadas and not (vieja and poner_al_dia and analizados is None):
        return (a['subidas'] if analizados is None else analizados), a['coef']
    try:
        from generador.datos import leer_gpx
        subidas, coef = _subidas_de(leer_gpx(os.path.join(d, 'entrada', _leer(d, 'estado.json', {})['gpx'])), poner_al_dia)
    except Exception as ex:
        print(f'  aviso: sin detección de puertos ({ex})', flush=True)
        return analizados if analizados is not None else a.get('subidas') or [], a.get('coef') or 0.0
    actual = _leer(d, 'analisis.json')
    if actual:
        actual.update(subidas=subidas, coef=coef, deteccion=DETECCION if poner_al_dia else 1)
        _escribir(d, 'analisis.json', actual)
    return (subidas if analizados is None else analizados), coef


def _estado(d, **cambios):
    e = _leer(d, 'estado.json', {})
    e.update(cambios, actualizado=datetime.now().isoformat(timespec='seconds'))
    _escribir(d, 'estado.json', e)
    return e


def _nombre_seguro(nombre, ext):
    base = unicodedata.normalize('NFKD', os.path.splitext(os.path.basename(nombre))[0]).encode('ascii', 'ignore').decode()
    base = re.sub(r'[^A-Za-z0-9_.-]+', '_', base).strip('._')[:60] or 'fichero'
    return base + ext


def crear(gpx, hoja=None, evento=None):
    """gpx y hoja: ficheros subidos (werkzeug FileStorage). Sin hoja, el plan empieza con la salida y el final del
    track y los puntos se añaden a mano. Devuelve el id del plan y lanza el análisis."""
    eg = os.path.splitext(gpx.filename or '')[1].lower()
    hoja = hoja if hoja and hoja.filename else None
    eh = os.path.splitext(hoja.filename)[1].lower() if hoja else ''
    if eg not in EXT_GPX:
        raise ErrorPlan('El track debe ser un fichero GPX.')
    if hoja and eh not in EXT_HOJA:
        raise ErrorPlan('La hoja de ruta debe ser PDF, ODT, ODS, XLSX o CSV.')
    pid = f'{datetime.now():%Y%m%d-%H%M%S}-{secrets.token_hex(3)}'
    d = os.path.join(PLANES, pid)
    os.makedirs(os.path.join(d, 'entrada'))
    rg = _nombre_seguro(gpx.filename, eg)
    rh = _nombre_seguro(hoja.filename, eh) if hoja else None
    if rg == rh:
        rh = 'hoja_' + rh
    gpx.save(os.path.join(d, 'entrada', rg))
    if hoja:
        hoja.save(os.path.join(d, 'entrada', rh))
    _estado(d, fase='analizando', creado=datetime.now().isoformat(timespec='seconds'), inicio_analizar=datetime.now().isoformat(timespec='seconds'), gpx=rg, hoja=rh,
            nombre=os.path.splitext(gpx.filename)[0][:80], gpx_original=os.path.basename(gpx.filename)[:120],
            hoja_original=os.path.basename(hoja.filename)[:120] if hoja else '', evento=evento)
    _lanzar(d, 'analizar')
    return pid


def _lanzar(d, orden):
    """Proceso aparte, con su registro; sobrevive a la petición, no a VenB (se marca como interrumpido)."""
    try:
        os.remove(os.path.join(d, DETENER))
    except OSError:
        pass
    log = open(os.path.join(d, 'registro.txt'), 'a', encoding='utf-8')
    log.write(f'\n== {orden} {datetime.now():%d/%m/%Y %H:%M:%S}\n')
    log.flush()
    opciones = {'creationflags': subprocess.CREATE_NO_WINDOW} if os.name == 'nt' else {}
    p = subprocess.Popen([sys.executable, os.path.abspath(__file__), orden, d], stdout=log, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL,
                         cwd=AQUI, env=dict(os.environ, PYTHONIOENCODING='utf-8', PYTHONUNBUFFERED='1', GENERADOR_CACHE=CACHE, MPLBACKEND='Agg'), **opciones)
    log.close()
    _procesos[d] = p
    _latir(d)


def en_marcha(d):
    """¿Hay un análisis o una generación en marcha? Si lo lanzó esta VenB, se pregunta al proceso; si no (VenB se
    cerró y se volvió a abrir, o hay otra VenB, como VenB Rutas, sobre los mismos datos), por su latido reciente."""
    p = _procesos.get(d)
    if p is not None:
        return p.poll() is None
    try:
        return datetime.now().timestamp() - os.path.getmtime(os.path.join(d, 'latido.txt')) < LATIDO_S * 4
    except OSError:
        return False


def detener(pid):
    """Detiene el análisis o la generación en marcha. Vale aunque el proceso no sea de esta VenB (se reabrió): el
    proceso vigila DETENER cada segundo y termina; si es de esta VenB, además se termina directamente.
    Lo descargado (teselas, altitudes, OpenStreetMap) queda en la caché: al repetir, sigue desde ahí."""
    d = _carpeta(pid)
    e = _leer(d, 'estado.json', {})
    fase = e.get('fase')
    if fase not in ('analizando', 'generando'):
        raise ErrorPlan('No hay ningún proceso en marcha en este plan.')
    with open(os.path.join(d, DETENER), 'w', encoding='utf-8') as f:
        f.write(datetime.now().isoformat(timespec='seconds'))
    try:     # detenido el análisis, no se genera después
        os.remove(os.path.join(d, GENERAR_DESPUES))
    except OSError:
        pass
    p = _procesos.get(d)
    if p is not None and p.poll() is None:
        p.terminate()
        try:
            p.wait(10)
        except subprocess.TimeoutExpired:
            p.kill()
    else:       # proceso de otra VenB: se espera a que lo vea (como mucho, unos segundos)
        for _ in range(30):
            if not en_marcha(d) or not os.path.exists(os.path.join(d, 'latido.txt')):
                break
            time.sleep(0.2)
    try:
        os.remove(os.path.join(d, 'latido.txt'))
    except OSError:
        pass
    _procesos.pop(d, None)
    with open(os.path.join(d, 'registro.txt'), 'a', encoding='utf-8') as f:
        f.write(f'\n== detenido {datetime.now():%d/%m/%Y %H:%M:%S}\n')
    if fase == 'generando':
        _estado(d, fase='listo', error=None, detenido='generar')
    elif os.path.exists(os.path.join(d, 'analisis.json')):
        _estado(d, fase='listo', error=None, detenido='analizar')
    else:
        _estado(d, fase='error', error='Has detenido el análisis. Lo que ya se había descargado queda guardado: '
                                       'vuelve a subir la ruta para seguir desde ahí.')


def estado(pid):
    d = _carpeta(pid)
    e = _leer(d, 'estado.json', {})
    # un proceso que ya no corre (VenB cerrada durante el proceso o fallo grave) no puede seguir «analizando»
    if e.get('fase') in ('analizando', 'generando') and not en_marcha(d):
        e = _leer(d, 'estado.json', {})     # pudo terminar justo ahora
        p = _procesos.get(d)
        if e.get('fase') in ('analizando', 'generando') and (p is None or p.returncode not in (0, None)):
            e = _estado(d, fase='error' if e['fase'] == 'analizando' else 'listo',
                        error='El proceso se interrumpió. Vuelve a intentarlo.' if p is None else 'El proceso terminó con un error.')
    e['id'] = pid
    e['registro'] = registro(d)
    return e


def registro(d, lineas=12):
    try:
        with open(os.path.join(d, 'registro.txt'), encoding='utf-8', errors='replace', newline='') as f:
            texto = f.read()[-20000:]
    except OSError:
        return ''
    # las barras de progreso usan \r: solo cuenta la última versión de cada línea
    filas = [l.split('\r')[-1] for l in texto.split('\n')]
    return '\n'.join(l for l in filas if l.strip())[-3000:].split('\n')[-lineas:]


def enlazar_evento(pid, evento):
    """Une un plan con un evento del calendario de VenB (None lo desune)."""
    _estado(_carpeta(pid), evento=evento)


def lista():
    if not os.path.isdir(PLANES):
        return []
    planes = []
    for pid in sorted(os.listdir(PLANES), reverse=True):
        try:
            e = estado(pid)
        except KeyError:
            continue
        a = _leer(os.path.join(PLANES, pid), 'analisis.json', {}) or {}
        e.update(total_km=a.get('total_km'), total_asc=a.get('total_asc'), salida=(_leer(os.path.join(PLANES, pid), 'parametros.json', {}) or {}).get('salida') or a.get('salida'))
        planes.append(e)
    return planes


def borrar(pid):
    d = _carpeta(pid)
    if en_marcha(d):
        raise ErrorPlan('Este plan se está procesando: espera a que termine.')
    shutil.rmtree(d)


def analisis(pid):
    return _leer(_carpeta(pid), 'analisis.json')


def migrar_parametros(p):
    """Parámetros guardados antes de la 3.58 al formato nuevo. Devuelve (p, cambiado).
    - Tiempo límite personal (`limite_personal`) en brevet, SB o SR: el límite vuelve a ser el oficial; si el personal era
      menor, pasa a tiempo objetivo (recalcula la velocidad); si era mayor, se quita con un aviso.
    - Llegada prevista de Etapas: pasa a tiempo objetivo (horas desde la salida)."""
    if not p:
        return p, False
    cambiado = False
    # 4.02: «Ruta para una web» y «Llevar en el móvil» pasan a ser casillas; los planes anteriores con página interactiva las tenían
    if 'salidas_402' not in p:
        if 'web' in (p.get('salidas') or []):
            p['salidas'] = list(p['salidas']) + [s for s in NECESITAN_WEB if s not in p['salidas']]
        p['salidas_402'] = True
        cambiado = True
    if 'sin_salida' not in p:
        p.setdefault('sin_salida', False)
        p.setdefault('sin_limite', False)
        p.setdefault('objetivo_h', None)
        p.setdefault('vel_objetivo', False)
        cambiado = True
    if p.get('limite_personal'):
        from generador.datos import LIMITE_SR600, limite_oficial
        mod, dist = p.get('modalidad'), p.get('distancia_brm')
        if mod == 'brevet' and dist == 1200:
            mod = p['modalidad'] = 'sb'
        oficial = LIMITE_SR600 if mod == 'sr' else limite_oficial(dist) if mod in ('brevet', 'sb') and dist else None
        lim = p.get('limite_h')
        if oficial and lim:
            if lim < oficial - 0.01:
                p['objetivo_h'], p['vel_objetivo'] = lim, True
                p['aviso_migracion'] = (f'Este plan tenía un tiempo límite personal de {_hm(lim)}: ahora es el tiempo objetivo, '
                                        f'y el límite vuelve a ser el oficial ({_hm(oficial)}).')
            else:
                p['aviso_migracion'] = (f'Este plan tenía un tiempo límite personal de {_hm(lim)}, mayor que el oficial: '
                                        f'se ha quitado y el límite vuelve a ser el oficial ({_hm(oficial)}).')
            p['limite_h'] = oficial
        p['limite_personal'] = False
        cambiado = True
    p.pop('limite_personal', None)
    e = p.get('etapas') or {}
    if e.get('llegada'):
        try:
            h = (datetime.fromisoformat(e['llegada'][:16]) - datetime.fromisoformat(str(p.get('salida'))[:16])).total_seconds() / 3600
            if h > 0 and not p.get('objetivo_h'):
                p['objetivo_h'], p['vel_objetivo'] = round(h, 4), True
        except (TypeError, ValueError):
            pass
        e['llegada'] = None
        cambiado = True
    return p, cambiado


def _hm(h):
    m = int(round(h * 60))
    return f'{m // 60}:{m % 60:02d} h'


def parametros(pid):
    d = _carpeta(pid)
    p, cambiado = migrar_parametros(_leer(d, 'parametros.json'))
    if cambiado and not en_marcha(d):
        _escribir(d, 'parametros.json', p)
    return p


def ficheros(pid):
    d = os.path.join(_carpeta(pid), 'salida')
    if not os.path.isdir(d):
        return []
    return sorted((f for f in os.listdir(d) if os.path.isfile(os.path.join(d, f)) and not f.endswith('.zip')), key=_orden_fichero)


def _orden_fichero(f):
    orden = ['tabla', 'infografia', 'ficha_club', 'ficha_basica', 'tiempo_ruta', 'mapa_ilustrado', 'mapa_personal', 'mapa_tronos', 'ruta_interactiva']
    return next((i for i, o in enumerate(orden) if f.startswith(o)), 9), f


TITULOS_DOC = [('tabla', 'Tabla de tiempos'), ('infografia', 'Infografía - Plan de Ruta'), ('ficha_club', 'Ficha «versión club»'),
               ('ficha_basica', 'Ficha básica'),
               ('tiempo_ruta', 'Tiempo previsto'),
               ('mapa_ilustrado', 'Mapa ilustrado (Al-Ballut)'),
               ('mapa_personal', 'Mapa personal'), ('mapa_tronos', 'Mapa «Juego de Tronos»'), ('ruta_interactiva', 'Página interactiva'),
               ('video_ruta', 'Vídeo de la ruta'), ('video_3d', 'Vídeo 3D')]
FORMATOS = {'.png': 'PNG', '.pdf': 'PDF', '.xlsx': 'Excel', '.html': 'HTML', '.gpx': 'GPX', '.webm': 'WebM', '.mov': 'MOV', '.mp4': 'MP4'}
PDF_COMPLETA = 'infografia_completa.pdf'     # generador/web.py


def documentos(pid):
    """Ficheros generados agrupados por documento (mapa_personal.png y .pdf → «Mapa personal»), en el orden de la página:
    [{'titulo', 'imagen' (PNG para la vista previa o None), 'gpx' (bool), 'ficheros': [(formato, nombre)]}]."""
    grupos = {}
    for f in ficheros(pid):
        base, ext = os.path.splitext(f)
        if f == PDF_COMPLETA:       # las hojas de la infografía juntas, para la página interactiva: no es otro documento
            continue
        grupos.setdefault(base, []).append((FORMATOS.get(ext.lower(), ext[1:].upper()), f))
    docs = []
    n_info = sum(b.startswith('infografia_') for b in grupos)
    for base, fs in grupos.items():
        titulo = next((t for k, t in TITULOS_DOC if base.startswith(k)), base)
        if base.startswith('infografia_') and n_info > 1:     # solo si ocupa varias hojas (ida y vuelta)
            titulo += f" (hoja {base.split('_', 1)[1]} de {n_info})"
        gpx = base.endswith('_WP') and any(n.endswith('.gpx') for _, n in fs)
        if gpx:
            titulo = 'Ruta con waypoints (GPX)'
        docs.append({'titulo': titulo, 'base': base, 'gpx': gpx, 'imagen': next((n for _, n in fs if n.endswith('.png')), None),
                     'ficheros': sorted(fs, key=lambda x: list(FORMATOS.values()).index(x[0]) if x[0] in FORMATOS.values() else 9)})
    # Arriba, los grandes con vista previa (infografías y mapas); abajo, los pequeños: la ruta con waypoints primero
    return sorted(docs, key=lambda d: (not d['imagen'], not d['gpx']))


def _escribir_gpx(d, plan=None):
    """Escribe salida/<prefijo>_<SALIDA>_WP.gpx con los puntos actuales del plan (los de la hoja y los añadidos a mano).
    Se rehace en cada análisis (también al guardar puntos editados), no solo al generar, para que el GPX descargable
    tenga siempre los últimos waypoints. Sin plan calculado, lo calcula desde el análisis (planes anteriores a la 3.40)."""
    from types import SimpleNamespace
    from generador.web import gpx_waypoints
    a = _leer(d, 'analisis.json')
    p = _leer(d, 'parametros.json') or {}
    if plan is None:
        from generador.datos import calcular, leer_gpx, leer_waypoints, puntos_de_lista
        gpx = os.path.join(d, 'entrada', _leer(d, 'estado.json', {})['gpx'])
        plan = calcular(leer_gpx(gpx), puntos_de_lista(a['puntos']), datetime.now(), a.get('limite_h') or 1, 0, {}, {}, (),
                        'auto', 3.0, '', leer_waypoints(gpx))
    regla = regla_de(p or {'modalidad': a.get('modalidad'), 'distancia_brm': a.get('distancia_brm')})
    nombre, texto = gpx_waypoints(SimpleNamespace(cfg={'regla': regla}), plan)
    salida = os.path.join(d, 'salida')
    os.makedirs(salida, exist_ok=True)
    for viejo in glob.glob(os.path.join(salida, '*_WP.gpx')):
        os.remove(viejo)
    with open(os.path.join(salida, nombre), 'w', encoding='utf-8') as f:
        f.write(texto)


def trazado(pid, paso_m=40):
    """Track del plan para elegir puntos en el mapa: [[lat, lon, km del GPX]] cada `paso_m` como mínimo.
    Los km se cuentan como en generador/datos.leer_gpx (distancia acumulada entre los puntos del fichero)."""
    import xml.etree.ElementTree as ET
    import numpy as np
    from generador.datos import _haversine
    d = _carpeta(pid)
    raiz = ET.parse(os.path.join(d, 'entrada', _leer(d, 'estado.json', {})['gpx'])).getroot()
    pre = raiz.tag.split('}')[0] + '}' if raiz.tag.startswith('{') else ''
    pts = [(float(x.get('lat')), float(x.get('lon'))) for x in raiz.iter(f'{pre}trkpt')] or \
          [(float(x.get('lat')), float(x.get('lon'))) for x in raiz.iter(f'{pre}rtept')]
    if len(pts) < 2:
        return []
    lat, lon = np.array(pts).T
    km = np.concatenate([[0.0], np.cumsum(_haversine(lat[:-1], lon[:-1], lat[1:], lon[1:]))]) / 1000
    salida, ultimo = [], -1.0
    for i in range(len(km)):
        if km[i] - ultimo >= paso_m / 1000 or i == len(km) - 1:
            salida.append([round(float(lat[i]), 5), round(float(lon[i]), 5), round(float(km[i]), 3)])
            ultimo = km[i]
    return salida


def asegurar_gpx(pid):
    """Planes analizados sin GPX con waypoints (anteriores a la 3.40): se crea al abrirlos."""
    d = _carpeta(pid)
    if en_marcha(d) or not _leer(d, 'analisis.json') or glob.glob(os.path.join(d, 'salida', '*_WP.gpx')):
        return
    try:
        _escribir_gpx(d)
    except Exception:
        pass


def fichero(pid, nombre):
    if nombre != os.path.basename(nombre) or nombre.startswith('.'):
        raise KeyError(nombre)
    ruta = os.path.join(_carpeta(pid), 'salida', nombre)
    if not os.path.isfile(ruta):
        raise KeyError(nombre)
    return ruta


def zip_salida(pid):
    d = _carpeta(pid)
    nombre = _nombre_seguro(_leer(d, 'estado.json', {}).get('nombre') or 'ruta', '.zip')
    ruta = os.path.join(d, 'salida', nombre)
    with zipfile.ZipFile(ruta, 'w', zipfile.ZIP_DEFLATED) as z:
        for f in ficheros(pid):
            z.write(os.path.join(d, 'salida', f), f)
    return ruta


MARCA_FICHA = ('const FICHA = false;', 'const FICHA = true;')   # en generador/web.py
MARCA_APP = 'const APP = null;'                                  # en generador/web.py
# VenB móvil (PWA): una sola aplicación, en la web de VenB; las rutas de otras webs las lee por su dirección (?url=)
APP_EN_RUTA = 'https://www.vivirenbici.es/uploads/rutas/app/'
SITIO_APP = 'vivirenbici.es/uploads/rutas'        # rutas publicadas junto a la aplicación: ?ruta=<carpeta> y rutas.json
# 4.34: movil.php, en la carpeta de la ruta, da a VenB móvil ruta.json con permiso para leerlo desde otra web (antes, un
# .htaccess: con AllowOverride None o nginx delante no hace nada, y si no se permite «Header» da error 500 en la carpeta)
MOVIL_PHP = 'movil.php'                           # en generador/


def _normal(url):
    return re.sub(r'^https?://(www\.)?', '', (url or '').strip()).rstrip('/')


def es_sitio_app(base_url=None):
    """¿Se publican las rutas junto a VenB móvil (la web de vivirenbici.es)?"""
    base_url = R.ajustes().get('plan_web_base') if base_url is None else base_url
    return _normal(base_url) == SITIO_APP


def url_app(pid, base_url=None):
    """Dirección de VenB móvil con esta ruta, o None si no se sabe dónde se publicará (la página la calcula entonces)."""
    base_url = (R.ajustes().get('plan_web_base') if base_url is None else base_url) or ''
    if not base_url:
        return None
    if es_sitio_app(base_url):
        return f'{APP_EN_RUTA}?ruta={carpeta_web(pid)}'
    from urllib.parse import quote
    return f"{APP_EN_RUTA}?url={quote(base_url.rstrip('/') + '/' + carpeta_web(pid) + '/ruta.json', safe='')}"


def url_pagina(pid, base_url=None):
    """Dirección de la página de la ruta publicada, con #llevar (abre «Llevar en el móvil»), o None si no se sabe."""
    base_url = (R.ajustes().get('plan_web_base') if base_url is None else base_url) or ''
    return f"{base_url.rstrip('/')}/{carpeta_web(pid)}/#llevar" if base_url else None


def _qr_svg(texto):
    try:
        import io
        import segno
        buf = io.BytesIO()
        segno.make(texto, error='m').save(buf, kind='svg', scale=6, border=2, xmldecl=False, svgns=True)
        return buf.getvalue().decode('utf-8')
    except Exception:
        return ''



CARPETA_WEB = 'carpeta_web.json'    # nombre de carpeta elegido a mano para «Ruta para una web» (4.15)
# lo que acepta propuestas/listado.php del blog: letras sin tilde, números, «.», «_» y «-», sin espacios ni punto inicial
CARPETA_VALIDA = re.compile(r'[A-Za-z0-9_-][A-Za-z0-9._-]{0,59}')


def carpeta_web(pid):
    """Nombre de la carpeta para publicar la ruta en una web: el elegido en «Ruta para una web» o, si no, el nombre
    del plan limpio: «castillo-collados-de-frailes»."""
    d = _carpeta(pid)
    propia = (_leer(d, CARPETA_WEB) or {}).get('carpeta')
    if isinstance(propia, str) and CARPETA_VALIDA.fullmatch(propia):
        return propia
    return carpeta_web_automatica(pid)


def carpeta_web_automatica(pid):
    d = _carpeta(pid)
    nombre = (_leer(d, 'parametros.json') or {}).get('nombre') or _leer(d, 'estado.json', {}).get('nombre') or 'ruta'
    base = unicodedata.normalize('NFKD', nombre).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', base).strip('-')[:60] or 'ruta'


def poner_carpeta_web(pid, nombre):
    """Guarda el nombre de carpeta elegido para «Ruta para una web». Sin espacios ni caracteres que la web no acepte:
    con ellos, la ruta no aparecería en la página de eventos y propuestas ni en VenB móvil."""
    d = _carpeta(pid)
    nombre = (nombre or '').strip()
    if not CARPETA_VALIDA.fullmatch(nombre):
        raise ErrorPlan(f'El nombre de la carpeta «{nombre}» no vale: usa solo letras sin tilde ni «ñ», números, guiones (-), '
                        'guiones bajos (_) y puntos, sin espacios, sin empezar por punto y con 60 caracteres como máximo. '
                        'Si no, la ruta no aparecerá en la página de eventos ni en VenB móvil.')
    if nombre == carpeta_web_automatica(pid):
        try: os.remove(os.path.join(d, CARPETA_WEB))
        except OSError: pass
    else:
        _escribir(d, CARPETA_WEB, {'carpeta': nombre})
    return nombre


SCRIPT_INSERTAR = 'venb-insertar.js'     # en generador/; va en la raíz del ZIP de «Ruta para una web»


def codigo_iframe(pid, base_url=None):
    """Código para insertar la ruta en otra web. Sin dirección base (ajuste plan_web_base), con un marcador."""
    base_url = (R.ajustes().get('plan_web_base') if base_url is None else base_url) or ''
    # venb-insertar.js (en la carpeta de rutas, junto a las de cada ruta) ajusta el alto del iframe al de la página, que se lo
    # envía con postMessage: sin desplazamiento interno. Una sola línea de script por página sirve para todas sus rutas;
    # las mejoras llegan al sustituir el fichero, sin tocar la web. Si la web no admite scripts, queda el alto fijo.
    base = base_url.rstrip('/') + '/' if base_url else 'https://TU-WEB/CARPETA/'
    url = base + carpeta_web(pid) + '/'
    return (f'<iframe src="{url}" title="Ruta" class="venb-ruta" style="width:100%;height:1600px;border:0" loading="lazy" '
            f'allow="fullscreen"></iframe>\n<p><a href="{url}" target="_blank" rel="noopener">Abrir la ruta a pantalla completa</a></p>\n'
            f'<script src="{base}{SCRIPT_INSERTAR}" defer></script>')


MAPAS_WEB = [('infografia', 'Infografía - Plan de ruta (PDF)'), ('ficha_club.pdf', 'Ficha de club (PDF)'), ('ficha_basica.pdf', 'Ficha básica (PDF)'),
             ('mapa_personal.pdf', 'Ilustración personalizada (PDF)'),
             ('mapa_ilustrado.pdf', 'Mapa ilustrado Al-Ballut (PDF)'), ('mapa_tronos.pdf', 'Mapa «Juego de Tronos» (PDF)')]
CSS_CABECERA = (
    '.venb-cab{font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#222;margin:.4rem 0 1.2rem}'
    '.venb-cab *{box-sizing:border-box}.venb-cab .datos{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:.6rem;margin:0 0 .8rem}'
    '.venb-cab .dato{border:1px solid #e3e3e3;border-radius:4px;padding:.45rem .7rem;background:#fff}'
    '.venb-cab .dato span{display:block;color:#666;font-size:.8rem}.venb-cab .dato b{font-size:1.2rem}'
    '.venb-cab .dato small{display:block;color:#666;font-size:.78rem}'
    '.venb-cab .acciones{display:flex;flex-wrap:wrap;gap:.6rem;align-items:flex-start}'
    '.venb-cab .boton{display:inline-block;padding:.5rem .9rem;border-radius:4px;font-weight:600;text-decoration:none;'
    'background:#fff;color:#1d5fa8;border:1px solid #1d5fa8;cursor:pointer;line-height:1.3}'
    '.venb-cab a.boton.principal{background:#1d5fa8;color:#fff}'
    '.venb-cab details{position:relative;margin:0}.venb-cab summary{list-style:none;display:inline-block}'
    '.venb-cab summary::-webkit-details-marker{display:none}.venb-cab summary:after{content:" ▾"}'
    '.venb-cab details[open] summary:after{content:" ▴"}'
    '.venb-cab details ul{position:absolute;z-index:30;top:calc(100% + .35rem);left:0;background:#fff;border:1px solid #d6d6d6;'
    'border-radius:6px;box-shadow:0 6px 18px rgba(0,0,0,.16);padding:.4rem 0;margin:0;list-style:none;min-width:17rem}'
    '.venb-cab details li{margin:0;padding:.35rem .9rem;list-style:none}.venb-cab details li:hover{background:#f4f7fb}'
    '.venb-cab details li a{color:#1d5fa8;text-decoration:none}.venb-cab .subidas ul{width:min(28rem,88vw);max-height:60vh;overflow:auto}'
    '.venb-cab .nota{display:block;color:#666;font-size:.82rem}'
    '.venb-cab .cat{display:inline-block;min-width:2.4em;text-align:center;font-size:.75rem;font-weight:600;padding:.05em .4em;'
    'border-radius:3px;color:#fff;margin-left:.3rem}.venb-cab .ce{background:#5b1a1a}.venb-cab .c1{background:#b3261e}'
    '.venb-cab .c2{background:#d9651b}.venb-cab .c3{background:#c99a12}.venb-cab .c4{background:#4f8a3a}'
    '@media(max-width:600px){.venb-cab details ul{position:static;box-shadow:none;margin-top:.4rem}}')
# cierra el menú abierto al pulsar fuera; sin corchetes (algunos editores, como Divi, los toman por shortcodes)
JS_CABECERA = ("document.addEventListener('click',function(e){document.querySelectorAll('.venb-cab details').forEach("
               "function(d){if(!d.contains(e.target))d.open=false;});});")


def cabecera_web(pid, url=None):
    """Fragmento HTML para poner encima de la ruta en una página web (un bloque «HTML personalizado»): datos técnicos
    (distancia, desnivel, altitud máxima, pendiente máxima en 1 km, subidas puntuables) y tres botones: Mapa
    interactivo, Descargar (GPX y los PDF generados) y Subidas de la ruta (las que detecta VenB, con su categoría)."""
    import html as H
    import numpy as np
    from generador.puertos import pendiente_maxima
    d = _carpeta(pid)
    a = _leer(d, 'analisis.json')
    carpeta = carpeta_web(pid)
    if url is None:
        base = (R.ajustes().get('plan_web_base') or '').rstrip('/')
        # sin la dirección de la web en Ajustes, un marcador que hay que cambiar (como en el código del iframe)
        url = f'{base}/{carpeta}/' if base else f'https://TU-WEB/CARPETA/{carpeta}/'
    p = np.array(a['perfil'], dtype=float)
    km, ele = p[:, 0], p[:, 1]
    cats = {'E': ('Especial', 'ce'), '1': ('1.ª', 'c1'), '2': ('2.ª', 'c2'), '3': ('3.ª', 'c3')}
    subidas = [s for s in _subidas(d, a)[0] if s.get('cat') in cats]     # las que puntúan, como en la ficha de club
    n = lambda x, dec=1: f'{x:.{dec}f}'.replace('.', ',')
    ent = lambda x: f'{round(x):,}'.replace(',', '.')
    cuenta = [(c, sum(s['cat'] == c for s in subidas)) for c in 'E123']
    desglose = ', '.join((f'{k}× ' if k > 1 else '') + cats[c][0] for c, k in cuenta if k)
    dato = lambda et, val, extra='': f'<div class="dato"><span>{et}</span><b>{val}</b>{extra}</div>'
    datos = (dato('Distancia', f"{n(a['total_km'])} km") + dato('Desnivel acumulado', f"{ent(a['total_asc'])} m")
             + dato('Altitud máxima', f'{ent(ele.max())} m')
             + dato('Pendiente máx. (1 km)', f'{n(pendiente_maxima(km, ele, 0, km[-1], 1.0))} %')
             + dato('Subidas puntuables', str(len(subidas)), f'<small>{desglose}</small>' if subidas else ''))
    sal = os.path.join(d, 'salida')
    descargas = [f'<li><a href="{url}{carpeta}.gpx" download>Track (GPX)</a></li>'] if glob.glob(os.path.join(sal, '*_WP.gpx')) else []
    for f, texto in MAPAS_WEB:
        if f == 'infografia':
            f = 'infografia_1.pdf' if os.path.isfile(os.path.join(sal, 'infografia_1.pdf')) else None
        if f and os.path.isfile(os.path.join(sal, f)):
            descargas.append(f'<li><a href="{url}{f}" target="_blank" rel="noopener">{texto}</a></li>')
    li = ''.join(f'<li>Subida del km {n(s["km0"])}<span class="cat {cats[s["cat"]][1]}">{cats[s["cat"]][0]}</span>'
                 f'<span class="nota">{n(s["km1"] - s["km0"])} km · coeficiente {s["coef"]}</span></li>' for s in subidas)
    html = (f'<style>{CSS_CABECERA}</style><div class="venb-cab"><div class="datos">{datos}</div><div class="acciones">'
            f'<a class="boton principal" href="{url}" target="_blank" rel="noopener">Mapa interactivo</a>'
            + (f'<details><summary class="boton">Descargar</summary><ul>{"".join(descargas)}</ul></details>' if descargas else '')
            + (f'<details class="subidas"><summary class="boton">Subidas de la ruta ({len(subidas)})</summary><ul>{li}</ul></details>' if subidas else '')
            + f'</div></div><script>{JS_CABECERA}</script>')
    return html.replace('[', '&#91;').replace(']', '&#93;') if '[' in html else html


def exportar_web(pid, ficha=True):
    """ZIP para publicar la página interactiva en una web: <carpeta>/index.html (autónomo: datos y logo dentro) y
    LEEME.txt con el código para insertarla. Con ficha, tiempos desde la salida, sin fecha, cierres ni márgenes."""
    d = _carpeta(pid)
    origen = os.path.join(d, 'salida', 'ruta_interactiva.html')
    if not os.path.isfile(origen):
        raise ErrorPlan('Primero genera la página interactiva (casilla «Página interactiva» y «Generar»).')
    with open(origen, encoding='utf-8') as f:
        html = f.read()
    if ficha:
        if MARCA_FICHA[0] not in html:
            raise ErrorPlan('Esta página interactiva es de una versión anterior de VenB: vuelve a generarla para exportarla como ficha.')
        html = html.replace(MARCA_FICHA[0], MARCA_FICHA[1], 1)
    carpeta = carpeta_web(pid)
    app = url_app(pid) if es_sitio_app() else None    # enlace directo (?ruta=) solo junto a la aplicación; si no, postMessage
    pagina = url_pagina(pid)
    video = 'video_ruta.mp4' if os.path.isfile(os.path.join(d, 'salida', 'video_ruta.mp4')) else None
    if MARCA_APP in html:     # botón «Llevar en el móvil» (con QR de la página para abrirla desde el ordenador si se sabe la dirección)
        html = html.replace(MARCA_APP, 'const APP = ' + json.dumps({'base': APP_EN_RUTA, 'url': app, 'pagina': pagina, 
                                                                    'qr': _qr_svg(pagina) if pagina else None})
                            .replace('</', '<\\/') + ';', 1)
    pdf = re.search(r'"infografia": "([^"]+\.pdf)"', html)
    pdf = pdf.group(1) if pdf and os.path.isfile(os.path.join(d, 'salida', pdf.group(1))) else None
    leeme = (f'Ruta para publicar en una web\n\n'
             f'1. Sube la carpeta «{carpeta}» completa a tu alojamiento web (por FTP o con el administrador de archivos), '
             'por ejemplo dentro de una carpeta «rutas».\n'
             f'2. Comprueba que se abre en el navegador: https://tu-web/rutas/{carpeta}/\n'
             '3. Para insertarla en una página o entrada, pega este código en un bloque HTML (en WordPress, bloque «HTML personalizado»), '
             'cambiando la dirección si hace falta:\n\n' + codigo_iframe(pid) + '\n\n'
             f'4. Sube también «{SCRIPT_INSERTAR}» a la misma carpeta «rutas» (una sola vez para todas las rutas; con cada versión '
             'nueva de VenB, sustitúyelo). Ajusta el alto de cada ruta en la página para que no haya que desplazarse dentro de ella. '
             'Si en una página hay varias rutas, basta con una línea <script>; repetirla no hace daño. Sin él, la ruta se ve igual, '
             'con el alto fijo del código.\n\n'
             'Si generaste la infografía o las fichas (de club y básica), sus PDF van en la misma carpeta (botones «Infografía (PDF)», '
             '«Ficha de club (PDF)» y «Ficha básica (PDF)» de la página): súbelos con ella. '
             'Si generaste el vídeo animado en MP4, va también (video_ruta.mp4), por si quieres ponerlo en tu web. '
             f'La carpeta lleva también el track ({carpeta}.gpx) y los mapas en PDF que generaste, para descargarlos, y '
             '«cabecera.html»: un bloque para poner encima de la ruta en tu página (datos técnicos y botones Mapa interactivo, '
             'Descargar y Subidas de la ruta). Abre cabecera.html con un editor de texto, copia todo y pégalo en un bloque '
             '«HTML personalizado» (en Divi, un módulo «Código»). '
             'La página lleva además el botón «Llevar en el móvil», que abre la ruta en VenB móvil, la aplicación para el '
             f'móvil ({APP_EN_RUTA}): sirve para saber dónde estás y cuánto falta, también sin cobertura. La página le pasa '
             'la ruta directamente a la aplicación. En algunos móviles con VenB móvil instalada eso no es posible, y la '
             'aplicación la lee de tu web: para eso están «ruta.json» y «movil.php» en la carpeta. Súbelos con lo demás. '
             'Hacen falta un alojamiento con PHP (lo habitual) y una dirección https. La carpeta de rutas puede llamarse como '
             'quieras, pero en WordPress no la pongas dentro de «wp-content/uploads»: muchas webs bloquean ahí el PHP. Para '
             f'comprobarlo, abre https://tu-web/rutas/{carpeta}/movil.php: deben salir los datos de la ruta (mucho texto). '
             'Si algo falla, la página ofrece además descargar el archivo de la ruta '
             'para abrirlo en la aplicación. Con la dirección de tu web en Ajustes de VenB, el botón muestra en el '
             'ordenador un código QR que abre esta página en el móvil.\n\n'
             'La página es un único fichero: el track, los puntos y el logo van dentro. El mapa base se carga de los servidores '
             'del IGN (España) o de OpenStreetMap/OpenTopoMap, que piden no abusar: para mucho tráfico, mejor el mapa del IGN.\n')
    datos_ruta = _datos_app(html, ficha)
    if datos_ruta is not None and not datos_ruta.get('ficha_club') and os.path.isfile(os.path.join(d, 'salida', 'ficha_club.pdf')):
        datos_ruta['ficha_club'] = 'ficha_club.pdf'    # páginas generadas antes de la 4.19: VenB móvil y la lista de eventos
    publicadas = _publicadas(carpeta, datos_ruta) if datos_ruta and es_sitio_app() else None
    ruta = os.path.join(d, f'web_{carpeta}.zip')
    with zipfile.ZipFile(ruta, 'w', zipfile.ZIP_DEFLATED) as z0:
        z = _ZipWeb(z0)
        if datos_ruta:     # VenB móvil: datos de la ruta y permiso para leerlos desde la aplicación
            z.writestr(f'{carpeta}/ruta.json', json.dumps(datos_ruta, ensure_ascii=False, separators=(',', ':')))
            z.write(os.path.join(os.path.dirname(__file__), 'generador', MOVIL_PHP), f'{carpeta}/{MOVIL_PHP}')
        if publicadas:     # junto a la aplicación: la lista de rutas que ofrece
            z.writestr('rutas.json', json.dumps(publicadas, ensure_ascii=False, indent=0))
        z.writestr(f'{carpeta}/index.html', html)
        z.writestr(f'{carpeta}/LEEME.txt', leeme)
        if pdf:       # la infografía, junto a la página (enlace relativo; no va dentro del HTML)
            z.write(os.path.join(d, 'salida', pdf), f'{carpeta}/{pdf}')
        # para descargar desde la web: el track con waypoints y los mapas en PDF
        gpx = sorted(glob.glob(os.path.join(d, 'salida', '*_WP.gpx')))
        if gpx:
            z.write(gpx[0], f'{carpeta}/{carpeta}.gpx')
        for f, _ in MAPAS_WEB:
            if f.endswith('.pdf') and os.path.isfile(os.path.join(d, 'salida', f)):
                z.write(os.path.join(d, 'salida', f), f'{carpeta}/{f}')
        # 4.1: el vídeo de la ruta en MP4, si se generó, para la página de eventos y propuestas del blog (VenB móvil no
        # lo usa desde la 4.34: dibuja sus miniaturas)
        if video:
            z.write(os.path.join(d, 'salida', video), f'{carpeta}/{video}')
        z.writestr(f'{carpeta}/cabecera.html', cabecera_web(pid))
        z.write(os.path.join(os.path.dirname(__file__), 'generador', SCRIPT_INSERTAR), SCRIPT_INSERTAR)
    return ruta


class _ZipWeb:
    """ZIP para subir a una web con permisos de lectura para todos (644). Sin ellos, writestr deja 600 (solo el dueño)
    y z.write copia los del disco: al extraerlo en el servidor (Plesk, cPanel…), la web responde 403 (prohibido)."""
    def __init__(self, z):
        self.z = z

    def _poner(self, nombre, datos, fecha):
        zi = zipfile.ZipInfo(nombre, time.localtime(fecha)[:6])
        zi.compress_type = zipfile.ZIP_DEFLATED
        zi.external_attr = 0o100644 << 16
        self.z.writestr(zi, datos)

    def writestr(self, nombre, datos):
        self._poner(nombre, datos, time.time())

    def write(self, origen, nombre):
        with open(origen, 'rb') as f:
            self._poner(nombre, f.read(), os.path.getmtime(origen))


PUBLICADAS = os.path.join(PLANES, 'publicadas.json')   # rutas exportadas para una web: la lista de VenB móvil


def _datos_app(html, ficha):
    """Datos de la ruta para VenB móvil (ruta.json): los mismos que la página interactiva, sin el GPX (pesa)."""
    m = re.search(r'^const D = (\{.*\});$', html, re.M)
    if not m:
        return None
    try:
        D = json.loads(m.group(1).replace('<\\/', '</'))
    except ValueError:
        return None
    D.pop('gpx', None)
    D['ficha'] = bool(ficha)
    return D


def _publicadas(carpeta, D):
    """Añade (o actualiza) la ruta en la lista de rutas publicadas y la devuelve, de la más reciente a la más antigua."""
    lista = _leer(PLANES, 'publicadas.json', []) if os.path.exists(PUBLICADAS) else []
    # la lista publicada manda (se pudo exportar desde otra instalación): si no se puede leer, la de esta VenB
    try:
        import urllib.request
        with urllib.request.urlopen(APP_EN_RUTA.rstrip('/').rsplit('/', 1)[0] + '/rutas.json', timeout=8) as r:
            web = json.loads(r.read().decode('utf-8'))
        if isinstance(web, list):
            vistas = {x.get('carpeta') for x in web}
            lista = web + [x for x in lista if x.get('carpeta') not in vistas]
    except Exception:
        pass
    lista = [x for x in lista if x.get('carpeta') != carpeta]
    lista.insert(0, {'carpeta': carpeta, 'nombre': D.get('nombre'), 'km': round(D.get('total_km') or 0, 1),
                     'desnivel': round(D.get('total_asc') or 0), 'fecha': datetime.now().strftime('%Y-%m-%d')})
    _escribir(PLANES, 'publicadas.json', lista)
    return lista


def archivos_app(version=None):
    """Ficheros de VenB móvil (la carpeta app/ de la web de VenB, APP_EN_RUTA): scripts/app_en_ruta.py los empaqueta.
    Desde la 4.02 la aplicación lleva el número de versión de VenB (sin añadidos): la del blog es siempre la de una versión publicada."""
    if version is None:
        from version import VERSION as version
    origen = os.path.join(AQUI, 'generador', 'app')
    nombre = corto = 'VenB móvil'
    import html as h
    sale = {}
    for f in sorted(os.listdir(origen)):
        with open(os.path.join(origen, f), 'rb') as fh:
            datos = fh.read()
        if f in ('index.html', 'manifest.json', 'sw.js'):
            t = datos.decode('utf-8')
            t = (t.replace('__NOMBRE_APP__', h.escape(nombre) if f == 'index.html' else json.dumps(nombre)[1:-1])
                  .replace('__NOMBRE_CORTO__', json.dumps(corto)[1:-1]).replace('__VERSION__', version))
            datos = t.encode('utf-8')
        sale[f] = datos
    with open(os.path.join(AQUI, 'generador', 'tiempo.js'), 'rb') as fh:     # el mismo de la página interactiva
        sale['tiempo.js'] = fh.read()
    # icono propio de VenB móvil (4.06): el logotipo en una chincheta sobre un mapa, a sangre (sirve de «maskable»)
    from PIL import Image
    import io
    icono = Image.open(os.path.join(AQUI, 'generador', 'recursos', 'icono_movil.png')).convert('RGB')
    for lado in (180, 192, 512):      # 180: el icono de la pantalla de inicio del iPhone (apple-touch-icon)
        buf = io.BytesIO()
        icono.resize((lado, lado), Image.LANCZOS).save(buf, 'PNG', optimize=True)
        sale[f'icono-{lado}.png'] = buf.getvalue()
    return sale


def archivo_ruta(pid):
    """(nombre, texto) del archivo de la ruta para llevarla al móvil (VenB móvil, «Añadir una ruta»): <carpeta>.venb.json.
    Los datos de la página interactiva, como ficha si el plan no tiene hora de salida."""
    origen = os.path.join(_carpeta(pid), 'salida', 'ruta_interactiva.html')
    if not os.path.isfile(origen):
        raise ErrorPlan('Primero genera la página interactiva (casilla «Página interactiva» y «Generar»).')
    with open(origen, encoding='utf-8') as f:
        html = f.read()
    D = _datos_app(html, False)
    if not D:
        raise ErrorPlan('Esta página interactiva es de una versión anterior de VenB: vuelve a generarla.')
    D['ficha'] = (D.get('horario') or {}).get('salida') is False
    if es_plan_sr(pid):
        D['sr'] = True
    fotos = _fotos_para_movil(pid, D)
    if fotos:
        D['fotos'] = fotos
    return f'{carpeta_web(pid)}.venb.json', json.dumps(D, ensure_ascii=False, separators=(',', ':'))


# ------------------------------------------------------------------ fotos de los controles de una SR (4.38)
# <plan>/fotos/fotos.json: {'origen', 'lista': [{'id', 'n', 'texto', 'km', 'fichero', 'punto'?}]}. El control de cada foto se
# calcula al leer (los puntos pueden cambiar). 'propia': la subió el usuario suelta; no se pierde al buscar otras. 'pk': el km escrito a mano (de la hoja de ruta), que manda sobre el del texto y el del control. 'punto' (la clave, o '' para «ninguno») solo está si lo eligió el usuario.

EXT_FOTOS = ('.pdf', '.xlsx')
EXT_IMAGEN = ('.jpg', '.jpeg', '.png', '.webp')


def es_plan_sr(pid, a=None):
    p = parametros(pid) or {}
    return (p.get('modalidad') or (a or analisis(pid) or {}).get('modalidad')) == 'sr'


def fotos(pid):
    """{'origen', 'lista'} con el índice del punto de cada foto en 'i' (None: ningún control), o None si no hay fotos."""
    from generador.fotos_control import emparejar
    d = _carpeta(pid)
    F, a = _leer(os.path.join(d, 'fotos'), 'fotos.json'), _leer(d, 'analisis.json')
    if not F or not F.get('lista') or not a:
        return None
    ctrl = [(i, p) for i, p in enumerate(a['puntos']) if p['control']]
    claves = {_clave(p): i for i, p in enumerate(a['puntos'])}
    cs = [(p['control'], p['nombre'], p['km_hoja']) for _, p in ctrl]
    unicas = list({x['n']: x for x in F['lista'] if not x.get('propia')}.values())
    auto = dict(zip([x['n'] for x in unicas], emparejar(unicas, cs)))
    for x in F['lista']:
        j = emparejar([x], cs)[0] if x.get('propia') else auto[x['n']]
        x['i'] = ctrl[j][0] if j is not None else None
        if x.get('punto') == '':
            x['i'] = None
        elif x.get('punto') in claves:
            x['i'] = claves[x['punto']]
        suyo = a['puntos'][x['i']]['km_hoja'] if x['i'] is not None else None
        x['ver_km'] = next((k for k in (x.get('pk'), x['km'], suyo) if k is not None), None)
        x['km_control'] = suyo if suyo is not None and x['ver_km'] is not None and abs(x['ver_km'] - suyo) > 1 else None      # no coinciden
    return F


def _guardar_fotos(d, cs, origen):
    if not cs:
        raise ErrorPlan('No se han encontrado fotos de controles: cada una debe llevar un título como «Control 3» o «3 - Lugar».')
    f = os.path.join(d, 'fotos')
    nueva = f + '.nueva'
    shutil.rmtree(nueva, ignore_errors=True)
    os.makedirs(nueva)
    lista = []
    for x in (_leer(f, 'fotos.json') or {}).get('lista', []):       # las que subió el usuario siguen
        if x.get('propia') and os.path.isfile(os.path.join(f, x['id'] + '.jpg')):
            shutil.copyfile(os.path.join(f, x['id'] + '.jpg'), os.path.join(nueva, x['id'] + '.jpg'))
            lista.append(x)
    for c in cs:
        for k, img in enumerate(c['fotos']):
            fid = f"{c['n']:02d}{'abc'[k]}"
            with open(os.path.join(nueva, fid + '.jpg'), 'wb') as s:
                s.write(img)
            lista.append({'id': fid, 'n': c['n'], 'texto': c['texto'], 'km': c['km']})
    _escribir(nueva, 'fotos.json', {'origen': origen, 'version': secrets.token_hex(3), 'lista': lista})
    shutil.rmtree(f, ignore_errors=True)
    os.replace(nueva, f)
    return len(lista)


def anadir_fotos(pid, ficheros):
    """Añade fotos sueltas a las que haya. Devuelve (cuántas, [las que no se han podido leer])."""
    from generador.fotos_control import ErrorFotos, suelta
    ficheros = [f for f in ficheros if f and f.filename]
    if not ficheros:
        raise ErrorPlan('Elige una o varias fotos.')
    d = os.path.join(_carpeta(pid), 'fotos')
    F = _leer(d, 'fotos.json') or {'origen': '', 'version': secrets.token_hex(3), 'lista': []}
    if len(F['lista']) + len(ficheros) > 90:
        raise ErrorPlan('Son demasiadas fotos: como mucho, 90 en un plan.')
    os.makedirs(d, exist_ok=True)
    fallos, n = [], 0
    for f in ficheros:
        try:
            c = suelta(f.read(), f.filename)
        except ErrorFotos as ex:
            fallos.append(str(ex))
            continue
        fid, n = 'm' + secrets.token_hex(4), n + 1
        with open(os.path.join(d, fid + '.jpg'), 'wb') as s:
            s.write(c['fotos'][0])
        F['lista'].append({'id': fid, 'n': c['n'], 'texto': c['texto'], 'km': c['km'], 'propia': True})
    if n:
        _escribir(d, 'fotos.json', F)
    return n, fallos


def buscar_fotos(pid, url=None, fichero=None):
    """Saca las fotos de los controles de la web de la prueba o de un PDF o XLSX. Las que hubiera solo se cambian si hay otras."""
    from generador import fotos_control as FO
    d = _carpeta(pid)
    try:
        if fichero and fichero.filename:
            ext = os.path.splitext(fichero.filename)[1].lower()
            if ext not in EXT_FOTOS:
                raise ErrorPlan('Las fotos se leen de un PDF o de una hoja XLSX.')
            import tempfile
            with tempfile.TemporaryDirectory(prefix='venb-fotos-') as tmp:
                ruta = os.path.join(tmp, 'fotos' + ext)
                fichero.save(ruta)
                return _guardar_fotos(d, FO.de_archivo(ruta), os.path.basename(fichero.filename)[:120])
        if url and url.strip():
            return _guardar_fotos(d, FO.de_web(url), url.strip()[:400])
    except FO.ErrorFotos as ex:
        raise ErrorPlan(str(ex))
    except ErrorPlan:
        raise
    except Exception as ex:
        raise ErrorPlan(f'No se han podido leer las fotos ({ex}).')
    raise ErrorPlan('Escribe la dirección de la página de la prueba o elige un archivo.')


def _fotos_de_la_hoja(d, e):
    """Al analizar una SR sin fotos: las que traiga la propia hoja de ruta (la de Cádiz las lleva en su segunda hoja)."""
    hoja = os.path.join(d, 'entrada', e.get('hoja') or '')
    if os.path.splitext(hoja)[1].lower() not in EXT_FOTOS or os.path.exists(os.path.join(d, 'fotos', 'fotos.json')):
        return
    try:
        from generador.fotos_control import de_archivo
        cs = de_archivo(hoja)
        if cs:
            print(f'Fotos de los controles en la hoja de ruta: {_guardar_fotos(d, cs, e.get("hoja_original") or e["hoja"])}', flush=True)
    except Exception as ex:
        print(f'  aviso: no se han podido leer fotos de la hoja ({ex})', flush=True)


def fichero_foto(pid, fid):
    ruta = os.path.join(_carpeta(pid), 'fotos', fid + '.jpg')
    if not re.fullmatch(r'\d{2}[abc]|m[0-9a-f]{8}', fid) or not os.path.isfile(ruta):
        raise KeyError(fid)
    return ruta


def cambiar_foto(pid, fid, punto=None, borrar=False, texto=None, pk=None):
    """Asigna la foto a otro punto (su índice; '' para ninguno), cambia su texto o su km ('' para volver al de partida) o la quita."""
    d = os.path.join(_carpeta(pid), 'fotos')
    F, a = _leer(d, 'fotos.json'), _leer(_carpeta(pid), 'analisis.json')
    x = next((x for x in (F or {}).get('lista', []) if x['id'] == fid), None)
    if not x:
        raise ErrorPlan('Esa foto ya no está en el plan.')
    if borrar:
        F['lista'].remove(x)
        os.remove(os.path.join(d, fid + '.jpg'))
    elif pk is not None:
        if str(pk).strip():
            try:
                v = round(float(str(pk).replace(',', '.')), 2)
            except ValueError:
                v = -1
            if not 0 <= v <= a['puntos'][-1]['km_hoja'] + 5:
                raise ErrorPlan('El km de la foto no es un número dentro de la ruta.')
            x['pk'] = v
        else:
            x.pop('pk', None)
    elif texto is not None:
        from generador.fotos_control import _km
        x['texto'] = ' '.join(str(texto).split())[:300]
        x['km'] = _km(x['texto']) if x.get('propia') else _km(x['texto']) or x['km']
        if 'punto' not in x:           # el control que tenía se queda: el texto ya no lo mueve
            i = next((y['i'] for y in fotos(pid)['lista'] if y['id'] == fid), None)
            if i is not None:
                x['punto'] = _clave(a['puntos'][i])
    elif punto == '':
        x['punto'] = ''
    else:
        try:
            x['punto'] = _clave(a['puntos'][int(punto)])
        except (TypeError, ValueError, IndexError):
            raise ErrorPlan('Ese punto ya no está en el plan.')
    _escribir(d, 'fotos.json', F)


def quitar_fotos(pid):
    shutil.rmtree(os.path.join(_carpeta(pid), 'fotos'), ignore_errors=True)


def _fotos_ordenadas(pid):
    """Las fotos en el orden de la ruta, con los datos del punto: [{'id', 'control', 'nombre', 'km', 'texto', 'suelta'}]. km: el del
    track; el de una foto sin control, el de su texto (sin km ni control, no se puede colocar y no sale)."""
    F, a = fotos(pid), analisis(pid)
    if not F:
        return []
    import numpy as np
    hoja, track = [p['km_hoja'] for p in a['puntos']], [p['km'] for p in a['puntos']]      # del km de la hoja al del track
    sale = []
    for x in F['lista']:
        p = a['puntos'][x['i']] if x['i'] is not None else None
        if x['ver_km'] is None:
            continue
        sale.append({'id': x['id'], 'control': p['control'] if p else '', 'nombre': p['nombre'] if p else '', 'texto': x['texto'],
                     'km': p['km'] if p and abs(x['ver_km'] - p['km_hoja']) < 0.05 else round(float(np.interp(x['ver_km'], hoja, track)), 3), 'suelta': p is None})
    return sorted(sale, key=lambda x: (x['km'], x['id']))


def _fotos_para_movil(pid, D):
    """Las fotos, dentro del archivo de la ruta, para verlas sin conexión. Solo en una SR; no van en la ruta que se publica."""
    import base64
    if not es_plan_sr(pid):
        return []
    sale = []
    for x in _fotos_ordenadas(pid):
        with open(fichero_foto(pid, x['id']), 'rb') as f:
            sale.append({k: x[k] for k in ('km', 'control', 'nombre', 'texto')} | {'img': 'data:image/jpeg;base64,' + base64.b64encode(f.read()).decode()})
    return sale


def pdf_fotos(pid):
    """PDF con las fotos de los controles, cuatro por hoja A4, para imprimir o llevarlo en el móvil. Devuelve sus bytes."""
    import io
    import textwrap
    import matplotlib
    matplotlib.use('Agg')
    from matplotlib.backends.backend_pdf import PdfPages
    from matplotlib.figure import Figure
    from PIL import Image
    lista = _fotos_ordenadas(pid)
    if not lista:
        raise ErrorPlan('Este plan no tiene fotos de los controles.')
    e, buf = estado(pid), io.BytesIO()
    nombre = (parametros(pid) or {}).get('nombre') or (analisis(pid) or {}).get('nombre') or e.get('nombre') or 'Ruta'
    with PdfPages(buf) as pdf:
        hojas = (len(lista) + 3) // 4
        for h in range(hojas):
            fig = Figure(figsize=(8.27, 11.69), dpi=150)
            fig.text(.06, .965, f'{nombre}: fotos de los controles', size=13, weight='bold', va='center', parse_math=False)
            fig.text(.94, .965, f'{h + 1} / {hojas}', size=9, ha='right', va='center')
            for k, x in enumerate(lista[h * 4:h * 4 + 4]):
                x0, y0 = .06 + .45 * (k % 2), .50 - .465 * (k // 2)
                km = f"km {x['km']:.1f}".replace('.', ',')
                titulo = ' '.join(t for t in (x['control'], x['nombre']) if t) or 'Foto sin control en la hoja'
                fig.text(x0, y0 + .435, textwrap.shorten(titulo, 38, placeholder='…') + f' · {km}', size=10, weight='bold', va='center', parse_math=False)
                lineas = textwrap.wrap(x['texto'], 62)[:2]
                fig.text(x0, y0 + .425, '\n'.join(lineas), size=7.5, va='top', parse_math=False)
                ax = fig.add_axes([x0, y0 + .005, .43, .385])
                ax.imshow(Image.open(fichero_foto(pid, x['id'])), interpolation='antialiased')
                ax.set_anchor('N')
                ax.axis('off')
            fig.text(.06, .02, 'Función experimental: el sitio de cada foto sale de los datos del organizador y puede no coincidir con el punto exacto del track.', size=7.5, va='center')
            pdf.savefig(fig)
    import tempfile
    from generador.pdf import comprimir
    with tempfile.TemporaryDirectory(prefix='venb-fotos-') as tmp:      # con Ghostscript, unas diez veces menos
        ruta = os.path.join(tmp, 'fotos.pdf')
        with open(ruta, 'wb') as f:
            f.write(buf.getvalue())
        comprimir(ruta)
        with open(ruta, 'rb') as f:
            return f.read()


VIDEO_3D = 'video_3d.mp4'


def datos_video3d(pid):
    """Lo que necesita la pantalla del vídeo 3D (generador/app/video3d.js): la ruta, la fecha y las actividades que se le parecen."""
    D = json.loads(archivo_ruta(pid)[1])
    D.pop('fotos', None)
    p = parametros(pid) or {}
    salida = None
    if not D['ficha'] and p.get('salida'):
        try:
            salida = datetime.fromisoformat(p['salida'])
        except ValueError:
            pass
    grabados = []
    try:
        import datos_venb as DV
        h = DV.historico()
        if len(h):
            km = D['total_km']
            s = h[h.bici & ~h.tipo.isin(['Ciclismo virtual', 'Ciclismo en sala']) & h.km.between(km * .7, km * 1.3)].sort_values('fecha', ascending=False)
            grabados = [{'id': str(x.id), 'nombre': x.titulo or x.tipo, 'fecha': f'{x.fecha:%d/%m/%Y}', 'km': float(x.km)} for x in s.head(60).itertuples()]
    except Exception:
        pass        # sin actividades: queda el GPX grabado
    return {'D': D, 'fecha': f'{salida:%d/%m/%Y}' if salida else '', 'previstas': None, 'grabados': grabados}


def guardar_video3d(pid, flujo, tamano=None):
    """Guarda el MP4 que ha hecho el navegador con los documentos del plan."""
    destino = os.path.join(_carpeta(pid), 'salida', VIDEO_3D)
    os.makedirs(os.path.dirname(destino), exist_ok=True)
    tmp = destino + '.parte'
    try:
        with open(tmp, 'wb') as f:
            shutil.copyfileobj(flujo, f, 1 << 20)
        with open(tmp, 'rb') as f:
            if f.read(12)[4:8] != b'ftyp' or (tamano and os.path.getsize(tmp) != tamano):
                raise ErrorPlan('No ha llegado un vídeo MP4 completo.')
        os.replace(tmp, destino)
    finally:
        if os.path.exists(tmp):
            os.remove(tmp)


def reglas_rm():
    """Tablas de Randonneurs Mondiaux para la página (la vista previa calcula con ellas, como generador/datos.py)."""
    from generador.datos import APERTURA_BRM, CIERRE_BRM, DISTANCIAS_SB, FACTOR_SR, LIMITE_SR600, MEDIAS_SB, limite_oficial
    return {'limites': {d: limite_oficial(d) for d in DISTANCIAS_BREVET + DISTANCIAS_SB}, 'apertura': APERTURA_BRM, 'cierre': CIERRE_BRM,
            'sr600': LIMITE_SR600, 'factor_sr': FACTOR_SR, 'brevet': DISTANCIAS_BREVET, 'sb': DISTANCIAS_SB, 'medias_sb': MEDIAS_SB, 'max_etapas': MAX_ETAPAS}


def velocidad_reciente():
    """Velocidad media en movimiento de tus salidas largas en exterior del último año (km/h), o None."""
    try:
        import datos_venb as D
        h = D.historico()
    except Exception:
        return None
    if h is None or not len(h):
        return None
    desde = datetime.now() - timedelta(days=365)
    ext = h[h.bici & ~h.tipo.isin(['Ciclismo virtual', 'Ciclismo en sala']) & (h.fecha >= desde) & (h.h > 0)]
    for minimo in (100, 50):
        s = ext[ext.km >= minimo]
        if len(s) >= 3:
            return {'kmh': round(float(s.km.sum() / s.h.sum()), 1), 'n': int(len(s)), 'km_min': minimo}
    return None


def banderas():
    """Banderas para la ficha «versión club»: [{'id', 'nombre'}]: las de VenB y las subidas (id «u-…»)."""
    from generador.ficha_opciones import banderas as propias_de_venb
    lista = propias_de_venb()
    if os.path.isdir(BANDERAS_PROPIAS):
        for f in sorted(os.listdir(BANDERAS_PROPIAS)):
            if f.endswith('.png'):
                lista.append({'id': 'u-' + f[:-4], 'nombre': f[:-4].replace('_', ' ') + ' (subida)'})
    return lista


def ruta_bandera(bid):
    from generador.ficha_opciones import BANDERAS
    if not bid or not re.fullmatch(r'(u-)?[\w-]{1,60}', bid):
        return None
    ruta = os.path.join(BANDERAS_PROPIAS, bid[2:] + '.png') if bid.startswith('u-') else os.path.join(BANDERAS, bid + '.png')
    return ruta if os.path.isfile(ruta) else None


def subir_bandera(f, nombre=None):
    """Guarda una bandera subida (PNG, JPG o WEBP) como PNG de 600 px de ancho como mucho. Devuelve su id."""
    from PIL import Image
    base = os.path.splitext(nombre or f.filename or 'bandera')[0]
    base = unicodedata.normalize('NFKD', base).encode('ascii', 'ignore').decode()
    base = re.sub(r'[^A-Za-z0-9]+', '_', base).strip('_')[:40] or 'bandera'
    try:
        im = Image.open(f.stream if hasattr(f, 'stream') else f)
        im.load()
    except Exception:
        raise ErrorPlan('No se puede leer la imagen de la bandera (PNG, JPG o WEBP).')
    im = im.convert('RGB')
    if im.width > 600:
        im = im.resize((600, max(1, round(im.height * 600 / im.width))), Image.LANCZOS)
    os.makedirs(BANDERAS_PROPIAS, exist_ok=True)
    im.save(os.path.join(BANDERAS_PROPIAS, base + '.png'), 'PNG', optimize=True)
    return 'u-' + base


def _ficha(datos):
    """Opciones de la ficha «versión club» enviadas por la página. `_editados`: los campos que el usuario ha cambiado;
    los demás se recalculan al generar con lo sugerido (ficha_sugerida)."""
    from generador.ficha_opciones import MAPAS, TIPOS_RUTA
    f = datos.get('ficha') or {}
    texto = ' '.join(str(f.get('texto') or '').split())[:MAX_TEXTO_FICHA]
    url = str(f.get('url_track') or '').strip()[:300]
    if url and not re.match(r'https?://', url):
        url = ''
    corto = lambda k, n: ' '.join(str(f.get(k) or '').split())[:n]
    color = lambda k: f.get(k) if re.fullmatch(r'#[0-9a-fA-F]{6}', str(f.get(k) or '')) else ''
    editados = f.get('_editados')
    return {'etapa': corto('etapa', 6), 'tipo_ruta': f.get('tipo_ruta') if f.get('tipo_ruta') in TIPOS_RUTA else '',
            'texto': texto, 'mapa': f.get('mapa') if f.get('mapa') in MAPAS else 'personal',
            'bandera': f.get('bandera') if ruta_bandera(f.get('bandera')) else '', 'pie': corto('pie', 40),
            'ibp': corto('ibp', 6), 'dificultad': corto('dificultad', 16), 'puntuacion': corto('puntuacion', 6), 'url_track': url,
            'palabra_etapa': corto('palabra_etapa', 14), 'texto_qr': corto('texto_qr', 40),
            'ocultar': [x for x in (f.get('ocultar') or []) if x in ('tiempo', 'velocidad', 'puertos', 'rotulos_basica')],
            'color': color('color'), 'acento': color('acento'),
            # planes anteriores (sin la lista): todo cuenta como escrito por el usuario y se respeta
            '_editados': [k for k in editados if k in CAMPOS_FICHA] if isinstance(editados, list) else list(CAMPOS_FICHA)}


RECUERDOS_FICHA = 'ficha_recuerdos.json'     # en PLANES: por club, lo último usado en su ficha
CAMPOS_RECORDADOS = ('pie', 'bandera', 'palabra_etapa', 'mapa', 'color', 'acento', 'tipo_ruta', 'texto_qr')
CAMPOS_FICHA = ('etapa', 'palabra_etapa', 'tipo_ruta', 'mapa', 'ibp', 'dificultad', 'puntuacion', 'url_track', 'texto_qr',
                'pie', 'bandera', 'texto', 'ocultar', 'color', 'acento')


def ficha_sugerida(pid, club=None, salida=None, sin_salida=False, nombre=None):
    """Contenido sugerido de la ficha «versión club» (todo relleno, para que solo haya que aceptarlo): calculado con los
    datos del plan (dificultad, puntuación, texto, pie con el año de la salida, enlace del QR) y lo último usado con ese
    club (pie, bandera, palabra de la banda, mapa, colores…)."""
    import clubes
    import numpy as np
    from generador.ficha_club import CATEGORIAS, _nivel
    d = _carpeta(pid)
    a = _leer(d, 'analisis.json') or {}
    p = _leer(d, 'parametros.json') or {}
    nombre = (nombre or p.get('nombre') or a.get('nombre') or '').strip()
    c = clubes.club(club) if club else None
    recuerdo = (_leer(PLANES, RECUERDOS_FICHA, {}) or {}).get(club or '', {})
    perfil = np.array(a.get('perfil') or [[0, 0], [0.1, 0]], dtype=float)
    km = perfil[:, 0]
    subidas, coef = _subidas(d, a)
    puertos = [x for x in subidas if x.get('cat') in dict(CATEGORIAS)]
    pts = (c or {}).get('puntos') or {}
    # salida (la de la página si se está editando; si no, la guardada)
    if salida is None:
        salida, sin_salida = p.get('salida'), p.get('sin_salida')
    try:
        momento = datetime.fromisoformat(salida) if salida else None
    except ValueError:
        momento = None
    anio = (momento or datetime.now()).year
    n = lambda x: f'{x:,.0f}'.replace(',', '.')
    puntos = a.get('puntos') or []
    generico = lambda t: '' if t.strip().lower() in ('salida', 'llegada', 'final', 'meta', 'inicio', 'fin') else t.strip()
    origen = generico(str(puntos[0].get('nombre') or '')) if puntos else ''
    final = generico(str(puntos[-1].get('nombre') or '')) if puntos else ''
    frases = [f'{nombre}.' if nombre else '']
    sale = f'Salida desde {origen}' if origen else 'Salida'
    if momento and not sin_salida:
        sale += f' el {momento:%d/%m/%Y} a las {momento:%H:%M}'
    frases.append(sale + '.')
    linea = f"{str(round(a.get('total_km') or km[-1])).replace('.', ',')} km con {n(a.get('total_asc') or 0)} m de desnivel positivo"
    if puertos:
        nombres = {'E': 'de categoría Especial', '1': 'de 1.ª', '2': 'de 2.ª', '3': 'de 3.ª'}
        cuenta = [(k, sum(x['cat'] == k for x in puertos)) for k, _ in CATEGORIAS]
        partes = [f"{v} {nombres[k]}" for k, v in cuenta if v]
        linea += f" y {len(puertos)} {'puerto puntuable' if len(puertos) == 1 else 'puertos puntuables'} (" + ', '.join(partes) + ')'
    frases.append(linea + '.')
    if final and final != origen:
        frases.append(f'Final en {final}.')
    base = (R.ajustes().get('plan_web_base') or '').strip()
    url = f"{base.rstrip('/')}/{carpeta_web(pid)}/" if base else ''
    sug = {'etapa': '', 'palabra_etapa': 'Etapa', 'tipo_ruta': '', 'mapa': 'personal', 'ibp': '',
           'dificultad': _nivel(coef).capitalize() if coef else '',
           'puntuacion': str(sum(pts.get(x['cat'], 0) for x in puertos)) if pts else '',
           'url_track': url, 'texto_qr': 'Mira la ruta y descarga el track' if url else 'Descarga tu track',
           'pie': f'Calendario {anio}', 'bandera': '', 'texto': ' '.join(f for f in frases if f)[:MAX_TEXTO_FICHA],
           'ocultar': [], 'color': (c or {}).get('color') or clubes.COLOR, 'acento': (c or {}).get('acento') or clubes.ACENTO}
    for k in CAMPOS_RECORDADOS:
        if k in recuerdo and not (k in ('color', 'acento') and c):     # los colores del club mandan si tiene perfil
            if k == 'bandera' and recuerdo[k] and not ruta_bandera(recuerdo[k]):
                continue
            sug[k] = recuerdo[k]
    return sug


def _recordar_ficha(club, ficha):
    todos = _leer(PLANES, RECUERDOS_FICHA, {}) or {}
    todos[club or ''] = {k: ficha.get(k) for k in CAMPOS_RECORDADOS if k in (ficha.get('_editados') or [])}
    _escribir(PLANES, RECUERDOS_FICHA, todos)


def _club_valido(cid):
    import clubes
    return clubes.club(cid) is not None


def generar(pid, datos):
    """datos: lo enviado por la página (ya validado aquí). Guarda los parámetros y lanza la generación."""
    d = _carpeta(pid)
    if en_marcha(d):
        raise EnMarcha('Este plan ya se está procesando: abajo se ve su progreso.')
    a = _leer(d, 'analisis.json')
    if not a:
        raise ErrorPlan('El plan todavía no está analizado.')
    p = validar(datos, a)
    _escribir(d, 'parametros.json', p)
    propio = {'nombre_propio': True} if p['nombre'] != a.get('nombre') else {}
    _estado(d, fase='generando', nombre=p['nombre'], error=None, aviso_mapas=None, detenido=None, inicio_generar=datetime.now().isoformat(timespec='seconds'),
            **propio)
    _lanzar(d, 'generar')


def poner_nombre(pid, nombre):
    """Guarda el nombre del plan en cuanto se escribe en la página (sin esperar a «Generar»): en el estado (lista de
    planes), con la marca de nombre propio para que volver a analizar la ruta no lo cambie por el del GPX, y en los
    parámetros, si los hay. Lo que ya está generado lleva el nombre anterior hasta que se vuelva a generar."""
    d = _carpeta(pid)
    nombre = ' '.join(str(nombre or '').split())[:80]
    if not nombre:
        raise ErrorPlan('El nombre no puede quedar vacío.')
    _estado(d, nombre=nombre, nombre_propio=True)
    p = _leer(d, 'parametros.json')
    if p:
        p['nombre'] = nombre
        _escribir(d, 'parametros.json', p)
    return nombre


def validar(datos, a, borrador=False):
    """Parámetros del plan. borrador: al editar los puntos se guarda lo que haya en la página, aunque falte algo."""
    n = len(a['puntos'])

    def num(v, lo, hi, defecto=None):
        try:
            x = float(str(v).replace(',', '.'))
        except (TypeError, ValueError):
            if defecto is not None:
                return defecto
            raise ErrorPlan(f'Valor no válido: {v}')
        if not lo <= x <= hi:
            raise ErrorPlan(f'Valor fuera de rango: {v}')
        return x
    sin_salida, sin_limite = bool(datos.get('sin_salida')), bool(datos.get('sin_limite'))
    try:
        salida = datetime.fromisoformat(str(datos.get('salida', ''))[:16])
    except ValueError:
        if not borrador and not sin_salida:
            raise ErrorPlan('Indica la fecha y la hora de salida, o marca «Sin hora de salida concreta».')
        salida = None
    limite = num(datos.get('limite_h'), 1, 400, 0) or None
    objetivo = num(datos.get('objetivo_h'), 0, 400, 0) or None
    from generador.datos import DISTANCIAS_SB, LIMITE_SR600, limite_oficial
    modalidad = datos.get('modalidad') if datos.get('modalidad') in MODALIDADES else 'libre'
    distancia = None
    try:
        distancia = int(datos.get('distancia_brm'))
    except (TypeError, ValueError):
        distancia = None
    if modalidad == 'brevet' and distancia == 1200:
        modalidad = 'sb'
    validas = {'brevet': DISTANCIAS_BREVET, 'sb': DISTANCIAS_SB, 'sr': [600]}.get(modalidad)
    if validas is None:
        distancia = None
    elif distancia not in validas:
        if modalidad == 'sr':
            distancia = 600
        elif not borrador:
            raise ErrorPlan('Elige la distancia.')
        else:
            distancia = None
    oficial = LIMITE_SR600 if modalidad == 'sr' else limite_oficial(distancia) if distancia else None
    # en las pruebas oficiales el límite es el del reglamento (no se cambia) y el ritmo propio va en el tiempo objetivo,
    # que no puede pasar de él; en el recorrido libre, el tiempo deseado es a la vez límite (columna «Objetivo») y objetivo
    if oficial:
        limite = oficial
        if objetivo and objetivo > oficial + 0.01:
            if not borrador:
                raise ErrorPlan(f'El tiempo objetivo no puede pasar del tiempo límite oficial ({_hm(oficial)}).')
            objetivo = oficial
    else:
        objetivo = limite
        if not limite and not sin_limite and not borrador:
            raise ErrorPlan('Indica el tiempo deseado, o marca «Sin límite de tiempo».')
    e = datos.get('etapas') or {}
    etapas = None
    if e.get('activas') and ver_etapas(modalidad, distancia):
        descanso = num(e.get('descanso_h'), 0, 48, 8)
        # cada parada con su descanso (horas); sin él, el descanso diario
        des = e.get('descansos') or []
        pares = {}
        for j, k in enumerate(e.get('paradas') or []):
            pares[round(num(k, 0, 5000), 3)] = num(des[j] if j < len(des) else None, 0, 48, descanso)
        kms = sorted(pares)[:MAX_ETAPAS - 1]
        etapas = {'activas': True, 'llegada': None, 'descanso_h': descanso, 'paradas': kms, 'descansos': [pares[k] for k in kms]}
    puntos = datos.get('puntos') or []
    if len(puntos) != n:
        raise ErrorPlan('La lista de puntos no coincide con el análisis.')
    pts = [{'mostrar': bool(x.get('mostrar')), 'parada': num(x.get('parada'), 0, 72 * 60, 0),
            'tipo': _tipo(x.get('tipo'))} for x in puntos]
    v = datos.get('velocidades') or {}
    tramos = v.get('tramos') or []
    if not 1 <= len(tramos) <= 20:
        raise ErrorPlan('La tabla de velocidades debe tener entre 1 y 20 tramos.')
    vel = {'tramos': sorted([[num(t[0], -50, 50) / 100, num(t[1], 1, 80)] for t in tramos], key=lambda t: t[0]),
           'resto': num(v.get('resto'), 1, 80), 'fatiga_pct': num(v.get('fatiga_pct'), 0, 50),
           'fatiga_cada': num(v.get('fatiga_cada_pct'), 1, 100) / 100, 'fatiga_max_pct': num(v.get('fatiga_max_pct'), 0, 90),
           'factor': num(v.get('factor'), 0.2, 5)}
    salidas = [s for s in (datos.get('salidas') or []) if s in SALIDAS]
    if any(s in salidas for s in NECESITAN_WEB) and 'web' not in salidas:
        salidas.append('web')
    if not salidas and not borrador:
        raise ErrorPlan('Elige al menos un documento que generar.')
    return {'nombre': ' '.join(str(datos.get('nombre') or a['nombre']).split())[:80] or 'Ruta',
            'subtitulo': ' '.join(str(datos.get('subtitulo') or '').split())[:120],
            'salida': salida.isoformat(timespec='minutes') if salida else None, 'limite_h': limite, 'modalidad': modalidad, 'distancia_brm': distancia,
            'sin_salida': sin_salida, 'sin_limite': sin_limite, 'objetivo_h': objetivo,
            'vel_objetivo': bool(datos.get('vel_objetivo')) and bool(objetivo), 'etapas': etapas,
            'puntos': pts, 'velocidades': vel,
            'salidas': salidas, 'salidas_402': True, 'paleta': datos.get('paleta') if datos.get('paleta') in PALETAS else 'verde',
            'estilo_infografia': datos.get('estilo_infografia') if datos.get('estilo_infografia') in ESTILOS_INFOGRAFIA else 'ign_mtn',
            # VenB Rutas: club u organizador cuya marca llevan los documentos ('' = la de VenB)
            'club': datos.get('club') if datos.get('club') and _club_valido(datos.get('club')) else '',
            'auto_lugares': bool(datos.get('auto_lugares', True)), 'track_pendiente': bool(datos.get('track_pendiente')),
            # hoja de la infografía y los mapas: automática (según la forma del track), vertical u horizontal
            'orientacion': datos.get('orientacion') if datos.get('orientacion') in ('vertical', 'horizontal') else 'auto',
            'servicios': bool(datos.get('servicios', True)), 'altitud_gpx': bool(datos.get('altitud_gpx')),
            'ficha': _ficha(datos), 'video': _video(datos.get('video'))}


def _video(v):
    """Opciones del vídeo de la ruta (4.06): fondo, color (si es «Otro color»), segundos de recorrido y, desde la 4.28,
    formato, lado corto e imágenes/s (los planes anteriores no los traen: cuadrado, 720 y 30)."""
    from generador.video import DURACIONES, FONDOS, FORMATOS, FPS, LADOS
    v = v if isinstance(v, dict) else {}
    color = str(v.get('color') or '')

    def numero(clave, validos, defecto):
        n = str(v.get(clave))
        return int(n) if n.isdigit() and int(n) in validos else defecto
    return {'fondo': v.get('fondo') if v.get('fondo') in FONDOS else 'transparente',
            'color': color if re.fullmatch(r'#[0-9a-fA-F]{6}', color) else '#0000ff',
            'segundos': numero('segundos', DURACIONES, 10), 'formato': v.get('formato') if v.get('formato') in FORMATOS else 'cuadrado',
            'lado': numero('lado', LADOS, LADOS[0]), 'fps': numero('fps', FPS, FPS[0])}


def editar_puntos(pid, datos):
    """Guarda los puntos escritos a mano (puntos.json, que manda sobre la hoja) y lo que hubiera en la página
    (paradas, tipos, salida…), alineado con la lista nueva, y vuelve a analizar la ruta."""
    d = _carpeta(pid)
    if en_marcha(d):
        raise ErrorPlan('Este plan se está procesando: espera a que termine.')
    a = _leer(d, 'analisis.json')
    if not a:
        raise ErrorPlan('El plan todavía no está analizado.')
    lista = datos.get('lista') or []
    if not 2 <= len(lista) <= 500:
        raise ErrorPlan('La ruta necesita al menos dos puntos: la salida y el final.')
    from generador.datos import SI_CONTROL, _id_control, _norm
    puntos = []
    for x in lista:
        nombre = ' '.join(str(x.get('nombre') or '').split())[:80]
        try:
            km = round(float(str(x.get('km')).replace(',', '.')), 3)
        except (TypeError, ValueError):
            raise ErrorPlan(f'Punto «{nombre or "sin nombre"}»: el km no es un número.')
        if not nombre:
            raise ErrorPlan(f'Falta el nombre del punto del km {km:g}.')
        if not 0 <= km <= 5000:
            raise ErrorPlan(f'Punto «{nombre}»: km fuera de rango.')
        bruto = str(x.get('control') or '').strip()[:12]
        control = '?' if _norm(bruto) in SI_CONTROL else (_id_control(bruto) if bruto else '')
        q = {'nombre': nombre, 'km_hoja': km, 'control': control, 'localidad': bool(x.get('localidad', True))}
        for k in ('cierre_hoja', 'apertura_hoja'):    # las horas de la hoja siguen con su punto
            v = x.get(k)
            if v:
                try:
                    q[k] = datetime.fromisoformat(str(v)[:16]).isoformat(timespec='minutes')
                except ValueError:
                    pass
        puntos.append((q, {'mostrar': bool(x.get('mostrar', bool(control))), 'parada': x.get('parada') or 0,
                           'tipo': _tipo(x.get('tipo'))}))
    puntos.sort(key=lambda t: t[0]['km_hoja'])   # orden estable: puntos con el mismo km quedan como estaban
    # Los controles numerados (y los nuevos) se renumeran por orden de km: uno intermedio desplaza a los siguientes.
    # Se empieza en C1 en la salida, salvo que la hoja empiece en C0 (CC Chamartín). Los de letra (CF…) no se tocan.
    numerados = [q for q, _ in puntos if q['control'] == '?' or re.fullmatch(r'C\d+', q['control'])]
    base = 0 if any(q['control'] == 'C0' for q in numerados) else 1
    for n, q in enumerate(numerados):
        q['control'] = f'C{base + n}'
    _escribir(d, 'puntos.json', [q for q, _ in puntos])
    borrador = dict(datos, puntos=[pp for _, pp in puntos])
    borrador.pop('lista', None)
    # «Generar» con puntos sin actualizar: al terminar el análisis se genera con lo que había en la página
    ruta_despues = os.path.join(d, GENERAR_DESPUES)
    if datos.get('generar'):
        borrador.pop('generar', None)
        _escribir(d, GENERAR_DESPUES, borrador)
    elif os.path.exists(ruta_despues):
        os.remove(ruta_despues)
    try:
        _escribir(d, 'parametros.json', validar(borrador, {'puntos': puntos, 'nombre': a['nombre']}, borrador=True))
    except ErrorPlan:                            # sin parámetros válidos se usan los de partida
        if os.path.exists(os.path.join(d, 'parametros.json')):
            os.remove(os.path.join(d, 'parametros.json'))
    _estado(d, fase='analizando', error=None, detenido=None, inicio_analizar=datetime.now().isoformat(timespec='seconds'))
    _lanzar(d, 'analizar')


def quitar_edicion(pid):
    """Vuelve a los puntos de la hoja de ruta."""
    d = _carpeta(pid)
    if en_marcha(d):
        raise ErrorPlan('Este plan se está procesando: espera a que termine.')
    for f in ('puntos.json', 'parametros.json', GENERAR_DESPUES):
        if os.path.exists(os.path.join(d, f)):
            os.remove(os.path.join(d, f))
    _estado(d, fase='analizando', error=None, detenido=None, inicio_analizar=datetime.now().isoformat(timespec='seconds'))
    _lanzar(d, 'analizar')


def cambiar_hoja(pid, hoja):
    """Pone otra hoja de ruta en un plan (4.38) y lo vuelve a analizar con el mismo track. Se lee antes de cambiar nada: si no
    se puede, el plan se queda como estaba."""
    from generador.datos import leer_hoja
    d = _carpeta(pid)
    if en_marcha(d):
        raise ErrorPlan('Este plan se está procesando: espera a que termine.')
    if not hoja or not hoja.filename:
        raise ErrorPlan('Elige el archivo de la hoja de ruta.')
    ext = os.path.splitext(hoja.filename)[1].lower()
    if ext not in EXT_HOJA:
        raise ErrorPlan('La hoja de ruta debe ser PDF, ODT, ODS, XLSX o CSV.')
    e = _leer(d, 'estado.json', {})
    nombre = _nombre_seguro(hoja.filename, ext)
    if nombre == e.get('gpx'):
        nombre = 'hoja_' + nombre
    entrada = os.path.join(d, 'entrada')
    prueba = os.path.join(entrada, f'prueba_{secrets.token_hex(3)}{ext}')
    hoja.save(prueba)
    try:
        puntos, _ = leer_hoja(prueba)
        if len(puntos) < 2:
            raise ValueError('solo tiene un punto')
    except Exception as ex:
        os.remove(prueba)
        motivo = str(ex).replace(os.path.basename(prueba) + ': ', '')
        raise ErrorPlan(f'Tampoco se ha podido leer «{os.path.basename(hoja.filename)[:80]}» ({motivo}). El plan no ha cambiado. '
                        'Prueba con una hoja de cálculo sencilla, como la del ejemplo.')
    anterior = e.get('hoja')
    os.replace(prueba, os.path.join(entrada, nombre))
    if anterior and anterior not in (nombre, e.get('gpx')) and os.path.exists(os.path.join(entrada, anterior)):
        os.remove(os.path.join(entrada, anterior))
    _estado(d, hoja=nombre, hoja_original=os.path.basename(hoja.filename)[:120])
    quitar_edicion(pid)


# ------------------------------------------------------------------ trabajo en segundo plano

def _clave(p):
    """Clave con la que el generador reconoce cada punto ("nombre@km de la hoja")."""
    return f"{p['nombre']}@{p['km_hoja']:g}"


def _proyecto(d, cfg):
    from generador.proyecto import Proyecto
    return Proyecto(cfg=cfg, base=d)


def _analizar(d):
    from generador.datos import DISTANCIAS_SB, LIMITE_SR600, LIMITES_BRM, Punto, calcular, distancia_nominal, limite_oficial, leer_gpx, leer_hoja, leer_waypoints, puntos_de_lista, velocidades
    from generador.hoja_pdf import KM_SR, es_sr
    e = _leer(d, 'estado.json', {})
    gpx = os.path.join(d, 'entrada', e['gpx'])
    puntos, meta, avisos, hoja_error = [], {}, [], None
    if e.get('hoja'):
        print('Leyendo la hoja de ruta…', flush=True)
        try:
            puntos, meta = leer_hoja(os.path.join(d, 'entrada', e['hoja']))
            avisos += meta.get('avisos', [])
            print(f'  {len(puntos)} puntos, {sum(1 for p in puntos if p.control)} controles', flush=True)
        except Exception as ex:   # hoja ilegible: se sigue con el track y los puntos se ponen a mano
            print(f'  no se ha podido leer: {ex}', flush=True)
            hoja_error = str(ex)
    editados = _leer(d, 'puntos.json')
    if editados:
        puntos = puntos_de_lista(editados)
        print(f'Puntos editados a mano: {len(puntos)}', flush=True)
    print('Leyendo el track y consultando las altitudes del terreno…', flush=True)
    track = leer_gpx(gpx)
    print(f'  altitudes: {track.fuente_altitud}', flush=True)
    if not puntos:
        puntos = [Punto('Salida', 0.0, 'C1'), Punto('Llegada', round(float(track.total_km), 1), 'C2')]
        if not e.get('hoja'):
            avisos.append('Sin hoja de ruta: el plan empieza con la salida y el final del track. Añade los puntos y controles en la tabla de Previsión («Añadir punto» y «Actualizar los puntos»).')
    salida = meta.get('salida')
    limite = meta.get('limite_horas')
    plan = calcular(track, puntos, salida or datetime.combine(date.today() + timedelta(days=7), datetime.min.time()).replace(hour=8),
                    limite or 1, 0, {}, {}, (), 'auto', 3.0, '', leer_waypoints(gpx))
    # modalidad propuesta: brevet si la hoja lo dice (distancia oficial u horas de control); si no, recorrido libre
    distancia = meta.get('distancia') if meta.get('distancia') in LIMITES_BRM or meta.get('distancia') in DISTANCIAS_SB else None
    if distancia is None and any(p.cierre_hoja for p in puntos):
        distancia = distancia_nominal(puntos[-1].km_hoja)
    # Super Randonnée (4.38): lo dice la hoja o el nombre del track o de los ficheros, y mide 600 km o más; 60 h
    sr = plan.total_km >= KM_SR and (meta.get('modalidad') == 'sr' or any(es_sr(x) for x in (e.get('nombre'), track.nombre, e.get('hoja_original'), e.get('gpx_original'))))
    if sr:
        distancia, limite = None, LIMITE_SR600
    if distancia:   # en un brevet, el límite es el oficial; si la hoja cierra el final a otra hora, se avisa
        oficial = limite_oficial(distancia)
        if limite and abs(limite - oficial) > 0.01:
            fmt = lambda h: f'{int(h)}:{round(h % 1 * 60):02d}'
            avisos.append(f'La hoja de ruta cierra el final a las {fmt(limite)} h de la salida, pero el tiempo límite de un BRM de '
                          f'{distancia} km es {fmt(oficial)} h (Randonneurs Mondiaux): se usa el oficial. Los demás controles conservan las horas de la hoja.')
        limite = oficial
    nombre = ' '.join(str(meta.get('nombre') or track.nombre or e.get('nombre') or 'Ruta').split())
    if re.fullmatch(r'(?i)(track|ruta|course)?[\s_0-9-]*', nombre):
        nombre = e.get('nombre') or 'Ruta'
    # el que ha puesto el usuario, no el del GPX (4.18); en los planes anteriores, el de los parámetros si se cambió
    previo_p, previo_a = (_leer(d, 'parametros.json') or {}).get('nombre'), (_leer(d, 'analisis.json') or {}).get('nombre')
    if e.get('nombre_propio') and e.get('nombre'):
        nombre = e['nombre']
    elif previo_p and previo_a and previo_p != previo_a:
        nombre = previo_p
        _estado(d, nombre=nombre, nombre_propio=True)
    a = {'nombre': nombre[:80], 'salida': salida.isoformat(timespec='minutes') if salida else None, 'limite_h': limite,
         'modalidad': 'sr' if sr else ('sb' if distancia >= 1200 else 'brevet') if distancia else 'libre',
         'distancia_brm': 600 if sr else distancia or (max([x for x in DISTANCIAS_SB if x <= plan.total_km * 1.05] or [1200]) if plan.total_km >= 1140
                                        else distancia_nominal(plan.total_km)),
         'meta': {k: v for k, v in meta.items() if k in ('distancia', 'desnivel', 'club', 'lugar_salida')},
         'total_km': plan.total_km, 'total_asc': plan.total_asc, 'avisos': avisos + plan.avisos, 'anclas': plan.anclas,
         'editados': bool(editados), 'hoja_error': hoja_error,
         'velocidades': velocidades(), 'perfil': _perfil(track),
         **dict(zip(('subidas', 'coef'), _subidas_de(track))), 'deteccion': DETECCION,
         'puntos': [{'nombre': p.nombre, 'control': p.control, 'km_hoja': p.km_hoja, 'km': round(p.km, 3), 'km_tramo': round(p.km_tramo, 3),
                     'alt': round(p.alt), 'asc_tramo': round(p.asc_tramo, 1), 'asc_total': round(p.asc_total), 'pendiente': p.pendiente,
                     'cierre_hoja': p.cierre_hoja.isoformat(timespec='minutes') if p.cierre_hoja else None,
                     'apertura_hoja': p.apertura_hoja.isoformat(timespec='minutes') if p.apertura_hoja else None,
                     'localidad': p.extra.get('localidad', True)} for p in plan.puntos]}
    _escribir(d, 'analisis.json', a)
    if sr:
        _fotos_de_la_hoja(d, e)
    try:
        _escribir_gpx(d, plan)
    except Exception as ex:
        print(f'  aviso: no se ha podido preparar el GPX con waypoints ({ex})', flush=True)
    print(f'Hecho: {plan.total_km:.1f} km, +{plan.total_asc:.0f} m', flush=True)
    if not _generar_despues(d, a):     # sin pasar por «listo»: la página sigue de analizar a generar
        _estado(d, fase='listo', nombre=a['nombre'], error=None)


def _generar_despues(d, a):
    """Tras actualizar los puntos desde «Generar», genera en el mismo proceso con los parámetros de la página."""
    ruta = os.path.join(d, GENERAR_DESPUES)
    datos = _leer(d, GENERAR_DESPUES)
    if not datos:
        return False
    os.remove(ruta)
    try:
        if len(datos.get('puntos') or []) != len(a['puntos']):
            raise ErrorPlan('la lista de puntos ha cambiado al analizar la ruta')
        p = validar(datos, a)
    except ErrorPlan as ex:
        _estado(d, fase='listo', nombre=a['nombre'], error=f'Puntos actualizados, pero no se ha podido generar: {ex}. Revisa los datos y pulsa «Generar».')
        return True
    _escribir(d, 'parametros.json', p)
    _estado(d, fase='generando', nombre=p['nombre'], error=None, aviso_mapas=None, detenido=None,
            inicio_generar=datetime.now().isoformat(timespec='seconds'))
    with open(os.path.join(d, 'registro.txt'), 'a', encoding='utf-8') as log:
        log.write(f'\n== generar {datetime.now():%d/%m/%Y %H:%M:%S}\n')
    try:
        _generar(d)
    except Exception as ex:      # el análisis está bien: el plan queda listo, con el error de la generación
        import traceback
        traceback.print_exc()
        _estado(d, fase='listo', error=str(ex) or ex.__class__.__name__)
        sys.exit(1)
    return True


def _perfil(track, n=400):
    """Perfil reducido para la vista previa: [km, altitud]."""
    import numpy as np
    i = np.unique(np.linspace(0, len(track.km) - 1, min(n, len(track.km))).astype(int))
    return [[round(float(track.km[j]), 2), round(float(track.ele[j]))] for j in i]


def _aviso_mapas(fallos, motivo):
    """Texto para el plan cuando OpenStreetMap no ha dado todos los datos de los mapas (fallos=None: ninguno).
    fallos: partes que faltan («pueblos») o que faltan en algunas zonas («pueblos (en parte)»)."""
    y = lambda l: ', '.join(l[:-1]) + (' y ' if len(l) > 1 else '') + l[-1]
    enteros = [f for f in fallos or [] if not f.endswith(' (en parte)')]
    partes = [f[:-len(' (en parte)')] for f in fallos or [] if f.endswith(' (en parte)')]
    if not fallos or len(enteros) >= 8:
        que = 'Los mapas se han generado sin datos de OpenStreetMap (ríos, pueblos, cimas, puertos, embalses y servicios junto al track).'
    elif enteros and partes:
        que = f'Faltan datos en los mapas: {y(enteros)} y, en algunas zonas de la ruta, {y(partes)}.'
    elif enteros:
        que = f'Faltan datos en los mapas: {y(enteros)}.'
    else:
        que = f'Faltan datos en algunas zonas de la ruta: {y(partes)}.'
    if motivo and any(x in motivo for x in ('Overpass', 'HTTP', 'imeout', 'onnection')):
        codigo = motivo.replace('Overpass no responde: ', '').replace('Overpass no responde ', '')
        porque = (f'El servidor de OpenStreetMap (Overpass) no respondió ({codigo}): suele ser una saturación pasajera, '
                  'no un problema de la ruta ni de VenB.')
    else:
        porque = f'Falló la descarga ({motivo}).' if motivo else 'Falló la descarga.'
    return (f'{que} {porque} Los documentos sirven, pero los mapas podrían ser más ricos. Lo que sí se descargó queda '
            'guardado: genéralos de nuevo más tarde (dentro de un rato o de unas horas; a primera hora de la mañana el '
            'servidor suele ir mejor) y VenB solo pedirá lo que falta.')


def _generar(d):
    e = _leer(d, 'estado.json', {})
    a = _leer(d, 'analisis.json')
    p, _ = migrar_parametros(_leer(d, 'parametros.json'))
    aj = R.ajustes()
    marca = dict(aj.get('planificador_marca') or {})
    if marca.get('logo') and not os.path.isabs(os.path.expanduser(marca['logo'])):
        marca['logo'] = os.path.join(AQUI, 'generador', 'recursos', marca['logo'])
    marca['logo'] = os.path.expanduser(marca.get('logo') or '') or None
    if not marca['logo']:
        marca.pop('logo')
    if p.get('club'):     # la marca del club, con la de VenB siempre al lado
        import clubes
        marca = clubes.marca(p['club']) or marca
    paradas = {'por_defecto_min': 0}
    tipos, destacados, sin_caja = {}, [], []
    for pa, pp in zip(a['puntos'], p['puntos']):
        clave = _clave(pa)
        paradas[clave] = pp['parada']
        if _tipo(pp['tipo']):
            tipos[clave] = _tipo(pp['tipo'])
        if pp['mostrar'] and not pa['control']:
            destacados.append(clave)
        if not pp['mostrar'] and pa['control']:
            sin_caja.append(pa['control'])
    estilos = [s for s in ('alballut', 'personal', 'tronos') if s in p['salidas']]
    ficha = dict(p.get('ficha') or {}) if 'ficha' in p['salidas'] else None
    if ficha is not None:       # club (colores, logotipo blanco y puntos) y bandera, en rutas absolutas
        import clubes
        # una sola fuente de puertos para la ficha, su texto y la cabecera web
        ficha['puertos_ruta'] = _subidas(d, a, poner_al_dia=True)[0]
        # lo que el usuario no ha cambiado, con lo sugerido para los datos actuales del plan (salida, club, puertos…)
        editados = ficha.get('_editados')
        if isinstance(editados, list):
            sug = ficha_sugerida(os.path.basename(d), p.get('club') or None, p.get('salida'), p.get('sin_salida'), p.get('nombre'))
            for k, v in sug.items():
                if k not in editados:
                    ficha[k] = v
            _recordar_ficha(p.get('club') or '', ficha)
        c = clubes.club(p.get('club')) if p.get('club') else None
        if c:
            clubes.migrar()
            ficha['club'] = {'nombre': c['nombre'], 'web': c['web'], 'color': c['color'], 'acento': c['acento'],
                             'puntos': c.get('puntos') or {},
                             'logo_blanco': clubes.logo_ficha(c['id'], c['logos'][0]) if c['logos'] else None,
                             'logo': clubes.ruta_logo(c['id'], c['logos'][0]) if c['logos'] else None}
        elif marca.get('logo'):   # sin club: la marca de Ajustes, en blanco
            from PIL import Image
            from generador.creditos import web_marca
            tmp = os.path.join(d, 'logo_blanco_marca.png')
            try:
                estandar = clubes._estandar(Image.open(marca['logo']).convert('RGBA'))
                clubes.version_blanca(estandar).save(tmp)
                if clubes.blanca_maciza(tmp):       # en blanco se perdería el dibujo: en color
                    estandar.save(tmp)
                ficha['club'] = {'logo_blanco': tmp, 'logo': marca['logo'], 'web': web_marca(marca)}
            except Exception:
                pass
        ficha['bandera'] = ruta_bandera(ficha.get('bandera')) or ''
    from generador.datos import limite_oficial
    regla = regla_de(p)
    # Horario de los documentos: sin hora de salida, los tiempos se cuentan desde la salida (+H:MM) y los días son de
    # 24 h; sin límite, sin cierres ni márgenes. El cálculo necesita una salida y un límite: sin ellos se usan la salida
    # de la hoja (sus horas de cierre siguen valiendo) o una cualquiera, y un límite que no se muestra.
    con_salida = bool(p.get('salida')) and not p.get('sin_salida')
    limite = limite_oficial(regla['distancia']) if regla and regla.get('distancia') else p.get('limite_h')
    con_limite = bool(limite) and not p.get('sin_limite')
    puntos = a['puntos']
    if p.get('salida'):         # la escrita, aunque no se muestre
        salida = datetime.fromisoformat(p['salida'])
    elif a.get('salida'):
        salida = datetime.fromisoformat(a['salida'][:16])
    else:                       # ninguna: una cualquiera, y las horas de la hoja no se pueden situar
        salida = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)
        puntos = [dict(x, cierre_hoja=None, apertura_hoja=None) for x in puntos]
    cfg = {'nombre': p['nombre'], 'subtitulo': p['subtitulo'], 'gpx': f"entrada/{e['gpx']}", 'hoja': None,
           'puntos': puntos, 'meta': a.get('meta') or {},   # los del análisis (leídos o editados): la hoja no se relee
           'salida': salida, 'carpeta_salida': 'salida', 'ajuste_km': 'auto',
           # con la regla de RM, el límite es siempre el oficial (planes guardados antes con el de la hoja)
           'limite_horas': limite or 400,
           # en la ruta libre, el límite es un objetivo («X min después del objetivo»), no un cierre
           'horario': {'salida': con_salida, 'limite': con_limite, 'objetivo': p.get('modalidad') == 'libre'},
           'regla': regla,
           'destacados': destacados, 'paradas': paradas, 'tipos_parada': tipos, 'velocidades': p['velocidades'],
           'altitud': {'fuente': 'gpx' if p.get('altitud_gpx') else 'mdt'},
           'infografia': {'estilo': p['estilo_infografia'], 'sin_caja': sin_caja, 'track_pendiente': bool(p.get('track_pendiente')),
                          'servicios': p.get('servicios', True), 'orientacion': p.get('orientacion', 'auto')},
           'mapa': {'titulo': p['nombre'], 'estilos': estilos, 'paleta': p['paleta'], 'servicios': p.get('servicios', True),
                    'orientacion': p.get('orientacion', 'auto')}, 'marca': marca, 'ficha_club': ficha or {}}
    salida_dir = os.path.join(d, 'salida')
    if os.path.isdir(salida_dir):
        # el vídeo 3D lo hace el usuario en el navegador, con sus fotos: volver a generar no lo borra
        video3d = os.path.join(salida_dir, VIDEO_3D)
        if os.path.isfile(video3d):
            os.replace(video3d, os.path.join(d, VIDEO_3D))
        shutil.rmtree(salida_dir)
    if os.path.isfile(os.path.join(d, VIDEO_3D)):
        os.makedirs(salida_dir, exist_ok=True)
        os.replace(os.path.join(d, VIDEO_3D), os.path.join(salida_dir, VIDEO_3D))
    proyecto = _proyecto(d, cfg)
    print(f'Calculando el plan de {p["nombre"]}…', flush=True)
    plan = proyecto.calcular()
    # puntos que no se mostrarán en los mapas ilustrados (las claves coinciden con las del análisis)
    mostrar = {_clave(pa): pp['mostrar'] for pa, pp in zip(a['puntos'], p['puntos'])}
    for pt in plan.puntos:
        m = mostrar.get(f'{pt.nombre}@{pt.km_hoja:g}')
        pt.extra['mostrar'] = True if m else (None if p['auto_lugares'] else False)
    print(f'  {plan.total_km:.1f} km · +{plan.total_asc:.0f} m · ' + (f'llegada {plan.llegada_final:%d/%m %H:%M}' if con_salida
          else f'tiempo previsto {_hm((plan.llegada_final - plan.salida).total_seconds() / 3600)}'), flush=True)
    from generador.proyecto import exportar_excel
    if 'tabla' in p['salidas']:
        print('Tabla de tiempos…', flush=True)
        exportar_excel(plan, proyecto.salida_dir / 'tabla_tiempos.xlsx')
    osm = None
    aviso_mapas = None
    ilustrados = bool(estilos) or (ficha is not None and ficha.get('mapa') in ('alballut', 'personal', 'tronos'))
    if 'infografia' in p['salidas'] or ilustrados:
        from generador.osm import elementos
        tr = plan.track
        print('Datos geográficos: IGN y OpenStreetMap (la primera vez en una zona nueva puede tardar varios minutos)…', flush=True)
        try:
            osm = elementos(tr, (tr.lat.min() - 0.4, tr.lon.min() - 0.6, tr.lat.max() + 0.4, tr.lon.max() + 0.6),
                            servicios=p.get('servicios', True), ilustrados=ilustrados)
            if osm.get('fallos'):
                aviso_mapas = _aviso_mapas(osm['fallos'], osm.get('motivo_fallo'))
        except Exception as ex:
            print(f'  aviso: sin datos geográficos ({ex})', flush=True)
            aviso_mapas = _aviso_mapas(None, str(ex))
        if aviso_mapas:
            print(f'  aviso: {aviso_mapas}', flush=True)
    if 'infografia' in p['salidas']:
        print('Infografía - Plan de Ruta…', flush=True)
        from generador.infografia import generar as g
        g(proyecto, plan, osm)
    if estilos:
        print('Mapas ilustrados…', flush=True)
        from generador.ilustrado import generar as g
        g(proyecto, plan, osm)
    if ficha is not None:
        print('Ficha «versión club»…', flush=True)
        from generador.ficha_club import generar as g
        g(proyecto, plan, osm)
        print('Ficha básica…', flush=True)
        from generador.ficha_basica import generar as g
        try:
            g(proyecto, plan)
        except Exception as ex:
            print(f'  aviso: no se ha podido hacer la ficha básica ({ex})', flush=True)
    print('Ruta con waypoints (GPX)…', flush=True)
    from generador.web import generar_gpx
    generar_gpx(proyecto, plan)
    if 'web' in p['salidas']:
        print('Página interactiva…', flush=True)
        from generador.web import generar as g
        g(proyecto, plan)
    aviso_tiempo = None
    if 'tiempo' in p['salidas']:
        print('Tiempo previsto (Open-Meteo)…', flush=True)
        from generador import tiempo as T
        try:
            T.generar(proyecto, plan)
        except T.SinPrevision as ex:
            aviso_tiempo = f'No se ha hecho el documento del tiempo previsto: {ex}.'
        except Exception as ex:
            aviso_tiempo = f'No se ha podido consultar la previsión del tiempo (¿sin conexión?): {ex}.'
        if aviso_tiempo:
            print(f'  aviso: {aviso_tiempo}', flush=True)
    aviso_video = None
    if 'video' in p['salidas']:
        print('Vídeo de la ruta…', flush=True)
        from generador import video as VI
        ov = _video(p.get('video'))
        try:
            VI.generar(proyecto, plan, ov['fondo'], ov['color'], ov['segundos'], ov['formato'], ov['lado'], ov['fps'],
                       aviso=lambda m: print(m, flush=True))
        except Exception as ex:      # el vídeo es lo último: si falla, los demás documentos ya están hechos y valen
            if not isinstance(ex, (VI.SinFfmpeg, VI.SinMapa)):
                traceback.print_exc()
            aviso_video = f'No se ha hecho el vídeo: {ex}.'
            print(f'  aviso: {ex}', flush=True)
    if aj.get('comprimir_pdf', True):
        from generador.pdf import comprimir_carpeta
        comprimir_carpeta(os.path.join(d, 'salida'), aviso=lambda m: print(m, flush=True))
    _estado(d, fase='hecho', error=None, aviso_mapas=aviso_mapas, aviso_tiempo=aviso_tiempo, aviso_video=aviso_video, generado=datetime.now().isoformat(timespec='seconds'))
    print('Hecho.', flush=True)


def _trabajo(orden, d):
    sys.path.insert(0, AQUI)
    import threading

    global _parar_latido
    _parar_latido = threading.Event()

    def latido():
        n = 0
        while not _parar_latido.is_set():
            if os.path.exists(os.path.join(d, DETENER)):
                print('\nDetenido.', flush=True)
                try:
                    os.remove(os.path.join(d, 'latido.txt'))
                except OSError:
                    pass
                os._exit(3)     # el estado lo deja quien lo detuvo (detener)
            if n % LATIDO_S == 0:
                _latir(d)
            n += 1
            _parar_latido.wait(1)
    threading.Thread(target=latido, daemon=True).start()
    try:
        (_analizar if orden == 'analizar' else _generar)(d)
    except Exception as ex:
        import traceback
        traceback.print_exc()
        mensaje = str(ex) or ex.__class__.__name__
        _estado(d, fase='error' if orden == 'analizar' else 'listo', error=mensaje)
        sys.exit(1)
    finally:
        _parar_latido.set()
        try:     # terminado: sin latido, se puede volver a generar enseguida
            os.remove(os.path.join(d, 'latido.txt'))
        except OSError:
            pass


if __name__ == '__main__':
    if len(sys.argv) != 3 or sys.argv[1] not in ('analizar', 'generar'):
        sys.exit(__doc__)
    _trabajo(sys.argv[1], os.path.abspath(sys.argv[2]))
