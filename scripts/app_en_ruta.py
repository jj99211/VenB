"""Escribe la carpeta de VenB en ruta (la aplicación para el móvil) para subirla a la web de VenB.

    python scripts/app_en_ruta.py <carpeta de destino>

Se sube a https://www.vivirenbici.es/uploads/rutas/app/ (planificador.APP_EN_RUTA), sustituyendo lo que haya. Es la
única copia de la aplicación: las rutas de cualquier web la abren con su botón «Llevar en el móvil».
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'venb'))
import planificador as PL  # noqa: E402


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    destino = sys.argv[1]
    os.makedirs(destino, exist_ok=True)
    for nombre, datos in PL.archivos_app().items():
        with open(os.path.join(destino, nombre), 'wb') as f:
            f.write(datos)
    print(f'VenB en ruta escrita en {destino}: súbela a {PL.APP_EN_RUTA}')


if __name__ == '__main__':
    main()
