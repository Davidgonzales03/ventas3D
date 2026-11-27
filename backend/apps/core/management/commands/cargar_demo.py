"""Productos de demostración para ver la tienda funcionando (códigos DEMO-*).

Modelos 3D e imágenes con licencia CC0 (dominio público), en backend/demo/:
- Poly Haven (polyhaven.com): Classic Laptop (Arrangemonk), Gamepad (Josh Dean),
  Circuit Board y Television 02 (Benny Weimer).
- Khronos glTF Sample Assets: BoomBox (Microsoft).
Optimizados con gltf-transform (meshopt + texturas WebP 2048 px).
"""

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

from apps.catalogo.models import Categoria, Marca, Modelo3D, Producto, UnidadMedida
from apps.inventario.models import Almacen, DetalleIngreso, Ingreso
from apps.inventario.services import crear_ingreso

CARPETA = Path(settings.BASE_DIR) / 'demo'
MOTIVO_INGRESO = 'Carga de productos de demostración'

POLYHAVEN = 'CC0 1.0 (Poly Haven)'

PRODUCTOS = [
    # ---------------- Con modelo 3D
    {
        'codigo': 'DEMO-3D-LAP', 'nombre': 'Laptop Retro Clásica', 'categoria': 'Laptops', 'marca': 'EMSERTEC',
        'precio': '2450', 'stock': 6, 'destacado': True, 'garantia': 12,
        'descripcion': 'Un clásico de los 90 con teclado completo y trackball integrado. Ideal para coleccionistas y amantes del diseño retro.',
        'specs': [('Pantalla', '10.4" monocromática'), ('Teclado', 'QWERTY completo con teclado numérico'), ('Puntero', 'Trackball integrado'), ('Almacenamiento', 'Unidad de disquete 3.5"')],
        'modelo3d': ('laptop-clasica', 'Arrangemonk', POLYHAVEN, 'https://polyhaven.com/a/classic_laptop', 'studio'),
    },
    {
        'codigo': 'DEMO-3D-GAM', 'nombre': 'Gamepad Inalámbrico Pro', 'categoria': 'Periféricos', 'marca': 'EMSERTEC',
        'precio': '289', 'stock': 25, 'destacado': True, 'garantia': 6,
        'descripcion': 'Control ergonómico con gatillos analógicos y vibración. Compatible con PC y consolas.',
        'specs': [('Conexión', 'Bluetooth 5.0 / USB-C'), ('Batería', 'Hasta 20 horas'), ('Compatibilidad', 'PC, Android, consolas')],
        'modelo3d': ('gamepad', 'Josh Dean', POLYHAVEN, 'https://polyhaven.com/a/gamepad', 'city'),
    },
    {
        'codigo': 'DEMO-3D-PCB', 'nombre': 'Placa de Desarrollo Retro', 'categoria': 'Componentes', 'marca': 'EMSERTEC',
        'precio': '180', 'stock': 12, 'destacado': False, 'garantia': 3,
        'descripcion': 'Placa de circuito para proyectos de electrónica y aprendizaje.',
        'specs': [('Tipo', 'Placa de circuito impreso'), ('Uso', 'Proyectos educativos')],
        'modelo3d': ('placa-circuito', 'Benny Weimer', POLYHAVEN, 'https://polyhaven.com/a/circuit_board', 'warehouse'),
    },
    {
        'codigo': 'DEMO-3D-MON', 'nombre': 'Monitor Retro CRT 14"', 'categoria': 'Monitores', 'marca': 'EMSERTEC',
        'precio': '950', 'stock': 3, 'minimo': 5, 'destacado': True, 'garantia': 6,
        'descripcion': 'Pantalla CRT de estilo vintage, perfecta para setups retro y consolas clásicas.',
        'specs': [('Tamaño', '14 pulgadas'), ('Tecnología', 'CRT'), ('Entradas', 'Antena / AV')],
        'modelo3d': ('monitor-retro', 'Benny Weimer', POLYHAVEN, 'https://polyhaven.com/a/television_02', 'apartment'),
    },
    {
        'codigo': 'DEMO-3D-AUD', 'nombre': 'Parlante BoomBox Bluetooth', 'categoria': 'Audio', 'marca': 'EMSERTEC',
        'precio': '690', 'stock': 10, 'destacado': True, 'garantia': 12,
        'descripcion': 'Sonido potente con estética boombox. Conéctalo por Bluetooth y llévalo a todas partes.',
        'specs': [('Potencia', '40 W RMS'), ('Conexión', 'Bluetooth 5.3 / AUX'), ('Batería', '12 horas')],
        'modelo3d': ('parlante-boombox', 'Microsoft', 'CC0 1.0 (Khronos glTF Sample Assets)',
                     'https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/BoomBox', 'sunset'),
    },
    # ---------------- Sin modelo 3D
    {'codigo': 'DEMO-LAP-01', 'nombre': 'ASUS TUF Gaming F15', 'categoria': 'Laptops', 'marca': 'ASUS', 'precio': '9800', 'stock': 4, 'destacado': True, 'garantia': 12,
     'specs': [('Procesador', 'Intel Core i7-12700H'), ('Gráfica', 'NVIDIA RTX 4060 8 GB'), ('RAM', '16 GB DDR5'), ('Almacenamiento', 'SSD 512 GB'), ('Pantalla', '15.6" FHD 144 Hz')]},
    {'codigo': 'DEMO-LAP-02', 'nombre': 'Lenovo IdeaPad Slim 3', 'categoria': 'Laptops', 'marca': 'Lenovo', 'precio': '5200', 'stock': 7, 'garantia': 12,
     'specs': [('Procesador', 'AMD Ryzen 5 7520U'), ('RAM', '8 GB'), ('Almacenamiento', 'SSD 512 GB'), ('Pantalla', '15.6" FHD')]},
    {'codigo': 'DEMO-MON-01', 'nombre': 'Samsung Odyssey G5 27"', 'categoria': 'Monitores', 'marca': 'Samsung', 'precio': '2900', 'stock': 5, 'garantia': 12,
     'specs': [('Resolución', '2560 × 1440 (QHD)'), ('Frecuencia', '165 Hz'), ('Panel', 'VA curvo 1000R')]},
    {'codigo': 'DEMO-MON-02', 'nombre': 'LG UltraGear 24"', 'categoria': 'Monitores', 'marca': 'LG', 'precio': '1850', 'stock': 0, 'garantia': 12,
     'specs': [('Resolución', '1920 × 1080'), ('Frecuencia', '144 Hz'), ('Panel', 'IPS 1 ms')]},
    {'codigo': 'DEMO-PER-01', 'nombre': 'Logitech G502 HERO', 'categoria': 'Periféricos', 'marca': 'Logitech', 'precio': '420', 'stock': 30, 'destacado': True, 'garantia': 12,
     'specs': [('Sensor', 'HERO 25K'), ('Botones', '11 programables'), ('Peso', 'Ajustable')]},
    {'codigo': 'DEMO-PER-02', 'nombre': 'Razer BlackWidow V4', 'categoria': 'Periféricos', 'marca': 'Razer', 'precio': '1150', 'stock': 8, 'garantia': 12,
     'specs': [('Switches', 'Razer Green (táctiles)'), ('Iluminación', 'Chroma RGB'), ('Formato', 'Full size')]},
    {'codigo': 'DEMO-AUD-01', 'nombre': 'HyperX Cloud II', 'categoria': 'Audio', 'marca': 'HyperX', 'precio': '690', 'stock': 15, 'garantia': 12,
     'specs': [('Sonido', '7.1 virtual'), ('Micrófono', 'Desmontable con cancelación de ruido'), ('Conexión', 'USB / 3.5 mm')]},
    {'codigo': 'DEMO-ALM-01', 'nombre': 'Kingston NV2 1 TB', 'categoria': 'Almacenamiento', 'marca': 'Kingston', 'precio': '520', 'stock': 20, 'garantia': 36,
     'specs': [('Interfaz', 'PCIe 4.0 NVMe'), ('Lectura', 'Hasta 3500 MB/s'), ('Formato', 'M.2 2280')]},
    {'codigo': 'DEMO-COM-01', 'nombre': 'Corsair Vengeance 16 GB DDR5', 'categoria': 'Componentes', 'marca': 'Corsair', 'precio': '650', 'stock': 14, 'garantia': 24,
     'specs': [('Capacidad', '16 GB (2 × 8 GB)'), ('Velocidad', '5600 MHz'), ('Latencia', 'CL36')]},
    {'codigo': 'DEMO-RED-01', 'nombre': 'TP-Link Archer AX55', 'categoria': 'Redes', 'marca': 'TP-Link', 'precio': '640', 'stock': 9, 'garantia': 24,
     'specs': [('Estándar', 'Wi-Fi 6 (AX3000)'), ('Puertos', '4 × Gigabit LAN'), ('Antenas', '4 externas')]},
    # ---------------- Preventa (productos propios de lanzamiento)
    {'codigo': 'DEMO-PRE-01', 'nombre': 'Laptop Gamer EMSERTEC Titan X', 'categoria': 'Laptops', 'marca': 'EMSERTEC', 'precio': '12900', 'stock': 0,
     'preventa_dias': 45, 'destacado': True, 'garantia': 24,
     'descripcion': 'Nuestro primer equipo de marca propia. Resérvalo ahora y recíbelo entre los primeros.',
     'specs': [('Procesador', 'Intel Core Ultra 9'), ('Gráfica', 'RTX serie 50'), ('RAM', '32 GB DDR5'), ('Pantalla', '16" QHD+ 240 Hz')]},
    {'codigo': 'DEMO-PRE-02', 'nombre': 'Teclado Mecánico EMSERTEC K1 Pro', 'categoria': 'Periféricos', 'marca': 'EMSERTEC', 'precio': '590', 'stock': 0,
     'preventa_dias': 20, 'garantia': 12,
     'descripcion': 'Teclado 75% hot-swap con perilla de volumen y retroiluminación roja.',
     'specs': [('Formato', '75%'), ('Switches', 'Hot-swap'), ('Conexión', 'USB-C / 2.4 GHz / Bluetooth')]},
]


class Command(BaseCommand):
    help = 'Carga (o con --borrar elimina) productos de demostración DEMO-* con imágenes y modelos 3D CC0.'

    def add_arguments(self, parser):
        parser.add_argument('--borrar', action='store_true', help='Elimina los productos DEMO-* y su stock de demostración')

    def handle(self, *args, **opciones):
        if opciones['borrar']:
            self._borrar()
        else:
            self._cargar()

    @transaction.atomic
    def _cargar(self):
        admin = get_user_model().objects.filter(is_superuser=True, is_active=True).first()
        if admin is None:
            raise CommandError('Crea primero un superusuario (manage.py createsuperuser): registra el ingreso de stock.')
        unidad = UnidadMedida.objects.get(abreviatura='u')
        marca_propia, _ = Marca.objects.get_or_create(nombre='EMSERTEC', defaults={'origen': 'Bolivia'})
        tienda_id = Almacen.objects.get(es_tienda=True).pk

        lineas, nuevos = [], 0
        for datos in PRODUCTOS:
            if Producto.objects.filter(codigo=datos['codigo']).exists():
                continue
            nuevos += 1
            dias = datos.get('preventa_dias')
            producto = Producto.objects.create(
                codigo=datos['codigo'],
                nombre=datos['nombre'],
                descripcion=datos.get('descripcion', ''),
                especificaciones=[{'nombre': n, 'valor': v} for n, v in datos['specs']],
                precio_venta=Decimal(datos['precio']),
                precio_compra=(Decimal(datos['precio']) * Decimal('0.75')).quantize(Decimal('1')),
                garantia_meses=datos.get('garantia', 0),
                destacado=datos.get('destacado', False),
                es_preventa=bool(dias),
                fecha_lanzamiento=timezone.localdate() + timedelta(days=dias) if dias else None,
                categoria=Categoria.objects.get(nombre=datos['categoria']),
                marca=marca_propia if datos['marca'] == 'EMSERTEC' else Marca.objects.get(nombre=datos['marca']),
                unidad_medida=unidad,
            )
            if 'modelo3d' in datos:
                self._adjuntar_3d(producto, *datos['modelo3d'])
            if datos['stock'] > 0:
                lineas.append({'producto_id': producto.pk, 'almacen_id': tienda_id, 'cantidad': datos['stock']})

        if lineas:
            crear_ingreso(admin, {'motivo': MOTIVO_INGRESO, 'observacion': 'Generado por manage.py cargar_demo', 'detalles': lineas})
        for datos in PRODUCTOS:
            if 'minimo' in datos:
                Producto.objects.get(codigo=datos['codigo']).controles.update(stock_minimo=datos['minimo'])
        self.stdout.write(self.style.SUCCESS(
            f'{nuevos} productos de demostración creados ({len(PRODUCTOS) - nuevos} ya existían).'
        ))

    def _adjuntar_3d(self, producto, archivo, autor, licencia, fuente, entorno):
        with open(CARPETA / 'imagenes' / f'{archivo}.webp', 'rb') as imagen:
            producto.imagen.save(f'{archivo}.webp', File(imagen), save=True)
        modelo = Modelo3D(
            producto=producto, autor=autor, licencia=licencia, fuente_url=fuente, entorno=entorno, color_fondo='#111114'
        )
        with open(CARPETA / 'modelos' / f'{archivo}.glb', 'rb') as glb:
            modelo.archivo_glb.save(f'{archivo}.glb', File(glb), save=False)
        with open(CARPETA / 'imagenes' / f'{archivo}.webp', 'rb') as poster:
            modelo.poster.save(f'{archivo}-poster.webp', File(poster), save=False)
        modelo.save()

    @transaction.atomic
    def _borrar(self):
        demo = Producto.objects.filter(codigo__startswith='DEMO-')
        DetalleIngreso.objects.filter(control__producto__in=demo).delete()
        Ingreso.objects.filter(motivo=MOTIVO_INGRESO, detalles__isnull=True).delete()
        archivos = [p.imagen for p in demo if p.imagen]
        for modelo in Modelo3D.objects.filter(producto__in=demo):
            archivos += [f for f in (modelo.archivo_glb, modelo.poster) if f]
        try:
            for producto in demo:
                producto.controles.all().delete()
            cantidad = demo.count()
            demo.delete()
        except ProtectedError:
            raise CommandError('Algún producto DEMO-* ya tiene ventas, compras o preventas: anúlalas antes de borrar la demo.')
        for archivo in archivos:
            archivo.storage.delete(archivo.name)
        self.stdout.write(self.style.SUCCESS(f'{cantidad} productos de demostración eliminados.'))
