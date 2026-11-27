import threading
from datetime import date, timedelta
from decimal import Decimal

from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from apps.core.errors import ErrorNegocio
from apps.core.testing import TIENDA_LAT, TIENDA_LNG, ApiTestCase, ConcurrenciaTestCase, envio_departamental
from apps.entregas.models import Entrega
from apps.inventario.models import Almacen
from apps.usuarios.models import Cliente, Usuario
from apps.ventas import services
from apps.ventas.models import DetalleVenta, NotaVenta, Preventa

COTIZAR = 'query($e:EnvioInput!){ cotizarEnvio(envio:$e){ tipoEntrega costo distanciaKm diasEstimados } }'
CARRITO = ('query($l:[LineaCarritoInput!]!){ revisarCarrito(lineas:$l){ valido subtotal '
           'items{ productoId cantidad stockDisponible disponible mensaje } } }')
PEDIDO = ('mutation($d:PedidoInput!){ crearPedido(datos:$d){ id codigo estado estadoPago montoTotal costoEnvio fechaLimitePago '
          'detalles{ cantidad precioUnitario producto{ codigo } almacen{ nombre } } '
          'entrega{ tipoEntrega estado direccionEnvio distanciaKm nombreReceptor telefonoReceptor } } }')
PREVENTA = 'mutation($d:PedidoInput!){ crearPreventa(datos:$d){ id codigo estado montoTotal fechaEstimada } }'
ESTADO = 'mutation($id:ID!,$e:EstadoVenta!){ cambiarEstadoVenta(id:$id, estado:$e){ estado entrega{ estado fechaDespacho fechaEntrega } gestionadoPor{ nombreCompleto } } }'

RETIRO = {'tipoEntrega': 'RETIRO_TIENDA'}
CERCA = {'tipoEntrega': 'DOMICILIO_CIUDAD', 'latitud': str(TIENDA_LAT + Decimal('0.01')), 'longitud': str(TIENDA_LNG),
         'direccion': 'Calle Junín 45, frente a la plaza'}


def lineas(*pares):
    return [{'productoId': p.pk, 'cantidad': n} for p, n in pares]


class EnvioYCarritoTests(ApiTestCase):
    def setUp(self):
        self.laptop = self.crear_producto('V-LAP', 'Laptop', 8000)
        self.mouse = self.crear_producto('V-MOU', 'Mouse', '150.50')
        self.preventa = self.crear_producto('V-PRE', 'GPU', 20000, es_preventa=True)
        self.descontinuado = self.crear_producto('V-OFF', 'Viejo', 100, estado='INACTIVO')
        self.norte = Almacen.objects.create(nombre='Almacén Norte', ubicacion='8vo anillo')
        self.dar_stock(self.laptop, 3)
        self.dar_stock(self.laptop, 4, self.norte)
        self.dar_stock(self.mouse, 10)

    def cotizar(self, envio):
        return self.gql(COTIZAR, {'e': envio})

    def test_tienda_principal_publica(self):
        tienda = self.ok(self.gql('{ tiendaPrincipal{ nombre ubicacion latitud longitud } }'), 'tiendaPrincipal')
        self.assertEqual((tienda['nombre'], tienda['latitud']), ('Tienda Central', str(TIENDA_LAT)))

    def test_tarifas_publicas(self):
        r = self.gql('{ tarifasDepartamento{ departamento } tarifasDistancia{ costo } }')
        self.assertEqual((len(self.ok(r, 'tarifasDepartamento')), len(r['data']['tarifasDistancia'])), (9, 4))

    def test_cotizaciones(self):
        self.assertEqual(self.ok(self.cotizar(RETIRO), 'cotizarEnvio')['costo'], '0.00')
        self.assertIn('mapa', self.error(self.cotizar({'tipoEntrega': 'DOMICILIO_CIUDAD'})))
        cerca = self.ok(self.cotizar(CERCA), 'cotizarEnvio')
        self.assertEqual(cerca['costo'], '10.00')
        self.assertLess(Decimal(cerca['distanciaKm']), 3)
        self.assertIn('fuera de la cobertura', self.error(self.cotizar({**CERCA, 'latitud': str(TIENDA_LAT + Decimal('0.2'))})))
        la_paz = self.ok(self.cotizar({'tipoEntrega': 'ENVIO_DEPARTAMENTAL', 'departamento': 'LA_PAZ', 'ciudad': 'El Alto'}), 'cotizarEnvio')
        self.assertEqual((la_paz['costo'], la_paz['diasEstimados']), ('50.00', 3))
        misma = self.cotizar({'tipoEntrega': 'ENVIO_DEPARTAMENTAL', 'departamento': 'SANTA_CRUZ', 'ciudad': 'santa cruz de la SIERRA'})
        self.assertIn('domicilio', self.error(misma))
        montero = self.cotizar({'tipoEntrega': 'ENVIO_DEPARTAMENTAL', 'departamento': 'SANTA_CRUZ', 'ciudad': 'Montero'})
        self.assertEqual(self.ok(montero, 'cotizarEnvio')['costo'], '30.00')

    def test_revisar_carrito(self):
        r = self.ok(self.gql(CARRITO, {'l': lineas((self.laptop, 5), (self.mouse, 20), (self.preventa, 1), (self.descontinuado, 1))}), 'revisarCarrito')
        items = {int(i['productoId']): i for i in r['items']}
        self.assertTrue(items[self.laptop.pk]['disponible'])
        self.assertEqual(items[self.laptop.pk]['stockDisponible'], 7)
        self.assertEqual(items[self.mouse.pk]['mensaje'], 'Solo quedan 10 unidades.')
        self.assertFalse(items[self.preventa.pk]['disponible'] or items[self.descontinuado.pk]['disponible'])
        self.assertEqual((r['valido'], r['subtotal']), (False, '40000.00'))

    def test_tramos_de_distancia_no_se_superponen(self):
        _, admin = self.crear_admin()
        self.assertIn('superpone', self.error(self.gql('mutation{ crearTarifaDistancia(datos:{kmDesde:"2", kmHasta:"5", costo:"12"}){ id } }', token=admin)))
        self.ok(self.gql('mutation{ crearTarifaDistancia(datos:{kmDesde:"15", kmHasta:"20", costo:"40"}){ id } }', token=admin), 'crearTarifaDistancia')
        self.assertIsNotNone(self.gql('mutation{ crearTarifaDepartamento(datos:{departamento:LA_PAZ, costo:"10"}){ id } }', token=admin).get('errors'))
        _, vendedor = self.crear_personal('vera', 'Vendedor')
        self.assertSinPermiso(self.gql('mutation{ crearTarifaDistancia(datos:{kmDesde:"20", kmHasta:"25", costo:"50"}){ id } }', token=vendedor))


class PedidoTests(ApiTestCase):
    def setUp(self):
        self.ana = self.registrar_cliente('ana@c.bo')
        self.beto = self.registrar_cliente('beto@c.bo', nombre='Beto', apellido='Paz', celular='70033344')
        self.laptop = self.crear_producto('V-LAP', 'Laptop', 8000)
        self.mouse = self.crear_producto('V-MOU', 'Mouse', '150.50')
        self.preventa = self.crear_producto('V-PRE', 'GPU', 20000, es_preventa=True)
        self.norte = Almacen.objects.create(nombre='Almacén Norte', ubicacion='8vo anillo')
        self.dar_stock(self.laptop, 3)
        self.dar_stock(self.laptop, 4, self.norte)
        self.dar_stock(self.mouse, 10)

    def pedir(self, token, pares, envio=RETIRO, metodo='QR'):
        return self.gql(PEDIDO, {'d': {'lineas': lineas(*pares), 'envio': envio, 'metodoPago': metodo}}, token)

    def test_pedido_qr_reserva_stock_por_almacen(self):
        pedido = self.ok(self.pedir(self.ana, [(self.laptop, 5), (self.mouse, 2)], CERCA), 'crearPedido')
        self.assertEqual((pedido['montoTotal'], pedido['costoEnvio']), ('40311.00', '10.00'))
        self.assertEqual((pedido['estado'], pedido['estadoPago']), ('PENDIENTE', 'PENDIENTE'))
        self.assertIsNotNone(pedido['fechaLimitePago'])
        laptops = sorted((d['almacen']['nombre'], d['cantidad']) for d in pedido['detalles'] if d['producto']['codigo'] == 'V-LAP')
        self.assertEqual(laptops, [('Almacén Norte', 2), ('Tienda Central', 3)])
        self.assertEqual((self.stock(self.laptop), self.stock(self.laptop, self.norte), self.stock(self.mouse)), (0, 2, 8))
        entrega = pedido['entrega']
        self.assertEqual((entrega['estado'], entrega['nombreReceptor'], entrega['telefonoReceptor']), ('PENDIENTE', 'Ana Rojas', '70011122'))

    def test_sin_stock_no_se_crea_nada(self):
        self.pedir(self.ana, [(self.laptop, 5)])
        self.assertIn('Stock insuficiente', self.error(self.pedir(self.beto, [(self.laptop, 3), (self.mouse, 1)])))
        self.assertEqual((self.stock(self.mouse), NotaVenta.objects.count()), (10, 1))

    def test_reglas_del_checkout(self):
        _, admin = self.crear_admin()
        self.assertIn('cliente', self.error(self.pedir(admin, [(self.mouse, 1)])))
        departamental = envio_departamental('La Paz')
        self.assertIn('QR', self.error(self.pedir(self.beto, [(self.mouse, 1)], departamental, 'EFECTIVO')))
        self.assertIn('dirección', self.error(self.pedir(self.beto, [(self.mouse, 1)], {**CERCA, 'direccion': ''})))
        self.assertIn('preventa', self.error(self.pedir(self.beto, [(self.preventa, 1)])))

    def test_efectivo_retiro_queda_confirmado_y_conserva_precio(self):
        pedido = self.ok(self.pedir(self.beto, [(self.mouse, 3)], metodo='EFECTIVO'), 'crearPedido')
        self.assertEqual(pedido['estado'], 'CONFIRMADA')
        self.assertIsNone(pedido['fechaLimitePago'])
        self.assertTrue(pedido['entrega']['direccionEnvio'].startswith('Retiro en Tienda Central'))
        self.mouse.precio_venta = 999
        self.mouse.save()
        self.assertEqual(DetalleVenta.objects.get(venta_id=pedido['id']).precio_unitario, Decimal('150.50'))

    def test_cliente_solo_ve_sus_pedidos_y_puede_cancelar(self):
        pedido = self.ok(self.pedir(self.beto, [(self.mouse, 3)], metodo='EFECTIVO'), 'crearPedido')
        self.assertEqual(self.ok(self.gql('{ misPedidos{ totalCount } }', token=self.ana), 'misPedidos')['totalCount'], 0)
        self.assertIsNone(self.ok(self.gql('query($id:ID!){ miPedido(id:$id){ id } }', {'id': pedido['id']}, self.ana), 'miPedido'))
        self.assertIsNotNone(self.gql('{ ventas{ totalCount } }', token=self.ana).get('errors'))
        cancelado = self.ok(self.gql('mutation($id:ID!){ cancelarMiPedido(id:$id, motivo:"Me equivoqué"){ estado entrega{ estado } } }', {'id': pedido['id']}, self.beto), 'cancelarMiPedido')
        self.assertEqual((cancelado['estado'], cancelado['entrega']['estado']), ('CANCELADA', 'CANCELADO'))
        self.assertEqual(self.stock(self.mouse), 10)


class EstadosVentaTests(ApiTestCase):
    def setUp(self):
        self.ana = self.registrar_cliente('ana@c.bo')
        _, self.vendedor = self.crear_personal('vera', 'Vendedor', 'Vera Vendedora')
        _, self.admin = self.crear_admin()
        self.mouse = self.crear_producto('V-MOU', 'Mouse', 150)
        self.dar_stock(self.mouse, 10)

    def pedido(self, envio=RETIRO, pagado=True):
        r = self.gql(PEDIDO, {'d': {'lineas': lineas((self.mouse, 2)), 'envio': envio, 'metodoPago': 'QR'}}, self.ana)
        pedido_id = self.ok(r, 'crearPedido')['id']
        if pagado:
            NotaVenta.objects.filter(pk=pedido_id).update(estado_pago='PAGADO')
        return pedido_id

    def estado(self, pedido_id, estado):
        return self.gql(ESTADO, {'id': pedido_id, 'e': estado}, self.vendedor)

    def test_flujo_domicilio(self):
        pedido = self.pedido(CERCA, pagado=False)
        self.assertIn('pago', self.error(self.estado(pedido, 'CONFIRMADA')))
        NotaVenta.objects.filter(pk=pedido).update(estado_pago='PAGADO')
        self.assertIn('No se puede pasar', self.error(self.estado(pedido, 'ENVIADA')))
        self.ok(self.estado(pedido, 'CONFIRMADA'), 'cambiarEstadoVenta')
        self.assertIn('reembolso', self.error(self.gql('mutation($id:ID!){ cancelarMiPedido(id:$id){ estado } }', {'id': pedido}, self.ana)))
        self.assertEqual(self.ok(self.estado(pedido, 'EN_PREPARACION'), 'cambiarEstadoVenta')['entrega']['estado'], 'EN_PREPARACION')
        self.assertIn('enviado', self.error(self.estado(pedido, 'ENTREGADA')))
        enviada = self.ok(self.estado(pedido, 'ENVIADA'), 'cambiarEstadoVenta')
        self.assertEqual(enviada['entrega']['estado'], 'DESPACHADO')
        self.assertIsNotNone(enviada['entrega']['fechaDespacho'])
        entregada = self.ok(self.estado(pedido, 'ENTREGADA'), 'cambiarEstadoVenta')
        self.assertEqual((entregada['entrega']['estado'], entregada['gestionadoPor']['nombreCompleto']), ('ENTREGADO', 'Vera Vendedora'))
        self.assertIn('entregada', self.error(self.gql('mutation($id:ID!){ anularVenta(id:$id, motivo:"x"){ estado } }', {'id': pedido}, self.admin)))

    def test_flujo_retiro(self):
        pedido = self.pedido()
        self.estado(pedido, 'CONFIRMADA')
        self.assertEqual(self.ok(self.estado(pedido, 'EN_PREPARACION'), 'cambiarEstadoVenta')['entrega']['estado'], 'LISTO_PARA_RETIRO')
        self.assertIn('retiro', self.error(self.estado(pedido, 'ENVIADA')))
        self.assertEqual(self.ok(self.estado(pedido, 'ENTREGADA'), 'cambiarEstadoVenta')['estado'], 'ENTREGADA')

    def test_anular_venta_pagada(self):
        pedido = self.pedido()
        self.assertSinPermiso(self.gql('mutation($id:ID!){ anularVenta(id:$id, motivo:"x"){ estado } }', {'id': pedido}, self.vendedor))
        r = self.gql('mutation($id:ID!){ anularVenta(id:$id, motivo:"Cliente desistió"){ estadoPago anuladoPor{ nombreCompleto } } }', {'id': pedido}, self.admin)
        self.assertEqual(self.ok(r, 'anularVenta')['estadoPago'], 'REEMBOLSADO')
        self.assertEqual(self.stock(self.mouse), 10)

    def test_panel_busca_ventas_sin_n_mas_1(self):
        for _ in range(3):
            self.pedido()
        self.assertEqual(self.ok(self.gql('{ ventas(filtro:{busqueda:"rojas"}){ totalCount } }', token=self.vendedor), 'ventas')['totalCount'], 3)
        with CaptureQueriesContext(connection) as consultas:
            self.gql('{ ventas{ results{ codigo cliente{ nombre correo } detalles{ producto{ nombre } almacen{ nombre } } entrega{ estado } pagos{ estado } gestionadoPor{ nombreCompleto } } } }', token=self.vendedor)
        self.assertLessEqual(len(consultas), 15)


class PreventaTests(ApiTestCase):
    def setUp(self):
        self.ana = self.registrar_cliente('ana@c.bo')
        _, self.vendedor = self.crear_personal('vera', 'Vendedor')
        self.gpu = self.crear_producto('V-PRE', 'GPU Next Gen', 20000, es_preventa=True, fecha_lanzamiento=date(2027, 1, 15))
        self.mouse = self.crear_producto('V-MOU', 'Mouse', 150)

    def reservar(self, pares, envio=None, metodo='QR'):
        envio = envio or envio_departamental('Cochabamba')
        return self.gql(PREVENTA, {'d': {'lineas': lineas(*pares), 'envio': envio, 'metodoPago': metodo}}, self.ana)

    def test_solo_productos_en_preventa(self):
        self.assertIn('preventa', self.error(self.reservar([(self.mouse, 1)])))

    def test_flujo_completo_de_preventa(self):
        preventa = self.ok(self.reservar([(self.gpu, 2)]), 'crearPreventa')
        self.assertEqual((preventa['estado'], preventa['montoTotal'], preventa['fechaEstimada']), ('PENDIENTE_PAGO', '40040.00', '2027-01-15'))
        convertir = 'mutation($id:ID!){ convertirPreventa(id:$id){ estado estadoPago codigoPreventa montoTotal detalles{ precioUnitario } entrega{ ciudadEnvio } } }'
        self.assertIn('pagadas', self.error(self.gql(convertir, {'id': preventa['id']}, self.vendedor)))
        Preventa.objects.filter(pk=preventa['id']).update(estado='CONFIRMADA')
        self.assertIn('reembolso', self.error(self.gql('mutation($id:ID!){ cancelarMiPreventa(id:$id){ estado } }', {'id': preventa['id']}, self.ana)))
        self.assertIn('Stock insuficiente', self.error(self.gql(convertir, {'id': preventa['id']}, self.vendedor)))
        self.dar_stock(self.gpu, 5)
        self.gpu.precio_venta = 25000
        self.gpu.save()
        venta = self.ok(self.gql(convertir, {'id': preventa['id']}, self.vendedor), 'convertirPreventa')
        self.assertEqual((venta['estado'], venta['estadoPago'], venta['codigoPreventa']), ('CONFIRMADA', 'PAGADO', preventa['codigo']))
        self.assertEqual((venta['detalles'][0]['precioUnitario'], venta['montoTotal']), ('20000.00', '40040.00'))
        self.assertEqual((venta['entrega']['ciudadEnvio'], self.stock(self.gpu)), ('Cochabamba', 3))
        mia = self.ok(self.gql('query($id:ID!){ miPreventa(id:$id){ estado venta{ codigo } } }', {'id': preventa['id']}, self.ana), 'miPreventa')
        self.assertEqual(mia['estado'], 'CONVERTIDA')
        self.assertIsNotNone(mia['venta'])


class EnvioDepartamentalTests(ApiTestCase):
    def setUp(self):
        self.beto = self.registrar_cliente('beto@c.bo')
        self.mouse = self.crear_producto('V-MOU', 'Mouse', 150)
        self.dar_stock(self.mouse, 5)

    def pedir(self, envio):
        return self.gql(PEDIDO, {'d': {'lineas': lineas((self.mouse, 1)), 'envio': envio, 'metodoPago': 'QR'}}, self.beto)

    def cotizar(self, envio):
        return self.gql(COTIZAR, {'e': envio})

    def test_terminales_publicas_con_sus_flotas(self):
        terminales = self.ok(self.gql('{ terminales(departamento: POTOSI){ ciudad nombre flotas{ nombre } } }'), 'terminales')
        self.assertEqual([t['ciudad'] for t in terminales], ['Potosí'])
        self.assertIn('Flota Bolívar', [f['nombre'] for f in terminales[0]['flotas']])
        cotizacion = self.ok(self.cotizar({'tipoEntrega': 'ENVIO_DEPARTAMENTAL', 'terminalId': envio_departamental('Potosí')['terminalId']}), 'cotizarEnvio')
        self.assertEqual(cotizacion['costo'], '55.00')

    def test_pedido_a_terminal_guarda_flota_y_carnet(self):
        r = self.ok(self.pedir(envio_departamental('Sucre', 'El Dorado', ci='1234567 CH')), 'crearPedido')
        entrega = Entrega.objects.get(venta_id=r['id'])
        self.assertEqual((entrega.ciudad_envio, entrega.departamento_envio), ('Sucre', 'CHUQUISACA'))
        self.assertEqual((entrega.flota.nombre, entrega.empresa_transportadora, entrega.ci_receptor), ('El Dorado', 'El Dorado', '1234567 CH'))
        self.assertTrue(entrega.direccion_envio.startswith('Terminal de Buses de Sucre'))

    def test_reglas(self):
        self.assertIn('terminal', self.error(self.pedir({'tipoEntrega': 'ENVIO_DEPARTAMENTAL', 'departamento': 'LA_PAZ'})))
        self.assertIn('no llega', self.error(self.pedir(envio_departamental('Tarija', 'El Dorado'))))
        self.assertIn('carnet', self.error(self.pedir(envio_departamental('La Paz', ci=''))))
        sin_flota = {**envio_departamental('La Paz'), 'flotaId': None}
        self.assertIn('flota', self.error(self.pedir(sin_flota)))

    def test_delivery_guarda_referencia_y_horario(self):
        envio = {**CERCA, 'referencia': 'Portón negro, 2do piso', 'horarioPreferido': 'TARDE'}
        r = self.ok(self.pedir(envio), 'crearPedido')
        entrega = Entrega.objects.get(venta_id=r['id'])
        self.assertEqual((entrega.referencia, entrega.horario_preferido), ('Portón negro, 2do piso', 'TARDE'))


class VencimientoTests(ApiTestCase):
    def setUp(self):
        self.beto = self.registrar_cliente('beto@c.bo')
        self.mouse = self.crear_producto('V-MOU', 'Mouse', 150)
        self.gpu = self.crear_producto('V-PRE', 'GPU', 20000, es_preventa=True)
        self.dar_stock(self.mouse, 10)

    def test_pedidos_y_preventas_qr_impagos_vencen(self):
        def d(pares):
            return {'d': {'lineas': lineas(*pares), 'envio': RETIRO, 'metodoPago': 'QR'}}

        vieja = self.ok(self.gql(PEDIDO, d([(self.mouse, 4)]), self.beto), 'crearPedido')['id']
        nueva = self.ok(self.gql(PEDIDO, d([(self.mouse, 1)]), self.beto), 'crearPedido')['id']
        preventa = self.ok(self.gql(PREVENTA, d([(self.gpu, 1)]), self.beto), 'crearPreventa')['id']
        hace_25h = timezone.now() - timedelta(hours=25)
        NotaVenta.objects.filter(pk=vieja).update(creado_en=hace_25h)
        Preventa.objects.filter(pk=preventa).update(creado_en=hace_25h)
        self.assertEqual(services.expirar_pendientes(), (1, 1))
        vencida = NotaVenta.objects.get(pk=vieja)
        self.assertEqual((vencida.estado, vencida.motivo_anulacion), ('CANCELADA', services.MOTIVO_EXPIRACION))
        self.assertEqual(self.stock(self.mouse), 9)
        self.assertEqual(NotaVenta.objects.get(pk=nueva).estado, 'PENDIENTE')
        self.assertEqual(Preventa.objects.get(pk=preventa).estado, 'CANCELADA')


class ConcurrenciaVentasTests(ConcurrenciaTestCase):
    def test_dos_clientes_y_una_sola_unidad(self):
        clientes = []
        for i in range(2):
            usuario = Usuario.objects.create_user(f'conc{i}', f'conc{i}@p.bo', 'x', nombre_completo=f'Conc {i}')
            Cliente.objects.create(usuario=usuario, nombre='Conc', apellido=str(i), celular='700')
            clientes.append(usuario)
        producto = self.crear_producto('CONC-V', 'Última unidad', 100)
        self.dar_stock(producto, 1)
        barrera, resultados = threading.Barrier(2), []

        def comprar(usuario):
            from django.db import connection as conexion
            try:
                barrera.wait()
                services.crear_pedido(usuario, {'lineas': [{'producto_id': producto.pk, 'cantidad': 1}],
                                                'envio': {'tipo_entrega': 'RETIRO_TIENDA'}, 'metodo_pago': 'EFECTIVO'})
                resultados.append('ok')
            except ErrorNegocio:
                resultados.append('rechazado')
            finally:
                conexion.close()

        hilos = [threading.Thread(target=comprar, args=(u,)) for u in clientes]
        for hilo in hilos:
            hilo.start()
        for hilo in hilos:
            hilo.join()
        self.assertEqual(sorted(resultados), ['ok', 'rechazado'])
        self.assertEqual(self.stock(producto), 0)
