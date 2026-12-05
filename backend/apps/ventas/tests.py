import threading
from datetime import date, datetime, timedelta
from decimal import Decimal

from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from apps.core.errors import ErrorNegocio
from apps.core.testing import TIENDA_LAT, TIENDA_LNG, ApiTestCase, ConcurrenciaTestCase, envio_departamental, pdf, png
from apps.entregas.models import Entrega
from apps.inventario.models import Almacen
from apps.usuarios.models import Cliente, Usuario
from apps.ventas import devoluciones, services
from apps.ventas.models import DetalleVenta, Devolucion, NotaVenta, Preventa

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


SOLICITAR = ('mutation($v:ID!,$m:String!,$foto:Upload!,$l:[LineaDevolucionInput!]!,$qr:Upload){ '
             'solicitarDevolucion(ventaId:$v, motivo:$m, foto:$foto, lineas:$l, qrCobro:$qr){ '
             'id estado porcentajeReembolso montoReembolso montoPagado codigoVenta fotoUrl qrCobroUrl metodoReembolso fechaLimite '
             'detalles{ cantidad precioUnitario subtotal producto{ nombre } } } }')
MI_DEVOLUCION = ('query($id:ID!){ miPedido(id:$id){ puedeReportarDanio plazoReporteDanio '
                 'devolucion{ estado respuesta fechaResolucion guiaEnvio fechaEnvioCliente } } }')
INFORMAR_ENVIO = 'mutation($id:ID!,$g:String!){ informarEnvioDevolucion(id:$id, guia:$g){ estado guiaEnvio fechaEnvioCliente } }'
REEMBOLSAR_QR = ('mutation($id:ID!,$o:String!,$c:Upload,$f:Decimal){ reembolsarDevolucion(id:$id, observacion:$o, '
                 'comprobante:$c, costoFlete:$f){ estado costoFlete comprobanteUrl } }')
MOTIVO = 'La pantalla llegó rajada en la esquina'


class DevolucionBase(ApiTestCase):
    """Datos y atajos para las pruebas de devoluciones y productos dañados."""

    def setUp(self):
        self.ana = self.registrar_cliente('ana@c.bo')
        _, self.vendedor = self.crear_personal('vera', 'Vendedor', 'Vera Vendedora')
        self.mouse = self.crear_producto('V-MOU', 'Mouse', 150)
        self.teclado = self.crear_producto('V-TEC', 'Teclado', 200)
        self.dar_stock(self.mouse, 10)
        self.dar_stock(self.teclado, 10)

    def pedido_entregado(self, horas_atras=1, envio=CERCA):
        """2 mouse (300) + 1 teclado (200) + envío, pagado y entregado hace `horas_atras` horas."""
        r = self.gql(PEDIDO, {'d': {'lineas': lineas((self.mouse, 2), (self.teclado, 1)), 'envio': envio, 'metodoPago': 'QR'}}, self.ana)
        pedido_id = self.ok(r, 'crearPedido')['id']
        NotaVenta.objects.filter(pk=pedido_id).update(estado='ENTREGADA', estado_pago='PAGADO')
        Entrega.objects.filter(venta_id=pedido_id).update(
            estado=Entrega.Estado.ENTREGADO, fecha_entrega=timezone.now() - timedelta(hours=horas_atras)
        )
        return pedido_id

    def detalle(self, pedido_id, producto):
        return str(DetalleVenta.objects.get(venta_id=pedido_id, control__producto=producto).pk)

    def solicitar(self, pedido_id, motivo=MOTIVO, token=None, lineas_=None, qr=False):
        if lineas_ is None:
            lineas_ = [{'detalleId': self.detalle(pedido_id, self.mouse), 'cantidad': 1}]
        archivos = {'foto': png()}
        if qr:
            archivos['qr'] = png('qr.png')
        return self.gql(SOLICITAR, {'v': pedido_id, 'm': motivo, 'l': lineas_}, token or self.ana, archivos=archivos)

    def resumen(self):
        r = self.gql('{ resumenDashboard{ devolucionesPorRevisar ventasBrutas reembolsado totalVentas } }', token=self.vendedor)
        return tuple(self.ok(r, 'resumenDashboard').values())

    def resolver(self, mutacion, devolucion_id, token=None, **extra):
        argumentos = ''.join(f', {k}:"{v}"' for k, v in extra.items())
        return self.gql(f'mutation($id:ID!){{ {mutacion}(id:$id{argumentos}){{ estado respuesta fechaResolucion }} }}',
                        {'id': devolucion_id}, token or self.vendedor)


class DevolucionTests(DevolucionBase):
    """Productos que llegan dañados: el cliente devuelve solo esos y recibe el 60 % de su precio (sin el envío)."""

    def test_flujo_completo_en_la_ciudad(self):
        pedido = self.pedido_entregado()
        antes = self.ok(self.gql(MI_DEVOLUCION, {'id': pedido}, self.ana), 'miPedido')
        self.assertTrue(antes['puedeReportarDanio'])
        self.assertIsNotNone(antes['plazoReporteDanio'])

        # Solo 1 de los 2 mouse llegó dañado: se reembolsa el 60 % de 150 (el teclado y el envío no entran)
        devolucion = self.ok(self.solicitar(pedido), 'solicitarDevolucion')
        self.assertEqual(
            (devolucion['estado'], devolucion['metodoReembolso'], devolucion['porcentajeReembolso'],
             devolucion['montoPagado'], devolucion['montoReembolso']),
            ('SOLICITADA', 'EFECTIVO', '60.00', '510.00', '90.00'),
        )
        self.assertEqual(
            devolucion['detalles'],
            [{'cantidad': 1, 'precioUnitario': '150.00', 'subtotal': '150.00', 'producto': {'nombre': 'Mouse'}}],
        )
        self.assertTrue(devolucion['fotoUrl'].startswith('http'))
        self.assertIsNone(devolucion['qrCobroUrl'])
        self.assertIn('Ya reportaste', self.error(self.solicitar(pedido)))
        self.assertFalse(self.ok(self.gql(MI_DEVOLUCION, {'id': pedido}, self.ana), 'miPedido')['puedeReportarDanio'])
        # En la ciudad no se informa un envío: el cliente trae el producto
        self.assertIn('Trae los productos', self.error(self.gql(INFORMAR_ENVIO, {'id': devolucion['id'], 'g': 'Flota X 123'}, self.ana)))

        lista = self.ok(self.gql('{ devoluciones(estado:SOLICITADA){ totalCount results{ codigoVenta cliente{ nombre } } } '
                                 'cantidadDevolucionesPorRevisar }', token=self.vendedor), 'devoluciones')
        self.assertEqual((lista['totalCount'], lista['results'][0]['cliente']['nombre']), (1, 'Ana'))
        # Mientras está en revisión, la venta cuenta completa
        self.assertEqual(self.resumen(), (1, '510.00', '0.00', '510.00'))

        # El producto llega a la tienda: se anota en qué estado llegó y se entrega el efectivo en un solo paso
        self.assertIn('en qué estado llegó', self.error(self.resolver('reembolsarDevolucion', devolucion['id'], observacion=' ')))
        self.assertIn('efectivo', self.error(self.gql(REEMBOLSAR_QR, {'id': devolucion['id'], 'o': 'Roto', 'f': '20'}, self.vendedor)))
        reembolsada = self.ok(
            self.resolver('reembolsarDevolucion', devolucion['id'], observacion='Mouse con la carcasa rota'), 'reembolsarDevolucion'
        )
        self.assertEqual((reembolsada['estado'], reembolsada['respuesta']), ('REEMBOLSADA', 'Mouse con la carcasa rota'))
        self.assertIn('reembolsada', self.error(self.resolver('rechazarDevolucion', devolucion['id'], motivo='Tarde')))
        self.assertIn('reembolsada', self.error(self.resolver('reembolsarDevolucion', devolucion['id'], observacion='Otra vez')))

        final = self.ok(self.gql(MI_DEVOLUCION, {'id': pedido}, self.ana), 'miPedido')['devolucion']
        self.assertEqual(final['estado'], 'REEMBOLSADA')
        self.assertIsNotNone(final['fechaResolucion'])
        # Ventas netas: 510 vendidos - 90 devueltos en efectivo = 420
        self.assertEqual(self.resumen(), (0, '510.00', '90.00', '420.00'))
        # El producto dañado no vuelve al stock: siguen las unidades que quedaron tras la venta
        self.assertEqual((self.stock(self.mouse), self.stock(self.teclado)), (8, 9))

    def test_productos_elegidos(self):
        pedido = self.pedido_entregado()
        mouse, teclado = self.detalle(pedido, self.mouse), self.detalle(pedido, self.teclado)
        self.assertIn('Elige qué productos', self.error(self.solicitar(pedido, lineas_=[])))
        self.assertIn('entre 1 y 2', self.error(self.solicitar(pedido, lineas_=[{'detalleId': mouse, 'cantidad': 3}])))
        self.assertIn('entre 1 y 2', self.error(self.solicitar(pedido, lineas_=[{'detalleId': mouse, 'cantidad': 0}])))
        self.assertIn('dos veces', self.error(self.solicitar(pedido, lineas_=[{'detalleId': mouse, 'cantidad': 1}] * 2)))
        # Un producto de otro pedido no se puede incluir
        ajeno = self.detalle(self.pedido_entregado(), self.mouse)
        self.assertIn('no es de este pedido', self.error(self.solicitar(pedido, lineas_=[{'detalleId': ajeno, 'cantidad': 1}])))
        # Los 2 mouse y el teclado: 60 % de 500 = 300 (el envío no se reembolsa)
        todo = [{'detalleId': mouse, 'cantidad': 2}, {'detalleId': teclado, 'cantidad': 1}]
        devolucion = self.ok(self.solicitar(pedido, lineas_=todo), 'solicitarDevolucion')
        self.assertEqual((devolucion['montoReembolso'], len(devolucion['detalles'])), ('300.00', 2))

    def test_envio_a_otro_departamento_se_reembolsa_por_qr(self):
        pedido = self.pedido_entregado(envio=envio_departamental('La Paz'))
        self.assertIn('QR de tu cuenta', self.error(self.solicitar(pedido)))
        devolucion = self.ok(self.solicitar(pedido, qr=True), 'solicitarDevolucion')
        self.assertEqual((devolucion['metodoReembolso'], devolucion['montoReembolso']), ('QR', '90.00'))
        self.assertTrue(devolucion['qrCobroUrl'].startswith('http'))

        # El cliente informa con qué flota lo mandó (otro cliente no puede)
        luis = self.registrar_cliente('luis@c.bo', nombre='Luis')
        self.assertIn('no existe', self.error(self.gql(INFORMAR_ENVIO, {'id': devolucion['id'], 'g': 'Bolívar 123'}, luis)))
        self.assertIn('flota y el número', self.error(self.gql(INFORMAR_ENVIO, {'id': devolucion['id'], 'g': ' '}, self.ana)))
        enviada = self.ok(
            self.gql(INFORMAR_ENVIO, {'id': devolucion['id'], 'g': 'Trans Copacabana, encomienda 4521'}, self.ana),
            'informarEnvioDevolucion',
        )
        self.assertEqual((enviada['estado'], enviada['guiaEnvio']), ('SOLICITADA', 'Trans Copacabana, encomienda 4521'))
        self.assertIsNotNone(enviada['fechaEnvioCliente'])

        # Al llegar: se paga por QR con comprobante y se anota el flete que pagó la tienda
        variables = {'id': devolucion['id'], 'o': 'Mouse rajado, confirmado', 'f': '25.50'}
        self.assertIn('comprobante', self.error(self.gql(REEMBOLSAR_QR, variables, self.vendedor)))
        self.assertIn('negativo', self.error(self.gql(REEMBOLSAR_QR, {**variables, 'f': '-1'}, self.vendedor, archivos={'c': png()})))
        reembolsada = self.ok(self.gql(REEMBOLSAR_QR, variables, self.vendedor, archivos={'c': pdf()}), 'reembolsarDevolucion')
        self.assertEqual((reembolsada['estado'], reembolsada['costoFlete']), ('REEMBOLSADA', '25.50'))
        self.assertTrue(reembolsada['comprobanteUrl'].startswith('http'))
        # El flete es un gasto de la tienda: no cambia lo reembolsado
        self.assertEqual(self.resumen()[2], '90.00')

    def test_vence_si_no_llega_a_tiempo(self):
        en_ciudad = self.ok(self.solicitar(self.pedido_entregado()), 'solicitarDevolucion')
        enviada = self.ok(self.solicitar(self.pedido_entregado(envio=envio_departamental('La Paz')), qr=True), 'solicitarDevolucion')
        sin_avisar = self.ok(self.solicitar(self.pedido_entregado(envio=envio_departamental('La Paz')), qr=True), 'solicitarDevolucion')
        self.ok(self.gql(INFORMAR_ENVIO, {'id': enviada['id'], 'g': 'Trans Copacabana 77'}, self.ana), 'informarEnvioDevolucion')
        # Pasan los 7 días
        Devolucion.objects.update(fecha_limite=timezone.now() - timedelta(minutes=1))

        # Aunque todavía no corrió el barrido, ya no se puede resolver ni informar el envío
        self.assertIn('venció el plazo', self.error(self.resolver('reembolsarDevolucion', en_ciudad['id'], observacion='Llegó tarde')))
        self.assertIn('venció el plazo', self.error(self.gql(INFORMAR_ENVIO, {'id': sin_avisar['id'], 'g': 'Flota 1'}, self.ana)))

        self.assertEqual(devoluciones.expirar_vencidas(), 2)
        estados = dict(Devolucion.objects.values_list('pk', 'estado'))
        self.assertEqual(
            (estados[int(en_ciudad['id'])], estados[int(sin_avisar['id'])], estados[int(enviada['id'])]),
            ('VENCIDA', 'VENCIDA', 'SOLICITADA'),  # la que ya viene en camino no vence
        )
        self.assertIn('vencida', self.error(self.resolver('rechazarDevolucion', en_ciudad['id'], motivo='No vino')))
        venta_id = Devolucion.objects.get(pk=en_ciudad['id']).venta_id
        vista = self.ok(self.gql(MI_DEVOLUCION, {'id': venta_id}, self.ana), 'miPedido')['devolucion']
        self.assertEqual((vista['estado'], vista['respuesta']), ('VENCIDA', devoluciones.MOTIVO_VENCIMIENTO))
        # La que se envió a tiempo se resuelve cuando llega
        self.ok(self.gql(REEMBOLSAR_QR, {'id': enviada['id'], 'o': 'Llegó con el daño'}, self.vendedor, archivos={'c': png()}),
                'reembolsarDevolucion')

    def test_vence_al_consultar(self):
        devolucion = self.ok(self.solicitar(self.pedido_entregado()), 'solicitarDevolucion')
        Devolucion.objects.filter(pk=devolucion['id']).update(fecha_limite=timezone.now() - timedelta(minutes=1))
        r = self.gql('{ devoluciones(estado:SOLICITADA){ totalCount } cantidadDevolucionesPorRevisar }', token=self.vendedor)
        self.assertEqual((self.ok(r, 'devoluciones')['totalCount'], r['data']['cantidadDevolucionesPorRevisar']), (0, 0))

    def test_plazo_y_requisitos(self):
        sin_entregar = self.ok(self.gql(PEDIDO, {'d': {'lineas': lineas((self.mouse, 1)), 'envio': RETIRO, 'metodoPago': 'QR'}}, self.ana), 'crearPedido')['id']
        self.assertIn('ya recibiste', self.error(self.solicitar(sin_entregar, lineas_=[{'detalleId': '1', 'cantidad': 1}])))
        vencido = self.pedido_entregado(horas_atras=49)
        self.assertFalse(self.ok(self.gql(MI_DEVOLUCION, {'id': vencido}, self.ana), 'miPedido')['puedeReportarDanio'])
        self.assertIn('48 horas', self.error(self.solicitar(vencido)))
        a_tiempo = self.pedido_entregado(horas_atras=47)
        self.assertIn('10 caracteres', self.error(self.solicitar(a_tiempo, motivo='roto')))
        # Otro cliente no puede reportar un pedido ajeno
        luis = self.registrar_cliente('luis@c.bo', nombre='Luis')
        self.assertIn('no existe', self.error(self.solicitar(a_tiempo, token=luis)))
        devolucion = self.ok(self.solicitar(a_tiempo), 'solicitarDevolucion')
        # Plazo para traer el producto: 7 días desde el reporte
        limite = datetime.fromisoformat(devolucion['fechaLimite'])
        self.assertAlmostEqual((limite - timezone.now()).total_seconds(), timedelta(days=7).total_seconds(), delta=60)

    def test_rechazo_y_permisos(self):
        devolucion = self.ok(self.solicitar(self.pedido_entregado()), 'solicitarDevolucion')
        _, repartidor = self.crear_personal('rafa', 'Repartidor')
        self.assertSinPermiso(self.gql('{ devoluciones{ totalCount } }', token=repartidor))
        self.assertSinPermiso(self.resolver('reembolsarDevolucion', devolucion['id'], token=self.ana, observacion='Llegó roto'))
        self.assertIn('motivo', self.error(self.resolver('rechazarDevolucion', devolucion['id'], motivo=' ')))
        rechazada = self.ok(
            self.resolver('rechazarDevolucion', devolucion['id'], motivo='La foto no muestra ningún daño'), 'rechazarDevolucion'
        )
        self.assertEqual((rechazada['estado'], rechazada['respuesta']), ('RECHAZADA', 'La foto no muestra ningún daño'))


DANIADOS = ('query($e:EstadoProductoDaniado){ productosDaniados(estado:$e){ totalCount results{ id estado cantidad costoUnitario valor '
            'proveedor ingresoId producto{ nombre } devolucion{ codigoVenta } gestionadoPor{ nombreCompleto } } } '
            'resumenProductosDaniados{ pendientes enGarantia reparados desechados valorEnEspera valorPerdido } '
            'cantidadProductosDaniadosPendientes }')
GARANTIA = ('mutation($id:ID!,$p:ID!){ enviarProductoDaniadoAGarantia(id:$id, proveedorId:$p, observacion:"Pantalla con falla de fábrica")'
            '{ estado proveedor } }')
REPARADO = 'mutation($id:ID!,$a:ID!){ marcarProductoDaniadoReparado(id:$id, almacenId:$a, observacion:"Cambiado por el proveedor"){ estado ingresoId } }'
DESECHAR = 'mutation($id:ID!,$m:String!){ desecharProductoDaniado(id:$id, motivo:$m){ estado observacion } }'


class ProductoDaniadoTests(DevolucionBase):
    """Lo que vuelve por una devolución reembolsada: se reclama al proveedor, se repara (vuelve al stock) o se desecha."""

    def setUp(self):
        super().setUp()
        type(self.mouse).objects.filter(pk=self.mouse.pk).update(precio_compra=100)
        _, self.almacenero = self.crear_personal('alma', 'Almacenero')
        from apps.compras.models import Proveedor

        self.proveedor = Proveedor.objects.create(empresa='TecnoBol')

    def reembolsada(self, cantidad=1):
        pedido = self.pedido_entregado()
        lineas_ = [{'detalleId': self.detalle(pedido, self.mouse), 'cantidad': cantidad}]
        devolucion = self.ok(self.solicitar(pedido, lineas_=lineas_), 'solicitarDevolucion')
        self.ok(self.resolver('reembolsarDevolucion', devolucion['id'], observacion='Carcasa rota'), 'reembolsarDevolucion')
        return devolucion

    def daniados(self, token=None, estado=None):
        return self.ok(self.gql(DANIADOS, {'e': estado}, token or self.almacenero), 'productosDaniados')

    def test_entra_al_reembolsar_y_se_repara(self):
        # Una devolución rechazada no deja productos dañados
        rechazada = self.ok(self.solicitar(self.pedido_entregado()), 'solicitarDevolucion')
        self.ok(self.resolver('rechazarDevolucion', rechazada['id'], motivo='Sin daño visible'), 'rechazarDevolucion')
        self.assertEqual(self.daniados()['totalCount'], 0)

        devolucion = self.reembolsada(cantidad=2)
        lista = self.daniados()
        pd = lista['results'][0]
        self.assertEqual(
            (lista['totalCount'], pd['estado'], pd['cantidad'], pd['costoUnitario'], pd['valor'], pd['producto']['nombre']),
            (1, 'PENDIENTE', 2, '100.00', '200.00', 'Mouse'),
        )
        self.assertEqual(pd['devolucion']['codigoVenta'], devolucion['codigoVenta'])
        r = self.gql(DANIADOS, token=self.almacenero)
        self.assertEqual(r['data']['cantidadProductosDaniadosPendientes'], 1)
        self.assertEqual(r['data']['resumenProductosDaniados']['valorEnEspera'], '200.00')

        # Garantía con el proveedor y luego vuelve reparado: suma al stock con un ingreso registrado
        stock_antes = self.stock(self.mouse)
        self.assertIn('proveedor activo', self.error(self.gql(GARANTIA, {'id': pd['id'], 'p': '999999'}, self.almacenero)))
        garantia = self.ok(self.gql(GARANTIA, {'id': pd['id'], 'p': str(self.proveedor.pk)}, self.almacenero), 'enviarProductoDaniadoAGarantia')
        self.assertEqual((garantia['estado'], garantia['proveedor']), ('EN_GARANTIA', 'TecnoBol'))
        reparado = self.ok(self.gql(REPARADO, {'id': pd['id'], 'a': str(self.tienda.pk)}, self.almacenero), 'marcarProductoDaniadoReparado')
        self.assertEqual(reparado['estado'], 'REPARADO')
        self.assertIsNotNone(reparado['ingresoId'])
        self.assertEqual(self.stock(self.mouse), stock_antes + 2)
        from apps.inventario.models import Ingreso

        ingreso = Ingreso.objects.get(pk=reparado['ingresoId'])
        self.assertIn(devolucion['codigoVenta'], ingreso.motivo)
        # Ya resuelto: no se puede desechar ni reparar de nuevo
        self.assertIn('No se puede pasar', self.error(self.gql(DESECHAR, {'id': pd['id'], 'm': 'Ya no sirve'}, self.almacenero)))
        self.assertEqual(self.daniados()['results'][0]['gestionadoPor']['nombreCompleto'], 'Alma')

    def test_desechar_cuenta_como_perdida(self):
        self.reembolsada()
        pd = self.daniados()['results'][0]
        self.assertIn('por qué se desecha', self.error(self.gql(DESECHAR, {'id': pd['id'], 'm': ' '}, self.almacenero)))
        stock_antes = self.stock(self.mouse)
        desechado = self.ok(self.gql(DESECHAR, {'id': pd['id'], 'm': 'Placa quemada, sin arreglo'}, self.almacenero), 'desecharProductoDaniado')
        self.assertEqual((desechado['estado'], desechado['observacion']), ('DESECHADO', 'Placa quemada, sin arreglo'))
        self.assertEqual(self.stock(self.mouse), stock_antes)  # no vuelve al stock
        resumen = self.ok(self.gql(DANIADOS, token=self.almacenero), 'resumenProductosDaniados')
        self.assertEqual((resumen['desechados'], resumen['valorPerdido'], resumen['valorEnEspera']), (1, '100.00', '0.00'))

    def test_permisos(self):
        self.reembolsada()
        pd = self.daniados()['results'][0]
        # El Vendedor los consulta pero no decide su destino; el cliente ni los ve
        self.assertEqual(self.daniados(token=self.vendedor)['totalCount'], 1)
        self.assertSinPermiso(self.gql(DESECHAR, {'id': pd['id'], 'm': 'Roto'}, self.vendedor))
        self.assertSinPermiso(self.gql(DANIADOS, token=self.ana))
