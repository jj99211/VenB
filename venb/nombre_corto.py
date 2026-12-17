"""Nombres de waypoint de 15 letras como máximo, que es lo que admiten los recorridos de Garmin (4.15).
El mismo criterio está en generador/app/planifica.js (nombreCorto): si se cambia uno, cambiar el otro."""
import re

MAX_GARMIN = 15
VACIAS = {'DE', 'DEL', 'LA', 'LAS', 'EL', 'LOS', 'Y', 'A', 'AL', 'EN'}
ABREV = {'PUERTO': 'PTO', 'SANTA': 'STA', 'SANTO': 'STO', 'SAN': 'S.', 'FUENTE': 'FTE', 'CARRETERA': 'CTRA',
         'ESTACION': 'EST', 'ESTACIÓN': 'EST', 'GASOLINERA': 'GASOL', 'AVITUALLAMIENTO': 'AVITU', 'CONTROL': 'CTRL',
         'COLLADO': 'COL', 'CASTILLO': 'CAST', 'MIRADOR': 'MIR', 'EMBALSE': 'EMB', 'NUESTRA': 'NTRA', 'SEÑORA': 'SRA',
         'ERMITA': 'ERM', 'CAMINO': 'CNO', 'AVENIDA': 'AVDA', 'PLAZA': 'PZA', 'GENERAL': 'GRAL', 'HOSTAL': 'HTAL',
         'RESTAURANTE': 'REST', 'CRUCE': 'CRUCE', 'PUEBLA': 'PBLA', 'VILLANUEVA': 'VVA', 'INFORMACION': 'INFO',
         'INFORMACIÓN': 'INFO'}


def _caso(original, nueva):
    return nueva if original.isupper() else nueva.capitalize()


def nombre_corto(texto, maximo=MAX_GARMIN):
    """Abrevia un nombre: conserva el prefijo de control («C3_»), quita palabras vacías, usa abreviaturas habituales
    y, si aún no cabe, recorta con punto la palabra más larga."""
    texto = re.sub(r'\s+', ' ', (texto or '').strip())
    if len(texto) <= maximo:
        return texto
    m = re.match(r'^([A-Za-z]{1,3}\d+_)(.*)$', texto)
    pre, resto = (m.group(1), m.group(2)) if m else ('', texto)
    cabe = maximo - len(pre)
    pal = resto.split(' ')
    largo = lambda: len(' '.join(pal))
    if largo() > cabe:
        pal = [w for i, w in enumerate(pal) if i == 0 or w.upper() not in VACIAS] or pal
    for i, w in enumerate(pal):
        if largo() <= cabe:
            break
        if w.upper() in ABREV:
            pal[i] = _caso(w, ABREV[w.upper()])
    while largo() > cabe:
        cand = [(len(w), i) for i, w in enumerate(pal) if len(w) > 4 and not w.endswith('.')]
        if not cand:
            break
        n, i = max(cand, key=lambda c: (c[0], -c[1]))      # a igual largo, la primera (la última suele ser la que distingue)
        pal[i] = pal[i][:max(3, n - (largo() - cabe) - 1)] + '.'
    return (pre + ' '.join(pal))[:maximo].rstrip()
