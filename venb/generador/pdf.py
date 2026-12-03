"""Compresión de los PDF generados (infografía, fichas, mapas) con Ghostscript, si está instalado.

Los PDF con el mapa del IGN llevan la imagen sin pérdida (~10 MB); recomprimida en JPEG de calidad alta y como mucho a
150 ppp queda en ~1 MB sin diferencia visible en pantalla ni en una impresión A4. Textos, perfil e iconos siguen siendo
vectoriales. Sin Ghostscript (Windows lo instala aparte), o si el resultado no pesa menos, el PDF se queda como estaba.
"""
import os
import shutil
import subprocess
import tempfile

OPCIONES = ['-q', '-dNOPAUSE', '-dBATCH', '-dSAFER', '-sDEVICE=pdfwrite', '-dCompatibilityLevel=1.6',
            '-dDownsampleColorImages=true', '-dColorImageResolution=150', '-dColorImageDownsampleType=/Bicubic',
            '-dAutoFilterColorImages=false', '-dColorImageFilter=/DCTEncode', '-dJPEGQ=85', '-dDetectDuplicateImages=true']


def ghostscript():
    """Orden de Ghostscript, o None si no está instalado."""
    for orden in ('gs', 'gswin64c', 'gswin32c'):
        ruta = shutil.which(orden)
        if ruta:
            return ruta
    if os.name == 'nt':     # instalado sin añadirlo al PATH
        import glob
        for base in (os.environ.get('ProgramFiles', r'C:\Program Files'), os.environ.get('ProgramFiles(x86)', '')):
            hallado = sorted(glob.glob(os.path.join(base, 'gs', 'gs*', 'bin', 'gswin*c.exe')))
            if hallado:
                return hallado[-1]
    return None


def comprimir(ruta, gs=None):
    """Comprime un PDF en su sitio. Devuelve (tamaño antes, tamaño después) o None si no se ha tocado."""
    gs = gs or ghostscript()
    if not gs or not os.path.isfile(ruta):
        return None
    antes = os.path.getsize(ruta)
    # en una carpeta temporal y con nombres sencillos (Ghostscript no se lleva bien con algunas rutas de Windows)
    with tempfile.TemporaryDirectory() as tmp:
        ent, sal = os.path.join(tmp, 'in.pdf'), os.path.join(tmp, 'out.pdf')
        shutil.copyfile(ruta, ent)
        try:
            subprocess.run([gs] + OPCIONES + ['-sOutputFile=' + sal, ent], check=True, timeout=300,
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        except Exception:
            return None
        despues = os.path.getsize(sal) if os.path.exists(sal) else 0
        if not 0 < despues < antes * 0.95:
            return None
        shutil.copyfile(sal, ruta)
    return antes, despues


def comprimir_carpeta(carpeta, aviso=print):
    """Comprime todos los PDF de la carpeta (y subcarpetas). Sin Ghostscript, no hace nada."""
    gs = ghostscript()
    if not gs:
        return
    total_a = total_d = 0
    for raiz, _, ficheros in os.walk(carpeta):
        for f in ficheros:
            if f.lower().endswith('.pdf'):
                r = comprimir(os.path.join(raiz, f), gs)
                if r:
                    total_a += r[0]
                    total_d += r[1]
    if total_a:
        aviso(f'  PDF comprimidos: {total_a / 1e6:.1f} MB → {total_d / 1e6:.1f} MB')
