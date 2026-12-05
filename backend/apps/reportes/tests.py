from datetime import datetime, time, timedelta
from decimal import Decimal

from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from apps.catalogo.models import Categoria
from apps.compras import services as compras
from apps.compras.models import Proveedor
from apps.core.choices import MetodoPago
from apps.core.testing import ApiTestCase, crear_producto, png, tienda
from apps.entregas.models import Entrega
from apps.inventario.models import ControlProducto
from apps.pagos import services as pagos
from apps.pagos.models import Pago
from apps.usuarios.models import Cliente, Usuario
from apps.ventas import services as ventas
from apps.ventas.models import DetalleVenta, Devolucion, NotaVenta

RESUMEN = ('{ resumenDashboard{ desde hasta totalVentas cantidadVentas ticketPromedio variacionTotal variacionCantidad '
           'pedidosPorPagar pedidosPorPreparar entregasSinRepartidor productosStockBajo } }')


class DatosReportes(ApiTestCase):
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
        cls.venta_hoy = pedido([(laptop_a, 2)], dias_atras=0)                    # 2000
        pedido([(mouse_b, 3)], dias_atras=1)                                     # 300
        cls.venta_domicilio = pedido([(laptop_a, 1), (mouse_b, 1)], 'QR', domicilio, dias_atras=2)  # 1100 + 10 de envío
        pedido([(laptop_a, 1)], 'QR', pagar=False)                               # sin pagar: no cuenta
        anulada = pedido([(mouse_b, 5)])                                         # anulada: no cuenta
        ventas.anular_venta(admin, anulada.pk, 'Prueba')
        cls.venta_anterior = pedido([(laptop_a, 1)], dias_atras=40)              # período anterior: 1000

        proveedor = Proveedor.objects.create(empresa='TecnoBol')
        compras.crear_compra(admin, {'proveedor_id': proveedor.pk, 'detalles': [{'producto_id': laptop_a.pk, 'almacen_id': almacen.pk, 'cantidad': 1, 'precio_unitario': '500'}]})
        anulable = compras.crear_compra(admin, {'proveedor_id': proveedor.pk, 'detalles': [{'producto_id': mouse_b.pk, 'almacen_id': almacen.pk, 'cantidad': 1, 'precio_unitario': '50'}]})
        compras.anular_compra(admin, anulable.pk, 'Prueba')

    def setUp(self):
        self.token = self.login('admin_prueba')

    def consultar(self, query, campo, **variables):
        return self.ok(self.gql(query, variables, self.token), campo)


class ReportesTests(DatosReportes):

    def test_permiso_y_validacion_de_rango(self):
        _, almacenero = self.crear_personal('alma', 'Almacenero')
        self.assertSinPermiso(self.gql('{ resumenDashboard{ totalVentas } }', token=almacenero))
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

    def test_ventas_netas_descuentan_reembolsos_por_danio(self):
        plazo = timezone.now() + timedelta(days=7)
        # Hoy se devuelven en efectivo 600 de la venta de hace 40 días: se descuentan del período actual
        Devolucion.objects.create(
            venta=self.venta_anterior, motivo='Llegó con la pantalla rota', foto_danio=png(), porcentaje_reembolso=60,
            monto_reembolso=600, estado=Devolucion.Estado.REEMBOLSADA, fecha_resolucion=timezone.now(), fecha_limite=plazo,
        )
        # Una devolución todavía en revisión no descuenta nada
        Devolucion.objects.create(
            venta=self.venta_hoy, motivo='Raspón en la tapa', foto_danio=png(), porcentaje_reembolso=60,
            monto_reembolso=1200, fecha_limite=plazo,
        )
        # Otra en revisión pero con el plazo para traer el producto vencido: vence sola y no se cuenta como por revisar
        vencida = Devolucion.objects.create(
            venta=self.venta_domicilio, motivo='Teclado con teclas sueltas', foto_danio=png(), porcentaje_reembolso=60,
            monto_reembolso=90, fecha_limite=timezone.now() - timedelta(hours=1),
        )
        r = self.consultar('{ resumenDashboard{ totalVentas ventasBrutas reembolsado cantidadReembolsos ticketPromedio '
                           'variacionTotal devolucionesPorRevisar } }', 'resumenDashboard')
        self.assertEqual(
            (r['totalVentas'], r['ventasBrutas'], r['reembolsado'], r['cantidadReembolsos'], r['devolucionesPorRevisar']),
            ('2810.00', '3410.00', '600.00', 1, 1),
        )
        # El ticket promedio sigue sobre la venta completa; la variación compara netos (2810 vs. 1000)
        self.assertEqual((r['ticketPromedio'], r['variacionTotal']), ('1136.67', '181.0'))
        diaria = self.consultar('{ ventasPorPeriodo{ periodo total } }', 'ventasPorPeriodo')
        self.assertEqual(sum(Decimal(p['total']) for p in diaria), Decimal('2810'))
        self.assertEqual({p['periodo']: p['total'] for p in diaria}[str(self.hoy)], '1400.00')
        vencida.refresh_from_db()
        self.assertEqual(vencida.estado, Devolucion.Estado.VENCIDA)
        compras_ = self.consultar('{ dashboardCompras{ totalVentas serie{ ventas } } }', 'dashboardCompras')
        self.assertEqual((compras_['totalVentas'], sum(Decimal(p['ventas']) for p in compras_['serie'])), ('2810.00', Decimal('2810')))
        # Los rankings siguen contando lo vendido
        self.assertEqual(sum(Decimal(c['total']) for c in self.consultar('{ ventasPorCategoria{ total } }', 'ventasPorCategoria')), Decimal('3400'))

    def test_utilidad_con_el_costo_guardado_al_vender(self):
        # Laptop costó 700 al venderla; el mouse no tiene costo cargado (no entra en la utilidad)
        DetalleVenta.objects.filter(control__producto__codigo='R-A').update(costo_unitario=700)
        DetalleVenta.objects.filter(control__producto__codigo='R-B').update(costo_unitario=None)
        r = self.consultar('{ resumenDashboard{ utilidadBruta margenBruto lineasSinCosto } }', 'resumenDashboard')
        # Últimos 30 días: 3 laptops vendidas (2000 + 1000) con 300 de ganancia cada una = 900 (30 %)
        self.assertEqual((r['utilidadBruta'], r['margenBruto'], r['lineasSinCosto']), ('900.00', '30.0', 2))
        ranking = self.consultar('{ productosMasVendidos{ producto{ codigo } cantidad utilidad } }', 'productosMasVendidos')
        por_codigo = {f['producto']['codigo']: f for f in ranking}
        self.assertEqual((por_codigo['R-A']['utilidad'], por_codigo['R-B']['utilidad']), ('900.00', None))

    def test_caja_diaria(self):
        # Hoy se verificaron todos los pagos (efectivo: 2000 + 300 + 500 + 1000; QR: 1110) y se anuló un pedido
        # de 500 pagado en efectivo: ese dinero salió hoy
        caja = self.consultar(
            '{ cajaDiaria{ fecha entradas salidas neto efectivoEsperado porMetodo{ metodo entradas salidas neto cantidad } '
            'porUsuario{ nombre efectivo movimientos } movimientos{ tipo metodo monto documento usuario } } }', 'cajaDiaria',
        )
        self.assertEqual(caja['fecha'], self.hoy.isoformat())
        self.assertEqual(
            (caja['entradas'], caja['salidas'], caja['neto'], caja['efectivoEsperado']), ('4910.00', '500.00', '4410.00', '3300.00')
        )
        metodos = {m['metodo']: m for m in caja['porMetodo']}
        self.assertEqual((metodos['EFECTIVO']['neto'], metodos['QR']['entradas'], metodos['QR']['salidas']), ('3300.00', '1110.00', '0.00'))
        tipos = [m['tipo'] for m in caja['movimientos']]
        self.assertEqual((tipos.count('COBRO'), tipos.count('DEVOLUCION_ANULACION')), (5, 1))
        self.assertEqual(caja['porUsuario'], [{'nombre': 'Admin', 'efectivo': '3300.00', 'movimientos': 5}])
        # Otro día sin movimientos: todo en cero
        vacia = self.consultar(f'{{ cajaDiaria(fecha:"{self.hoy - timedelta(days=5)}"){{ entradas neto movimientos{{ tipo }} }} }}', 'cajaDiaria')
        self.assertEqual((vacia['entradas'], vacia['neto'], vacia['movimientos']), ('0', '0', []))

    def test_dashboard_completo_en_pocas_consultas(self):
        with CaptureQueriesContext(connection) as consultas:
            self.gql('{ resumenDashboard{ totalVentas } ventasPorPeriodo{ total } productosMasVendidos{ producto{ nombre categoria{ nombre } } } '
                     'ventasPorCategoria{ total } ingresosPorMetodoPago{ total } }', token=self.token)
        # 22: incluye el UPDATE que vence las devoluciones fuera de plazo y el cálculo de la utilidad
        self.assertLessEqual(len(consultas), 22)


class DashboardsPorAreaTests(DatosReportes):
    """Los cuatro dashboards por área, sobre los mismos datos que los reportes."""

    def test_cada_rol_ve_solo_sus_dashboards(self):
        consultas = {
            'ventas': '{ resumenDashboard{ totalVentas } }',
            'inventario': '{ dashboardInventario{ unidadesEnStock } }',
            'entregas': '{ dashboardEntregas{ pendientes } }',
            'compras': '{ dashboardCompras{ totalCompras } }',
            'clientes': '{ dashboardClientes{ clientesTotal } }',
        }
        esperado = {
            'Vendedor': {'ventas', 'clientes'},
            'Almacenero': {'inventario'},
            'Repartidor': {'entregas'},
        }
        for rol, permitidos in esperado.items():
            _, token = self.crear_personal(f'u_{rol.lower()}', rol)
            for nombre, query in consultas.items():
                with self.subTest(rol=rol, dashboard=nombre):
                    respuesta = self.gql(query, token=token)
                    if nombre in permitidos:
                        self.assertIsNone(respuesta.get('errors'), respuesta.get('errors'))
                    else:
                        self.assertSinPermiso(respuesta)
        # El dashboard de ventas no abre la página de reportes (compras por proveedor)
        _, vendedor = self.crear_personal('vera', 'Vendedor')
        self.assertSinPermiso(self.gql('{ comprasPorProveedor{ total } }', token=vendedor))
        for nombre, query in consultas.items():
            with self.subTest(rol='Administrador', dashboard=nombre):
                self.assertIsNone(self.gql(query, token=self.token).get('errors'))

    def test_inventario(self):
        r = self.consultar(
            '{ dashboardInventario{ unidadesEnStock valorVenta valorCosto productosAgotados productosStockBajo '
            'productosInmoviles unidadesCompradas unidadesIngresadas unidadesVendidas unidadesEgresadas '
            'stockPorCategoria{ nombre cantidad total } alertas{ producto{ codigo } stockActual stockMinimo } } }',
            'dashboardInventario',
        )
        controles = {c.producto.codigo: c for c in ControlProducto.objects.select_related('producto')}
        laptops, mouses = controles['R-A'], controles['R-B']
        self.assertEqual(r['unidadesEnStock'], laptops.stock_actual + mouses.stock_actual)
        self.assertEqual(Decimal(r['valorVenta']), laptops.stock_actual * 1000 + mouses.stock_actual * 100)
        costo = sum(c.stock_actual * c.producto.precio_compra for c in (laptops, mouses) if c.producto.precio_compra is not None)
        self.assertEqual(Decimal(r['valorCosto']), costo)
        # Vendidas en los últimos 30 días: 3 laptops + 4 mouse (la anulada y la de hace 40 días no cuentan)
        self.assertEqual((r['unidadesVendidas'], r['unidadesCompradas'], r['unidadesIngresadas'], r['unidadesEgresadas']), (7, 1, 0, 0))
        self.assertEqual((r['productosAgotados'], r['productosStockBajo'], r['productosInmoviles']), (0, 1, 0))
        self.assertEqual(r['alertas'], [{'producto': {'codigo': 'R-B'}, 'stockActual': mouses.stock_actual, 'stockMinimo': 200}])
        self.assertEqual({c['nombre'] for c in r['stockPorCategoria']}, {'Laptops', 'Periféricos'})

    def test_inventario_stock_inmovil_y_agotado(self):
        sin_ventas = crear_producto('R-C', 'Monitor C', 800)
        ControlProducto.objects.create(producto=sin_ventas, almacen=tienda(), stock_actual=2)
        crear_producto('R-D', 'Teclado D', 50)  # activo y sin stock
        r = self.consultar('{ dashboardInventario{ productosAgotados productosInmoviles valorInmovil } }', 'dashboardInventario')
        self.assertEqual((r['productosAgotados'], r['productosInmoviles'], r['valorInmovil']), (1, 1, '1600.00'))

    def test_entregas(self):
        ahora = timezone.now()
        # El pedido de hoy se entregó 5 horas después de hacerlo, antes de su fecha estimada
        NotaVenta.objects.filter(pk=self.venta_hoy.pk).update(fecha_venta=ahora - timedelta(hours=5))
        Entrega.objects.filter(venta=self.venta_hoy).update(
            estado=Entrega.Estado.ENTREGADO, fecha_entrega=ahora, fecha_estimada=self.hoy + timedelta(days=1),
        )
        # El delivery está atrasado: su fecha estimada ya pasó
        Entrega.objects.filter(venta=self.venta_domicilio).update(fecha_estimada=self.hoy - timedelta(days=1))
        query = ('{ dashboardEntregas{ pendientes sinRepartidor atrasadas entregadas porcentajeATiempo horasPromedio '
                 'porTipo{ tipoEntrega cantidad horasPromedio } serie{ cantidad } } }')
        r = self.consultar(query, 'dashboardEntregas')
        self.assertEqual((r['entregadas'], r['porcentajeATiempo'], r['horasPromedio']), (1, '100.0', '5.0'))
        self.assertEqual(r['porTipo'], [{'tipoEntrega': 'RETIRO_TIENDA', 'cantidad': 1, 'horasPromedio': '5.0'}])
        self.assertEqual((r['sinRepartidor'], r['atrasadas']), (1, 1))
        self.assertEqual(sum(p['cantidad'] for p in r['serie']), 1)
        abiertas = Entrega.objects.exclude(estado__in=[Entrega.Estado.ENTREGADO, Entrega.Estado.CANCELADO])
        self.assertEqual(r['pendientes'], abiertas.filter(estado=Entrega.Estado.PENDIENTE).count())

        # Un repartidor solo cuenta las entregas que tiene asignadas
        repartidor, token = self.crear_personal('rafa', 'Repartidor')
        Entrega.objects.filter(venta=self.venta_domicilio).update(repartidor=repartidor)
        propio = self.ok(self.gql(query, token=token), 'dashboardEntregas')
        self.assertEqual((propio['entregadas'], propio['atrasadas'], propio['sinRepartidor']), (0, 1, 0))

    def test_compras(self):
        r = self.consultar(
            '{ dashboardCompras{ totalCompras cantidadCompras compraPromedio variacionTotal unidadesCompradas proveedores '
            'anuladas totalVentas serie{ compras ventas } porProveedor{ nombre total } masComprados{ nombre cantidad total } } }',
            'dashboardCompras',
        )
        self.assertEqual((r['totalCompras'], r['cantidadCompras'], r['compraPromedio'], r['variacionTotal']), ('500.00', 1, '500.00', None))
        self.assertEqual((r['unidadesCompradas'], r['proveedores'], r['anuladas'], r['totalVentas']), (1, 1, 1, '3410.00'))
        self.assertEqual(len(r['serie']), 30)
        self.assertEqual(sum(Decimal(p['compras']) for p in r['serie']), Decimal('500'))
        self.assertEqual(sum(Decimal(p['ventas']) for p in r['serie']), Decimal('3410'))
        self.assertEqual(r['porProveedor'], [{'nombre': 'TecnoBol', 'total': '500.00'}])
        self.assertEqual(r['masComprados'], [{'nombre': 'Laptop A', 'cantidad': 1, 'total': '500.00'}])

    def test_clientes_y_pagos(self):
        r = self.consultar(
            '{ dashboardClientes{ clientesTotal clientesNuevos compradores recurrentes totalCobrado pedidosCancelados '
            'montoCancelado mejoresClientes{ nombre cantidad total } porDepartamento{ total } '
            'pagosPorEstado{ estado cantidad total } porMetodo{ metodo total } } }',
            'dashboardClientes',
        )
        self.assertEqual((r['clientesTotal'], r['clientesNuevos'], r['compradores'], r['recurrentes']), (1, 1, 1, 1))
        self.assertEqual(r['mejoresClientes'], [{'nombre': 'Ana Rojas', 'cantidad': 3, 'total': '3410.00'}])
        self.assertEqual(sum(Decimal(d['total']) for d in r['porDepartamento']), Decimal('3410'))
        # Cobrado: 3 en efectivo (2000 + 300 + 1000, el de hace 40 días se cobró hoy) + 1 QR (1110)
        self.assertEqual(r['totalCobrado'], '4410.00')
        self.assertEqual({m['metodo']: m['total'] for m in r['porMetodo']}, {'EFECTIVO': '3300.00', 'QR': '1110.00'})
        verificados = next(p for p in r['pagosPorEstado'] if p['estado'] == 'VERIFICADO')
        self.assertEqual((verificados['cantidad'], verificados['total']), (4, '4410.00'))
        self.assertEqual((r['pedidosCancelados'], r['montoCancelado']), (1, '500.00'))

    def test_dashboards_en_pocas_consultas(self):
        for query in (
            '{ dashboardInventario{ unidadesEnStock stockPorCategoria{ nombre } alertas{ producto{ nombre } almacen } } }',
            '{ dashboardEntregas{ pendientes porTipo{ cantidad } porRepartidor{ nombre } serie{ total } } }',
            '{ dashboardCompras{ totalCompras serie{ compras } porProveedor{ nombre } masComprados{ nombre } } }',
            '{ dashboardClientes{ clientesTotal mejoresClientes{ nombre } porDepartamento{ nombre } pagosPorEstado{ estado } } }',
        ):
            with self.subTest(query=query[:22]), CaptureQueriesContext(connection) as consultas:
                self.assertIsNone(self.gql(query, token=self.token).get('errors'))
            self.assertLessEqual(len(consultas), 25)
