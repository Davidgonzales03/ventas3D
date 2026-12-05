import io
import os
from datetime import timedelta

from django.core.management import CommandError, call_command
from django.test import TestCase
from django.utils import timezone

from apps.catalogo.models import Modelo3D, Producto, ProductoImagen
from apps.core.testing import ApiTestCase, crear_producto
from apps.inventario.models import ControlProducto, Ingreso
from apps.pagos.models import Pago
from apps.usuarios.models import Usuario
from apps.ventas.models import NotaVenta, Preventa


class CargarDemoTests(ApiTestCase):
    def cargar(self, *argumentos):
        call_command('cargar_demo', *argumentos, stdout=io.StringIO())

    def test_exige_un_superusuario(self):
        with self.assertRaises(CommandError):
            self.cargar()

    def test_cargar_es_idempotente_y_borrar_lo_deshace(self):
        Usuario.objects.create_superuser('admin', 'admin@p.bo', 'x', nombre_completo='Admin')
        self.cargar()
        self.cargar()  # la segunda vez no duplica
        demo = Producto.objects.filter(codigo__startswith='DEMO-')
        self.assertEqual(demo.count(), 17)
        self.assertEqual(Modelo3D.objects.count(), 5)
        self.assertEqual(Ingreso.objects.count(), 1, 'El stock entra con un solo ingreso de inventario')
        laptop = Producto.objects.get(codigo='DEMO-3D-LAP')
        self.assertEqual(self.stock(laptop), 6)
        with laptop.modelo3d.archivo_glb.open('rb') as glb:  # cerrarlo: en Windows un archivo abierto no se puede borrar
            self.assertEqual(glb.read(4), b'glTF')
        rutas = [laptop.imagen.path, laptop.modelo3d.archivo_glb.path]

        r = self.gql('{ productos(filtro:{conModelo3d:true}){ totalCount } }')
        self.assertEqual(self.ok(r, 'productos')['totalCount'], 5)

        self.cargar('--borrar')
        self.assertFalse(demo.exists())
        self.assertFalse(ControlProducto.objects.exists())
        self.assertFalse(Ingreso.objects.exists())
        self.assertFalse(any(os.path.exists(ruta) for ruta in rutas), 'Los archivos también se borran')


class CargarVentasDemoTests(ApiTestCase):
    def test_genera_historial_y_borrar_deja_el_stock_como_estaba(self):
        Usuario.objects.create_superuser('admin', 'admin@p.bo', 'x', nombre_completo='Admin')
        call_command('cargar_demo', stdout=io.StringIO())
        stock_inicial = {p.codigo: self.stock(p) or 0 for p in Producto.objects.all()}

        call_command('cargar_ventas_demo', stdout=io.StringIO())
        self.assertEqual({p.codigo: self.stock(p) or 0 for p in Producto.objects.all()}, stock_inicial, 'Las compras demo reponen lo vendido')
        self.assertGreater(NotaVenta.objects.filter(estado=NotaVenta.Estado.ENTREGADA).count(), 50)
        self.assertTrue(NotaVenta.objects.filter(fecha_venta__lt=timezone.now() - timedelta(days=60)).exists(), 'Hay ventas de meses anteriores')
        self.assertEqual(Pago.objects.filter(estado=Pago.Estado.PENDIENTE).count(), 1, 'Un comprobante queda en revisión')
        self.assertTrue(Preventa.objects.filter(estado=Preventa.Estado.CONFIRMADA).exists())
        with self.assertRaises(CommandError):
            call_command('cargar_ventas_demo', stdout=io.StringIO())  # no se duplica

        resumen = self.ok(self.gql('{ resumenDashboard { cantidadVentas totalVentas } }', token=self.login('admin', 'x')), 'resumenDashboard')
        self.assertGreater(resumen['cantidadVentas'], 0)

        call_command('cargar_ventas_demo', '--borrar', stdout=io.StringIO())
        self.assertFalse(NotaVenta.objects.exists())
        self.assertFalse(Preventa.objects.exists())
        self.assertFalse(Usuario.objects.filter(email__endswith='@emsertec.demo').exists())
        self.assertEqual({p.codigo: self.stock(p) or 0 for p in Producto.objects.all()}, stock_inicial)
        call_command('cargar_demo', '--borrar', stdout=io.StringIO())  # después ya se puede borrar la demo de productos


class CargarRedragonTests(ApiTestCase):
    def test_carga_actualiza_y_borra_el_catalogo(self):
        Usuario.objects.create_superuser('admin', 'admin@p.bo', 'x', nombre_completo='Admin')
        crear_producto('DEMO-SIN-FOTO')
        call_command('cargar_redragon', '--ocultar-demo-sin-foto', stdout=io.StringIO())

        redragon = Producto.objects.filter(codigo__startswith='RD-')
        self.assertGreaterEqual(redragon.count(), 50)
        self.assertFalse(redragon.filter(imagen='').exists(), 'Todos tienen foto principal')
        self.assertTrue(ProductoImagen.objects.filter(producto__in=redragon).exists(), 'Y galería')
        self.assertTrue(redragon.filter(es_preventa=True, fecha_lanzamiento__isnull=False).exists())
        mouse = redragon.get(codigo='RD-M999')
        self.assertEqual(mouse.marca.nombre, 'Redragon')
        self.assertEqual(mouse.categoria.nombre, 'Mouse')
        self.assertGreater(self.stock(mouse), 0)
        self.assertTrue(mouse.especificaciones)
        self.assertEqual(Producto.objects.get(codigo='DEMO-SIN-FOTO').estado, Producto.Estado.INACTIVO)

        Producto.objects.filter(pk=mouse.pk).update(precio_venta=1, nombre='x')
        call_command('cargar_redragon', '--actualizar', stdout=io.StringIO())
        mouse.refresh_from_db()
        self.assertNotEqual(mouse.nombre, 'x')
        self.assertGreater(mouse.precio_venta, 1)
        self.assertEqual(redragon.count(), len(set(redragon.values_list('codigo', flat=True))), 'No duplica')

        rutas = [mouse.imagen.path]
        call_command('cargar_redragon', '--borrar', stdout=io.StringIO())
        self.assertFalse(redragon.exists())
        self.assertFalse(os.path.exists(rutas[0]))


class RespaldarTests(TestCase):
    """python manage.py respaldar: base (pg_dump) + media en una carpeta con fecha, conservando los últimos N."""

    def test_respalda_y_rota(self):
        import tempfile
        import zipfile
        from io import StringIO
        from pathlib import Path
        from unittest import mock

        from django.core.management import call_command

        modulo = 'apps.core.management.commands.respaldar'

        def pg_dump_simulado(comando, **kwargs):
            Path(comando[comando.index('--file') + 1]).write_bytes(b'PGDMP')
            self.assertIn('PGPASSWORD', kwargs['env'])  # la contraseña va por el entorno, no en la línea de comandos
            self.assertFalse(any('password' in parte.lower() for parte in comando))
            return mock.Mock(returncode=0, stderr='')

        with tempfile.TemporaryDirectory() as media, tempfile.TemporaryDirectory() as destino:
            (Path(media) / 'productos').mkdir()
            (Path(media) / 'productos' / 'foto.webp').write_bytes(b'imagen')
            for dia in range(1, 4):
                (Path(destino) / f'respaldo_2020-01-0{dia}_000000').mkdir()
            (Path(destino) / 'otra_carpeta').mkdir()  # lo que no creó el comando no se toca
            salida = StringIO()
            with self.settings(MEDIA_ROOT=media):
                with mock.patch(f'{modulo}.buscar_pg_dump', return_value='pg_dump'):
                    with mock.patch(f'{modulo}.subprocess.run', side_effect=pg_dump_simulado):
                        call_command('respaldar', destino=destino, conservar=2, stdout=salida)

            nombres = sorted(p.name for p in Path(destino).iterdir())
            self.assertEqual(len(nombres), 3)  # el nuevo + el viejo más reciente + otra_carpeta
            self.assertIn('otra_carpeta', nombres)
            self.assertIn('respaldo_2020-01-03_000000', nombres)
            nuevo = max(Path(destino).glob('respaldo_*'))
            self.assertEqual((nuevo / 'base.dump').read_bytes(), b'PGDMP')
            with zipfile.ZipFile(nuevo / 'media.zip') as zip_:
                self.assertEqual(zip_.namelist(), ['productos/foto.webp'])
            self.assertIn('respaldos viejos borrados: 2', salida.getvalue())
