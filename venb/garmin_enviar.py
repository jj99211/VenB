"""Envía cambios a Garmin Connect con la sesión guardada por garmindb.
Se ejecuta con el Python de garmindb (VenB lo llama así), no con el de VenB: así las credenciales no pasan por la app.
Uso: python garmin_enviar.py probar
     python garmin_enviar.py nombre ID_ACTIVIDAD "Nombre nuevo"
     python garmin_enviar.py peso AAAA-MM-DDTHH:MM:SS KILOS
     python garmin_enviar.py equipo     (bicis de Garmin Connect y sus actividades, en JSON por la salida estándar)
     python garmin_enviar.py nombres N  (nombre de las N últimas actividades, en JSON {id: nombre} por la salida estándar)
     python garmin_enviar.py dispositivos   (los que admiten recorridos, en JSON [{id, nombre}])
     python garmin_enviar.py recorrido RUTA.gpx "Nombre" [ID,ID…]   (lo guarda en Garmin Connect y lo envía a esos dispositivos;
                                        JSON {curso, enviados}). Experimental (4.15): vías no oficiales de Garmin Connect
Sale con 0 si Garmin lo acepta; si no, escribe el motivo en la salida de errores."""
import json
import re
import os
import sys
from datetime import datetime


def _sin_mfa():
    raise RuntimeError('Tu cuenta de Garmin pide un código de verificación: inicia sesión una vez desde una terminal (ver Ayuda).')


def _equipo(c):
    """Bicis del equipo de Garmin Connect (no las zapatillas) con los identificadores de sus actividades."""
    perfil = c.connectapi('/userprofile-service/socialProfile') or {}
    equipo = c.connectapi('/gear-service/gear/filterGear', params={'userProfilePk': perfil.get('profileId') or perfil.get('id')}) or []
    salida = []
    for x in equipo:
        if (x.get('gearTypeName') or '').lower() != 'bike':
            continue
        ids, rodillo, inicio = [], [], 0
        while True:
            pagina = c.connectapi(f"/activitylist-service/activities/{x['uuid']}/gear", params={'start': inicio, 'limit': 500}) or []
            ids += [str(a['activityId']) for a in pagina if a.get('activityId')]
            rodillo += [str(a['activityId']) for a in pagina if a.get('activityId')
                        and (a.get('activityType') or {}).get('typeKey') in ('virtual_ride', 'indoor_cycling')]
            if len(pagina) < 500:
                break
            inicio += 500
        nombre = (x.get('displayName') or '').strip()
        modelo = (x.get('customMakeModel') or '').strip()
        nombre, modelo = (nombre, modelo) if nombre else (modelo, '')
        salida.append({'uuid': x['uuid'], 'nombre': nombre or 'Bici sin nombre', 'modelo': modelo if modelo != nombre else '',
                       'retirada': (x.get('gearStatusName') or '') == 'retired', 'actividades': ids, 'rodillo': rodillo})
    return salida


def _dispositivos(c):
    return [{'id': d['deviceId'], 'nombre': d.get('displayName') or d.get('productDisplayName') or str(d['deviceId'])}
            for d in (c.get_devices() or []) if d.get('courseCapable') and d.get('deviceStatus', 'active') == 'active']


def _recorrido(c, gpx, nombre, ids):
    """Importa el GPX como recorrido (Garmin convierte los waypoints en puntos del recorrido), lo guarda como privado
    y lo envía a los dispositivos. La importación no conserva la altitud: se pone la del GPX."""
    import math
    import xml.etree.ElementTree as ET
    with open(gpx, 'rb') as f:
        r = c.client.request('POST', 'connectapi', '/course-service/course/import', api=True,
                             files={'file': (os.path.basename(gpx), f, 'application/gpx+xml')})
    curso = r.json()
    geo = curso.get('geoPoints') or []
    if len(geo) < 2:
        raise RuntimeError('Garmin Connect no ha podido leer el track.')
    alt = {}
    for e in ET.parse(gpx).getroot().iter():
        if e.tag.endswith('trkpt'):
            z = next((x.text for x in e if x.tag.endswith('ele')), None)
            if z:
                alt[(round(float(e.get('lat')), 5), round(float(e.get('lon')), 5))] = float(z)
    ultima = None
    for g in geo:
        g['elevation'] = alt.get((round(g['latitude'], 5), round(g['longitude'], 5)), ultima)
        ultima = g['elevation']
    zs = [g['elevation'] for g in geo if g['elevation'] is not None]
    sube = sum(max(0, b - a) for a, b in zip(zs, zs[1:]))
    baja = sum(max(0, a - b) for a, b in zip(zs, zs[1:]))
    lat = [g['latitude'] for g in geo]
    lon = [g['longitude'] for g in geo]
    curso.update({
        'courseName': nombre[:80], 'rulePK': 2, 'activityTypePk': 2, 'coordinateSystem': 'WGS84', 'sourceTypeId': 3,
        'distanceMeter': geo[-1].get('distance') or 0, 'elevationGainMeter': round(sube, 1), 'elevationLossMeter': round(baja, 1),
        'startPoint': dict(geo[0]),
        'boundingBox': {'lowerLeft': {'latitude': min(lat), 'longitude': min(lon)},
                        'upperRight': {'latitude': max(lat), 'longitude': max(lon)},
                        'lowerLeftLatIsSet': True, 'lowerLeftLongIsSet': True, 'upperRightLatIsSet': True, 'upperRightLongIsSet': True},
    })
    for cp in curso.get('coursePoints') or []:
        if cp.get('elevation') is None:
            cp['elevation'] = alt.get((round(cp['lat'], 5), round(cp['lon'], 5)))
    guardado = c.client.request('POST', 'connectapi', '/course-service/course', api=True, json=curso).json()
    cid = guardado.get('courseId')
    if not cid:
        raise RuntimeError('Garmin Connect no ha guardado el recorrido.')
    enviados = []
    disp = {d['id']: d['nombre'] for d in _dispositivos(c)}
    msgs = [{'deviceId': int(i), 'messageUrl': f'course-service/course/fit/{cid}/{int(i)}?elevation=true',
             'messageType': 'courses', 'messageName': nombre[:80], 'groupName': None, 'priority': 1,
             'fileType': 'FIT', 'metaDataId': cid} for i in ids if int(i) in disp]
    if msgs:
        c.client.request('POST', 'connectapi', '/device-service/devicemessage/messages', api=True, json=msgs)
        enviados = [disp[m['deviceId']] for m in msgs]
    return {'curso': cid, 'enviados': enviados}


def _argumentos():
    a = sys.argv[1:]
    if a in (['probar'], ['equipo'], ['dispositivos']):
        return a[0], None, None
    if len(a) == 2 and a[0] == 'nombres' and a[1].isdigit() and 1 <= int(a[1]) <= 200:
        return a[0], int(a[1]), None
    if len(a) in (3, 4) and a[0] == 'recorrido' and os.path.isfile(a[1]) and a[2].strip():
        ids = [i for i in (a[3].split(',') if len(a) == 4 else []) if i.isdigit()]
        return a[0], a[1], (a[2].strip(), ids)
    if len(a) == 3 and a[0] == 'nombre' and a[1].isdigit() and a[2].strip():
        return a
    if len(a) == 3 and a[0] == 'peso':
        try:
            datetime.fromisoformat(a[1])
            if 30 <= float(a[2]) <= 200:
                return a
        except ValueError:
            pass
    sys.exit(__doc__.split('\n', 2)[2].split('\nSale')[0])


def main():
    orden, x, y = _argumentos()
    from garmindb import GarminConnectConfigManager
    from garmindb.garmin_connect_auth_adapter import GarminConnectAuthAdapter
    config = os.path.join(os.path.expanduser('~'), '.venb', 'garmin')  # rutas.GARMIN_CONFIG: aquí no se importa rutas
    g = GarminConnectAuthAdapter(GarminConnectConfigManager(config), mfa_prompt=_sin_mfa)
    try:
        g.login()
        if orden == 'probar':
            perfil = g.client.connectapi('/userprofile-service/socialProfile') or {}
            print(perfil.get('fullName') or perfil.get('displayName') or '')
        elif orden == 'nombre':
            g.client.set_activity_name(x, y.strip())
        elif orden == 'dispositivos':
            print(json.dumps(_dispositivos(g.client), ensure_ascii=False))
        elif orden == 'recorrido':
            print(json.dumps(_recorrido(g.client, x, *y), ensure_ascii=False))
        elif orden == 'equipo':
            print(json.dumps(_equipo(g.client)))
        elif orden == 'nombres':
            lista = g.client.connectapi('/activitylist-service/activities/search/activities', params={'start': 0, 'limit': x}) or []
            print(json.dumps({str(a['activityId']): a.get('activityName') or '' for a in lista if a.get('activityId')}, ensure_ascii=False))
        else:
            g.client.add_weigh_in(float(y), unitKey='kg', timestamp=x)
    except Exception as e:  # cualquier fallo de Garmin se comunica a VenB
        tipo = type(e).__name__
        if 'TooManyRequests' in tipo or re.search(r'\b(429|1015)\b|rate.?limit|Too Many Requests', str(e), re.I):
            sys.exit('Garmin ha bloqueado temporalmente el acceso desde tu conexión por demasiados intentos (429).')
        if re.search(r'MFA|two.?factor', f'{tipo} {e}', re.I):
            sys.exit('Tu cuenta de Garmin pide la verificación en dos pasos (MFA): VenB no puede conectarse así.')
        if 'NotFound' in tipo:
            sys.exit('Garmin Connect no encuentra esa actividad: quizá se ha borrado.')
        if 'Auth' in tipo:
            sys.exit('No se ha podido iniciar sesión en Garmin Connect: revisa el usuario y la contraseña en Ajustes.')
        if 'Connection' in tipo:
            sys.exit('Garmin Connect no responde. Inténtalo más tarde.')
        sys.exit(f'{tipo}: {e}')


if __name__ == '__main__':
    main()
