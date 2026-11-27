"""Catálogo Redragon (unos 60 productos con fotos reales) a partir de backend/demo/redragon/.

Los datos e imágenes se bajan una vez con demo/redragon/descargar.py; este comando solo lee esa carpeta
(no necesita internet). Crea las categorías que falten, la marca Redragon, los productos con su galería
y su stock con un ingreso de inventario. Con --borrar lo elimina todo (si no tiene ventas).
"""

import json
import zlib
from datetime import timedelta
from decimal import Decimal
from pathlib import Path

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.files import File
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.db.models import ProtectedError
from django.utils import timezone

from apps.catalogo.models import Categoria, Marca, Producto, ProductoImagen, UnidadMedida
from apps.inventario.models import Almacen, ControlProducto, DetalleIngreso, Ingreso
from apps.inventario.services import crear_ingreso

CARPETA = Path(settings.BASE_DIR) / 'demo' / 'redragon'
MOTIVO_INGRESO = 'Carga del catálogo Redragon'
PREFIJO = 'RD-'

CATEGORIAS = {
    'Teclados': 'Teclados mecánicos, magnéticos y low profile para gaming',
    'Mouse': 'Mouse gamer con cable e inalámbricos',
    'Mandos': 'Controles para PC y consolas',
    'Streaming': 'Cámaras web, micrófonos, capturadoras y accesorios para crear contenido',
    'Combos gamer': 'Teclado, mouse y más en un solo paquete',
    'Mousepads': 'Alfombrillas para mouse de control y velocidad',
    'Gabinetes': 'Cases para armar tu PC',
    'Fuentes de poder': 'Fuentes certificadas para tu PC',
    'Refrigeración': 'Disipadores y refrigeración líquida',
    'Mobiliario gamer': 'Sillas, escritorios, cockpits y organizadores para tu setup',
}


def _stock_inicial(codigo):
    """Stock de muestra entre 4 y 24, siempre el mismo para cada código (no depende del azar)."""
    return 4 + zlib.crc32(codigo.encode()) % 21


class Command(BaseCommand):
    help = 'Carga (o con --borrar elimina) el catálogo Redragon de demo/redragon/ (productos RD-*).'

    def add_arguments(self, parser):
        parser.add_argument('--borrar', action='store_true', help='Elimina los productos RD-* y su stock')
        parser.add_argument('--actualizar', action='store_true', help='En los productos que ya existen, actualiza nombre, textos, precio y categoría')
        parser.add_argument('--ocultar-demo-sin-foto', action='store_true', help='Desactiva los productos DEMO-* que no tienen imagen')

    def handle(self, *args, **opciones):
        if opciones['borrar']:
            self._borrar()
            return
        self._cargar(opciones['actualizar'])
        if opciones['ocultar_demo_sin_foto']:
            ocultos = Producto.objects.filter(codigo__startswith='DEMO-', imagen='').update(estado=Producto.Estado.INACTIVO)
            self.stdout.write(f'{ocultos} productos DEMO-* sin imagen quedaron inactivos (se reactivan desde el panel).')

    @transaction.atomic
    def _cargar(self, actualizar=False):
        archivo = CARPETA / 'catalogo.json'
        if not archivo.exists():
            raise CommandError('Falta demo/redragon/catalogo.json: ejecuta primero demo/redragon/descargar.py')
        admin = get_user_model().objects.filter(is_superuser=True, is_active=True).first()
        if admin is None:
            raise CommandError('Crea primero un superusuario (manage.py createsuperuser): registra el ingreso de stock.')

        categorias = {}
        for nombre, descripcion in CATEGORIAS.items():
            categorias[nombre], _ = Categoria.objects.get_or_create(nombre=nombre, defaults={'descripcion': descripcion})
        for nombre in ('Audio', 'Monitores'):
            categorias[nombre] = Categoria.objects.get(nombre=nombre)
        marca, _ = Marca.objects.get_or_create(nombre='Redragon', defaults={'origen': 'China', 'web': 'https://redragon.es'})
        logo = CARPETA / 'logo-redragon.png'
        if logo.exists() and not marca.logo:
            with open(logo, 'rb') as contenido:
                marca.logo.save('redragon.png', File(contenido), save=True)
        unidad = UnidadMedida.objects.get(abreviatura='u')
        tienda = Almacen.objects.get(es_tienda=True)

        lineas, nuevos, actualizados = [], 0, 0
        catalogo = json.loads(archivo.read_text(encoding='utf-8'))
        for datos in catalogo:
            existente = Producto.objects.filter(codigo=datos['codigo']).first()
            if existente:
                if actualizar:
                    # El stock, las fotos y el estado no se tocan: solo los datos que vienen de catalogo.json
                    precio = Decimal(datos['precio'])
                    Producto.objects.filter(pk=existente.pk).update(
                        nombre=datos['nombre'], modelo=datos.get('modelo', ''), descripcion=datos['descripcion'],
                        especificaciones=datos['especificaciones'], precio_venta=precio,
                        precio_compra=(precio * Decimal('0.72')).quantize(Decimal('1')),
                        destacado=datos.get('destacado', False), categoria=categorias[datos['categoria']],
                    )
                    actualizados += 1
                continue
            nuevos += 1
            precio = Decimal(datos['precio'])
            dias = datos.get('preventa_dias')
            producto = Producto(
                codigo=datos['codigo'],
                nombre=datos['nombre'],
                modelo=datos.get('modelo', ''),
                descripcion=datos['descripcion'],
                especificaciones=datos['especificaciones'],
                precio_venta=precio,
                precio_compra=(precio * Decimal('0.72')).quantize(Decimal('1')),
                garantia_meses=12,
                destacado=datos.get('destacado', False),
                es_preventa=bool(dias),
                fecha_lanzamiento=timezone.localdate() + timedelta(days=dias) if dias else None,
                categoria=categorias[datos['categoria']],
                marca=marca,
                unidad_medida=unidad,
            )
            with open(CARPETA / 'imagenes' / datos['imagen'], 'rb') as imagen:
                producto.imagen.save(datos['imagen'], File(imagen), save=False)
            producto.save()
            for orden, nombre_foto in enumerate(datos['galeria'], start=1):
                foto = ProductoImagen(producto=producto, texto_alternativo=f'{producto.nombre} ({orden})', orden=orden)
                with open(CARPETA / 'imagenes' / nombre_foto, 'rb') as contenido:
                    foto.imagen.save(nombre_foto, File(contenido), save=True)
            if not dias:
                lineas.append({'producto_id': producto.pk, 'almacen_id': tienda.pk, 'cantidad': _stock_inicial(producto.codigo)})

        if lineas:
            crear_ingreso(admin, {'motivo': MOTIVO_INGRESO, 'observacion': 'Generado por manage.py cargar_redragon', 'detalles': lineas})
            ControlProducto.objects.filter(producto__codigo__startswith=PREFIJO).update(stock_minimo=3)
        resumen = f'{nuevos} productos Redragon creados ({len(catalogo) - nuevos} ya existían'
        self.stdout.write(self.style.SUCCESS(f'{resumen}{f", {actualizados} actualizados" if actualizar else ""}).'))

    @transaction.atomic
    def _borrar(self):
        productos = Producto.objects.filter(codigo__startswith=PREFIJO)
        archivos = [p.imagen for p in productos if p.imagen]
        archivos += [i.imagen for i in ProductoImagen.objects.filter(producto__in=productos)]
        DetalleIngreso.objects.filter(control__producto__in=productos).delete()
        Ingreso.objects.filter(motivo=MOTIVO_INGRESO, detalles__isnull=True).delete()
        try:
            for producto in productos:
                producto.controles.all().delete()
            cantidad = productos.count()
            productos.delete()
        except ProtectedError:
            raise CommandError('Algún producto RD-* ya tiene ventas, compras o preventas: bórralas antes (p. ej. cargar_ventas_demo --borrar).')
        for archivo in archivos:
            archivo.storage.delete(archivo.name)
        self.stdout.write(self.style.SUCCESS(f'{cantidad} productos Redragon eliminados.'))
