from datetime import datetime, time, timedelta
from decimal import Decimal

from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from apps.catalogo.models import Categoria
from apps.compras import services as compras
from apps.compras.models import Proveedor
from apps.core.choices import MetodoPago
from apps.core.testing import ApiTestCase, crear_producto, tienda
from apps.inventario.models import ControlProducto
from apps.pagos import services as pagos
from apps.pagos.models import Pago
from apps.usuarios.models import Cliente, Usuario
from apps.ventas import services as ventas
from apps.ventas.models import NotaVenta

RESUMEN = ('{ resumenDashboard{ desde hasta totalVentas cantidadVentas ticketPromedio variacionTotal variacionCantidad '
           'pedidosPorPagar pedidosPorPreparar entregasSinRepartidor productosStockBajo } }')


class ReportesTests(ApiTestCase):
    """Datos armados para calcular cada cifra a mano (ver comentarios en setUpTestData)."""

    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.hoy = timezone.localdate()
        admin = Usuario.objects.create_superuser('admin_prueba', 'admin@prueba.bo', 'ClaveSegura#2026', nombre_completo='Admin')
        cliente = Usuario.objects.create_user('ana@c.bo', 'ana@c.bo', 'x', nombre_completo='Ana Rojas')
        Cliente.objects.create(usuario=cliente, nombre='Ana', apellido='Rojas', celular='700')
        almacen = tienda()
        laptop_a = crear_producto('R-A', 'Laptop A', 1000, categoria=Categoria.objects.get(nombre='Laptops'))
        mouse_b = crear_producto('R-B', 'Mouse B', 100, categoria=Categoria.objects.get(nombre='Periféricos'))
        ControlProducto.objects.create(producto=laptop_a, almacen=almacen, stock_actual=100)
        ControlProducto.objects.create(producto=mouse_b, almacen=almacen, stock_actual=100, stock_minimo=200)  # stock bajo

        def pedido(lineas, metodo='EFECTIVO', envio=None, dias_atras=0, pagar=True):
            venta = ventas.crear_pedido(cliente, {
                'lineas': [{'producto_id': p.pk, 'cantidad': n} for p, n in lineas],
                'envio': envio or {'tipo_entrega': 'RETIRO_TIENDA'}, 'metodo_pago': metodo,
            })
            if pagar and metodo == 'EFECTIVO':
                pagos.registrar_pago_efectivo(admin, venta_id=venta.pk)
            elif pagar:
                pago = Pago.objects.create(venta=venta, monto=venta.monto_total, metodo=MetodoPago.QR)
                pagos.verificar_pago(admin, pago.pk)
            fecha = timezone.make_aware(datetime.combine(cls.hoy - timedelta(days=dias_atras), time(10)))
            NotaVenta.objects.filter(pk=venta.pk).update(fecha_venta=fecha)
            return venta

        domicilio = {'tipo_entrega': 'DOMICILIO_CIUDAD', 'latitud': Decimal('-17.7733'), 'longitud': Decimal('-63.1821'), 'direccion': 'Calle 1'}
        pedido([(laptop_a, 2)], dias_atras=0)                                    # 2000
        pedido([(mouse_b, 3)], dias_atras=1)                                     # 300
        pedido([(laptop_a, 1), (mouse_b, 1)], 'QR', domicilio, dias_atras=2)     # 1100 + 10 de envío
        pedido([(laptop_a, 1)], 'QR', pagar=False)                               # sin pagar: no cuenta
        anulada = pedido([(mouse_b, 5)])                                         # anulada: no cuenta
        ventas.anular_venta(admin, anulada.pk, 'Prueba')
        pedido([(laptop_a, 1)], dias_atras=40)                                   # período anterior: 1000

        proveedor = Proveedor.objects.create(empresa='TecnoBol')
        compras.crear_compra(admin, {'proveedor_id': proveedor.pk, 'detalles': [{'producto_id': laptop_a.pk, 'almacen_id': almacen.pk, 'cantidad': 1, 'precio_unitario': '500'}]})
        anulable = compras.crear_compra(admin, {'proveedor_id': proveedor.pk, 'detalles': [{'producto_id': mouse_b.pk, 'almacen_id': almacen.pk, 'cantidad': 1, 'precio_unitario': '50'}]})
        compras.anular_compra(admin, anulable.pk, 'Prueba')

    def setUp(self):
        self.token = self.login('admin_prueba')

    def consultar(self, query, campo, **variables):
        return self.ok(self.gql(query, variables, self.token), campo)

    def test_permiso_y_validacion_de_rango(self):
        _, vendedor = self.crear_personal('vera', 'Vendedor')
        self.assertSinPermiso(self.gql('{ resumenDashboard{ totalVentas } }', token=vendedor))
        r = self.gql('query($d:Date,$h:Date){ resumenDashboard(desde:$d, hasta:$h){ totalVentas } }',
                     {'d': self.hoy, 'h': self.hoy - timedelta(days=1)}, self.token)
        self.assertIn('posterior', self.error(r))
        r = self.gql('query($d:Date){ resumenDashboard(desde:$d){ totalVentas } }', {'d': self.hoy - timedelta(days=400)}, self.token)
        self.assertIn('366', self.error(r))

    def test_resumen(self):
        r = self.consultar(RESUMEN, 'resumenDashboard')
        self.assertEqual((r['desde'], r['hasta']), (str(self.hoy - timedelta(days=29)), str(self.hoy)))
        self.assertEqual((r['totalVentas'], r['cantidadVentas'], r['ticketPromedio']), ('3410.00', 3, '1136.67'))
        self.assertEqual((r['variacionTotal'], r['variacionCantidad']), ('241.0', '200.0'))
        self.assertEqual((r['pedidosPorPagar'], r['pedidosPorPreparar'], r['entregasSinRepartidor'], r['productosStockBajo']), (1, 4, 1, 1))

    def test_series(self):
        diaria = self.consultar('{ ventasPorPeriodo{ periodo total } }', 'ventasPorPeriodo')
        por_dia = {p['periodo']: p['total'] for p in diaria}
        self.assertEqual(len(diaria), 30)
        self.assertEqual(sum(Decimal(p['total']) for p in diaria), Decimal('3410'))

        def dia(n):
            return str(self.hoy - timedelta(days=n))

        self.assertEqual((por_dia[dia(0)], por_dia[dia(1)], por_dia[dia(2)], por_dia[dia(5)]), ('2000.00', '300.00', '1110.00', '0.00'))
        mensual = self.consultar('query($d:Date){ ventasPorPeriodo(desde:$d, agrupacion:MES){ periodo total } }', 'ventasPorPeriodo', d=self.hoy - timedelta(days=60))
        self.assertTrue(all(m['periodo'].endswith('-01') for m in mensual))
        self.assertEqual(sum(Decimal(m['total']) for m in mensual), Decimal('4410'))
        semanal = self.consultar('{ ventasPorPeriodo(agrupacion:SEMANA){ periodo } }', 'ventasPorPeriodo')
        self.assertTrue(all(datetime.fromisoformat(p['periodo']).weekday() == 0 for p in semanal))

    def test_rankings_y_distribuciones(self):
        top = self.consultar('{ productosMasVendidos(limite:5){ producto{ codigo } cantidad total } }', 'productosMasVendidos')
        self.assertEqual([(p['producto']['codigo'], p['cantidad'], p['total']) for p in top], [('R-B', 4, '400.00'), ('R-A', 3, '3000.00')])
        categorias = self.consultar('{ ventasPorCategoria{ nombre total } }', 'ventasPorCategoria')
        self.assertEqual([(c['nombre'], c['total']) for c in categorias], [('Laptops', '3000.00'), ('Periféricos', '400.00')])
        metodos = {m['metodo']: (m['cantidad'], m['total']) for m in self.consultar('{ ingresosPorMetodoPago{ metodo cantidad total } }', 'ingresosPorMetodoPago')}
        self.assertEqual(metodos, {'EFECTIVO': (3, '3300.00'), 'QR': (1, '1110.00')})
        tipos = {t['tipoEntrega']: (t['cantidad'], t['total']) for t in self.consultar('{ ventasPorTipoEntrega{ tipoEntrega cantidad total } }', 'ventasPorTipoEntrega')}
        self.assertEqual(tipos, {'RETIRO_TIENDA': (2, '2300.00'), 'DOMICILIO_CIUDAD': (1, '1110.00')})
        compras_ = self.consultar('{ comprasPorProveedor{ nombre cantidad total } }', 'comprasPorProveedor')
        self.assertEqual(compras_, [{'nombre': 'TecnoBol', 'cantidad': 1, 'total': '500.00'}])

    def test_dashboard_completo_en_pocas_consultas(self):
        with CaptureQueriesContext(connection) as consultas:
            self.gql('{ resumenDashboard{ totalVentas } ventasPorPeriodo{ total } productosMasVendidos{ producto{ nombre categoria{ nombre } } } '
                     'ventasPorCategoria{ total } ingresosPorMetodoPago{ total } }', token=self.token)
        self.assertLessEqual(len(consultas), 20)
