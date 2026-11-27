"""Validación y limpieza de archivos subidos (imágenes, modelos GLB)."""

from pathlib import Path

from django.core.files.storage import default_storage
from django.db import transaction
from PIL import Image

from .errors import ErrorNegocio

MB = 1024 * 1024
MAX_IMAGEN_MB = 5
MAX_GLB_MB = 200
EXTENSIONES_IMAGEN = {'jpg', 'jpeg', 'png', 'webp'}


def _extension(archivo):
    return Path(archivo.name).suffix.lower().lstrip('.')


def validar_imagen(archivo, etiqueta='La imagen'):
    if archivo.size > MAX_IMAGEN_MB * MB:
        raise ErrorNegocio(f'{etiqueta} supera el máximo de {MAX_IMAGEN_MB} MB.')
    if _extension(archivo) not in EXTENSIONES_IMAGEN:
        raise ErrorNegocio(f'{etiqueta} debe ser JPG, PNG o WEBP.')
    try:
        Image.open(archivo).verify()
    except Exception:
        raise ErrorNegocio(f'{etiqueta} no es un archivo de imagen válido.')
    finally:
        archivo.seek(0)


def validar_comprobante(archivo):
    """Comprobante de pago: imagen (JPG, PNG, WEBP) o PDF, hasta 5 MB."""
    if _extension(archivo) == 'pdf':
        if archivo.size > MAX_IMAGEN_MB * MB:
            raise ErrorNegocio(f'El comprobante supera el máximo de {MAX_IMAGEN_MB} MB.')
        cabecera = archivo.read(5)
        archivo.seek(0)
        if cabecera != b'%PDF-':
            raise ErrorNegocio('El comprobante no es un PDF válido.')
        return
    validar_imagen(archivo, 'El comprobante')


def validar_glb(archivo):
    if archivo.size > MAX_GLB_MB * MB:
        raise ErrorNegocio(f'El modelo 3D supera el máximo de {MAX_GLB_MB} MB. Optimízalo antes de subirlo.')
    if _extension(archivo) != 'glb':
        raise ErrorNegocio('El modelo 3D debe ser un archivo .glb.')
    cabecera = archivo.read(4)
    archivo.seek(0)
    if cabecera != b'glTF':
        raise ErrorNegocio('El archivo no es un modelo GLB válido.')


def reemplazar_archivo(instancia, campo, nuevo):
    """Asigna el archivo nuevo y devuelve el nombre del anterior para borrarlo tras guardar."""
    anterior = getattr(instancia, campo)
    setattr(instancia, campo, nuevo)
    return anterior.name if anterior else None


def borrar_al_confirmar(*nombres):
    """Borra archivos del storage solo si la transacción se confirma (nunca deja la BD apuntando a la nada)."""
    nombres = [n for n in nombres if n]
    if nombres:
        transaction.on_commit(lambda: [default_storage.delete(n) for n in nombres])


def url_absoluta(info, archivo):
    if not archivo:
        return None
    return info.context.request.build_absolute_uri(archivo.url)
