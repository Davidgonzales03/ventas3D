"""Respaldo completo: base de datos (pg_dump, formato custom) y archivos subidos (media) en una carpeta con fecha.

Uso:
    python manage.py respaldar                       # en backend/respaldos/, conserva los últimos 7
    python manage.py respaldar --destino D:/copias --conservar 30

Restaurar (en una base vacía):
    pg_restore --no-owner --no-privileges -d <base> respaldos/<fecha>/base.dump
    y descomprimir media.zip dentro de la carpeta media/.
"""

import os
import shutil
import subprocess
import zipfile
from glob import glob
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

PREFIJO = 'respaldo_'


def buscar_pg_dump():
    """PG_DUMP del entorno, el del PATH, o el de una instalación estándar de PostgreSQL en Windows (la más nueva)."""
    candidatos = [os.environ.get('PG_DUMP'), shutil.which('pg_dump')]
    candidatos += sorted(glob('C:/Program Files/PostgreSQL/*/bin/pg_dump.exe'), reverse=True)
    for ruta in candidatos:
        if ruta and Path(ruta).is_file():
            return ruta
    raise CommandError('No se encontró pg_dump. Instala las herramientas de PostgreSQL o indica su ruta en la variable PG_DUMP.')


def respaldar_base(destino, pg_dump):
    bd = settings.DATABASES['default']
    archivo = destino / 'base.dump'
    comando = [
        pg_dump, '--format=custom', '--no-owner', '--no-privileges',
        '--host', bd.get('HOST') or 'localhost', '--port', str(bd.get('PORT') or 5432),
        '--username', bd['USER'], '--dbname', bd['NAME'], '--file', str(archivo),
    ]
    entorno = {**os.environ, 'PGPASSWORD': bd.get('PASSWORD') or ''}  # nunca va a la línea de comandos
    resultado = subprocess.run(comando, env=entorno, capture_output=True, text=True)
    if resultado.returncode != 0:
        raise CommandError(f'pg_dump falló: {resultado.stderr.strip()}')
    return archivo


def respaldar_media(destino):
    origen = Path(settings.MEDIA_ROOT)
    archivo = destino / 'media.zip'
    cantidad = 0
    with zipfile.ZipFile(archivo, 'w', zipfile.ZIP_DEFLATED) as zip_:
        if origen.is_dir():
            for ruta in sorted(origen.rglob('*')):
                if ruta.is_file():
                    zip_.write(ruta, ruta.relative_to(origen).as_posix())
                    cantidad += 1
    return archivo, cantidad


def _mb(ruta):
    return ruta.stat().st_size / 1024 / 1024


def rotar(carpeta, conservar):
    """Borra los respaldos más viejos y deja los `conservar` más recientes (solo carpetas creadas por este comando)."""
    respaldos = sorted(p for p in carpeta.iterdir() if p.is_dir() and p.name.startswith(PREFIJO))
    viejos = respaldos[:-conservar] if conservar else []
    for viejo in viejos:
        shutil.rmtree(viejo)
    return len(viejos)


class Command(BaseCommand):
    help = 'Respalda la base de datos y los archivos subidos en una carpeta con fecha, conservando los últimos N.'

    def add_arguments(self, parser):
        parser.add_argument('--destino', default=str(Path(settings.BASE_DIR) / 'respaldos'), help='Carpeta de respaldos')
        parser.add_argument('--conservar', type=int, default=7, help='Cuántos respaldos guardar (0 = todos)')

    def handle(self, *args, destino, conservar, **options):
        if conservar < 0:
            raise CommandError('--conservar no puede ser negativo.')
        carpeta = Path(destino)
        nuevo = carpeta / f'{PREFIJO}{timezone.localtime():%Y-%m-%d_%H%M%S}'
        nuevo.mkdir(parents=True, exist_ok=False)
        try:
            base = respaldar_base(nuevo, buscar_pg_dump())
            media, cantidad = respaldar_media(nuevo)
        except Exception:
            shutil.rmtree(nuevo, ignore_errors=True)  # no deja respaldos a medias
            raise
        borrados = rotar(carpeta, conservar)
        self.stdout.write(self.style.SUCCESS(
            f'Respaldo listo en {nuevo}\n'
            f'  base.dump: {_mb(base):.1f} MB\n'
            f'  media.zip: {cantidad} archivos, {_mb(media):.1f} MB\n'
            f'  respaldos viejos borrados: {borrados}'
        ))
