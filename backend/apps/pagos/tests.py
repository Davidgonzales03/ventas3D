from datetime import date, timedelta
from unittest import mock

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import connection
from django.test import override_settings
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from apps.core.testing import ApiTestCase, pdf, png
from apps.inventario.models import ControlProducto
from apps.pagos.models import DeudaLibelula, IntentoCompra, Pago
from apps.ventas import services as ventas_services
from apps.ventas.models import NotaVenta, Preventa

PEDIDO = 'mutation($d:PedidoInput!){ crearPedido(datos:$d){ id codigo montoTotal } }'
PREVENTA = 'mutation($d:PedidoInput!){ crearPreventa(datos:$d){ id codigo montoTotal } }'
ENVIAR = ('mutation($c:Upload!, $v:ID, $p:ID, $r:String){ enviarComprobantePago(comprobante:$c, ventaId:$v, preventaId:$p, '
          'referenciaBancaria:$r){ id estado monto metodo comprobanteUrl codigoDocumento } }')
VERIFICAR = 'mutation($id:ID!){ verificarPago(id:$id){ estado fechaVerificacion gestionadoPor{ nombreCompleto } } }'
RECHAZAR = 'mutation($id:ID!, $m:String!){ rechazarPago(id:$id, motivo:$m){ estado observacion } }'
EFECTIVO = 'mutation($v:ID, $p:ID){ registrarPagoEfectivo(ventaId:$v, preventaId:$p){ estado metodo monto gestionadoPor{ nombreCompleto } } }'
MI_PEDIDO = 'query($id:ID!){ miPedido(id:$id){ estado estadoPago pagos{ estado observacion } } }'
RETIRO = {'tipoEntrega': 'RETIRO_TIENDA'}


class PagosTestCase(ApiTestCase):
    def setUp(self):
        _, self.vendedor = self.crear_personal('vende', 'Vendedor', 'Vera Vendedora')
        _, self.repartidor = self.crear_personal('repa', 'Repartidor', 'Rubén Repartidor')
        _, self.admin = self.crear_admin()
        self.ana = self.registrar_cliente('ana@c.bo')
        self.beto = self.registrar_cliente('beto@c.bo', nombre='Beto')
        self.mouse = self.crear_producto('P-MOU', 'Mouse', 150)
        self.consola = self.crear_producto('P-PRE', 'Consola', 5000, es_preventa=True, fecha_lanzamiento=date(2027, 3, 1))
        self.dar_stock(self.mouse, 50)

    def pedido(self, token, metodo='QR', envio=RETIRO):
        datos = {'lineas': [{'productoId': self.mouse.pk, 'cantidad': 2}], 'envio': envio, 'metodoPago': metodo}
        return self.ok(self.gql(PEDIDO, {'d': datos}, token), 'crearPedido')

    def enviar(self, token, archivo=None, **documento):
        return self.gql(ENVIAR, documento, token, {'c': archivo or png()})


class ComprobanteQRTests(PagosTestCase):
    def test_validaciones_del_envio(self):
        pedido = self.pedido(self.ana)
        self.assertIn('solo uno', self.error(self.enviar(self.ana)))
        self.assertEqual(self.error(self.enviar(self.beto, v=pedido['id'])), 'El pedido no existe.')
        self.assertIn('clientes', self.error(self.enviar(self.vendedor, v=pedido['id'])))
        self.assertEqual(self.error(self.enviar(self.ana, pdf(valido=False), v=pedido['id'])), 'El comprobante no es un PDF válido.')
        self.assertIn('imagen válido', self.error(self.enviar(self.ana, SimpleUploadedFile('x.png', b'nada'), v=pedido['id'])))

    def test_enviar_comprobante(self):
        pedido = self.pedido(self.ana)
        pago = self.ok(self.enviar(self.ana, v=pedido['id'], r='TRX-998877'), 'enviarComprobantePago')
        self.assertEqual((pago['estado'], pago['monto'], pago['codigoDocumento']), ('PENDIENTE', pedido['montoTotal'], pedido['codigo']))
        self.assertTrue(pago['comprobanteUrl'].startswith('http://testserver/media/pagos/comprobantes/'))
        self.assertIn('en revisión', self.error(self.enviar(self.ana, v=pedido['id'])))
        self.assertIn('revisión', self.error(self.gql('mutation($id:ID!){ cancelarMiPedido(id:$id){ estado } }', {'id': pedido['id']}, self.ana)))

    def test_rechazo_reenvio_y_verificacion(self):
        pedido = self.pedido(self.ana)
        primero = self.ok(self.enviar(self.ana, v=pedido['id']), 'enviarComprobantePago')
        r = self.gql('{ cantidadPagosEnRevision pagos(filtro:{estado:PENDIENTE}){ totalCount } }', token=self.vendedor)
        self.assertEqual((self.ok(r, 'cantidadPagosEnRevision'), r['data']['pagos']['totalCount']), (1, 1))
        self.assertSinPermiso(self.gql(VERIFICAR, {'id': primero['id']}, self.repartidor))
        self.assertIn('motivo', self.error(self.gql(RECHAZAR, {'id': primero['id'], 'm': ''}, self.vendedor)))
        self.ok(self.gql(RECHAZAR, {'id': primero['id'], 'm': 'El monto no coincide'}, self.vendedor), 'rechazarPago')
        mio = self.ok(self.gql(MI_PEDIDO, {'id': pedido['id']}, self.ana), 'miPedido')
        self.assertEqual((mio['estado'], mio['pagos'][0]['observacion']), ('PENDIENTE', 'El monto no coincide'))

        segundo = self.ok(self.enviar(self.ana, pdf(), v=pedido['id']), 'enviarComprobantePago')
        verificado = self.ok(self.gql(VERIFICAR, {'id': segundo['id']}, self.vendedor), 'verificarPago')
        self.assertEqual((verificado['estado'], verificado['gestionadoPor']['nombreCompleto']), ('VERIFICADO', 'Vera Vendedora'))
        mio = self.ok(self.gql(MI_PEDIDO, {'id': pedido['id']}, self.ana), 'miPedido')
        self.assertEqual((mio['estado'], mio['estadoPago']), ('CONFIRMADA', 'PAGADO'))
        self.assertEqual([p['estado'] for p in mio['pagos']], ['VERIFICADO', 'RECHAZADO'])
        self.assertIn('ya fue verificado', self.error(self.gql(VERIFICAR, {'id': segundo['id']}, self.vendedor)))
        self.assertIn('no tiene pagos pendientes', self.error(self.enviar(self.ana, v=pedido['id'])))

    def test_comprobante_en_revision_evita_el_vencimiento(self):
        pedido = self.pedido(self.ana)
        self.enviar(self.ana, v=pedido['id'])
        NotaVenta.objects.filter(pk=pedido['id']).update(creado_en=timezone.now() - timedelta(hours=30))
        ventas_services.expirar_pendientes()
        self.assertEqual(NotaVenta.objects.get(pk=pedido['id']).estado, 'PENDIENTE')

    def test_publico_no_ve_pagos_y_listado_sin_n_mas_1(self):
        self.assertIsNotNone(self.gql('{ pagos{ totalCount } }').get('errors'))
        for _ in range(3):
            self.enviar(self.ana, v=self.pedido(self.ana)['id'])
        with CaptureQueriesContext(connection) as consultas:
            self.gql('{ pagos{ results{ codigoDocumento monto comprobanteUrl gestionadoPor{ nombreCompleto } } } }', token=self.vendedor)
        self.assertLessEqual(len(consultas), 8)


class EfectivoTests(PagosTestCase):
    def test_cobro_contra_entrega(self):
        domicilio = {'tipoEntrega': 'DOMICILIO_CIUDAD', 'latitud': '-17.7733', 'longitud': '-63.1821', 'direccion': 'Calle 1'}
        pedido = self.pedido(self.beto, 'EFECTIVO', domicilio)
        self.assertIn('efectivo', self.error(self.enviar(self.beto, v=pedido['id'])))
        for estado in ('EN_PREPARACION', 'ENVIADA'):
            self.gql('mutation($id:ID!,$e:EstadoVenta!){ cambiarEstadoVenta(id:$id, estado:$e){ estado } }', {'id': pedido['id'], 'e': estado}, self.vendedor)
        entregar = 'mutation($id:ID!){ cambiarEstadoVenta(id:$id, estado:ENTREGADA){ estado } }'
        self.assertIn('Registra el pago', self.error(self.gql(entregar, {'id': pedido['id']}, self.vendedor)))
        cobro = self.ok(self.gql(EFECTIVO, {'v': pedido['id']}, self.repartidor), 'registrarPagoEfectivo')
        self.assertEqual((cobro['estado'], cobro['metodo'], cobro['monto']), ('VERIFICADO', 'EFECTIVO', pedido['montoTotal']))
        self.assertEqual(cobro['gestionadoPor']['nombreCompleto'], 'Rubén Repartidor')
        self.assertIn('no tiene pagos pendientes', self.error(self.gql(EFECTIVO, {'v': pedido['id']}, self.repartidor)))
        self.assertEqual(self.ok(self.gql(entregar, {'id': pedido['id']}, self.vendedor), 'cambiarEstadoVenta')['estado'], 'ENTREGADA')

    def test_no_se_cobra_en_efectivo_con_qr_en_revision(self):
        pedido = self.pedido(self.beto)
        self.enviar(self.beto, v=pedido['id'])
        self.assertIn('revisión', self.error(self.gql(EFECTIVO, {'v': pedido['id']}, self.vendedor)))


class PreventaYAnulacionTests(PagosTestCase):
    def preventa(self, token, metodo='QR'):
        datos = {'lineas': [{'productoId': self.consola.pk, 'cantidad': 1}], 'envio': RETIRO, 'metodoPago': metodo}
        return self.ok(self.gql(PREVENTA, {'d': datos}, token), 'crearPreventa')

    def test_pago_de_preventa_qr_y_conversion(self):
        preventa = self.preventa(self.ana)
        pago = self.ok(self.enviar(self.ana, p=preventa['id']), 'enviarComprobantePago')
        self.assertEqual((pago['codigoDocumento'], pago['monto']), (preventa['codigo'], preventa['montoTotal']))
        self.gql(VERIFICAR, {'id': pago['id']}, self.vendedor)
        self.assertEqual(Preventa.objects.get(pk=preventa['id']).estado, 'CONFIRMADA')
        self.dar_stock(self.consola, 3)
        r = self.gql('mutation($id:ID!){ convertirPreventa(id:$id){ estadoPago } }', {'id': preventa['id']}, self.vendedor)
        self.assertEqual(self.ok(r, 'convertirPreventa')['estadoPago'], 'PAGADO')

    def test_preventa_pagada_en_efectivo_y_anulada(self):
        preventa = self.preventa(self.beto, 'EFECTIVO')
        self.ok(self.gql(EFECTIVO, {'p': preventa['id']}, self.vendedor), 'registrarPagoEfectivo')
        self.assertEqual(Preventa.objects.get(pk=preventa['id']).estado, 'CONFIRMADA')
        r = self.gql('mutation($id:ID!){ anularPreventa(id:$id, motivo:"Sin stock del proveedor"){ estado } }', {'id': preventa['id']}, self.admin)
        self.assertEqual(self.ok(r, 'anularPreventa')['estado'], 'REEMBOLSADA')
        self.assertEqual(Pago.objects.get(preventa_id=preventa['id']).estado, 'REEMBOLSADO')

    def test_anular_venta_cierra_sus_pagos(self):
        pagado = self.pedido(self.ana)
        pago = self.ok(self.enviar(self.ana, v=pagado['id']), 'enviarComprobantePago')
        self.gql(VERIFICAR, {'id': pago['id']}, self.vendedor)
        r = self.gql('mutation($id:ID!){ anularVenta(id:$id, motivo:"Desistió"){ estadoPago pagos{ estado } } }', {'id': pagado['id']}, self.admin)
        self.assertEqual(self.ok(r, 'anularVenta'), {'estadoPago': 'REEMBOLSADO', 'pagos': [{'estado': 'REEMBOLSADO'}]})

        en_revision = self.pedido(self.beto)
        self.enviar(self.beto, v=en_revision['id'])
        r = self.gql('mutation($id:ID!){ anularVenta(id:$id, motivo:"Error"){ pagos{ estado } } }', {'id': en_revision['id']}, self.admin)
        self.assertEqual(self.ok(r, 'anularVenta')['pagos'], [{'estado': 'RECHAZADO'}])
        pendiente = Pago.objects.get(venta_id=en_revision['id'])
        self.assertIn('ya fue rechazado', self.error(self.gql(VERIFICAR, {'id': pendiente.pk}, self.vendedor)))


INICIAR = 'mutation($v:ID, $p:ID){ iniciarPagoLibelula(ventaId:$v, preventaId:$p){ id estado monto urlQr urlPasarela } }'
VERIFICAR_LIBELULA = 'mutation($v:ID, $p:ID){ verificarPagoLibelula(ventaId:$v, preventaId:$p){ estado formaPago } }'


class LibelulaSimulada:
    """Reemplaza las llamadas HTTP a Libélula: registra deudas y responde si están pagadas."""

    def __init__(self):
        self.llamadas = []
        self.pagadas = {}  # identificador -> monto pagado

    def __call__(self, servicio, datos):
        self.llamadas.append((servicio, datos))
        if servicio == 'registrar':
            total = sum(linea['cantidad'] * linea['costo_unitario'] for linea in datos['lineas_detalle_deuda']) + datos['valor_envio']
            n = len(self.llamadas)
            return {
                'error': 0, 'id_transaccion': f'trx-{n}', 'url_pasarela_pagos': f'https://pagos.libelula.bo/?id={n}',
                'qr_simple_url': f'https://pagos.libelula.bo/QrImages/{n}.png', 'monto_total': total,
            }
        pagado = datos['identificador'] in self.pagadas
        return {'error': 0, 'datos': {
            'pagado': pagado, 'pago_anulado': False, 'deuda_expirada': False,
            'valor_total': self.pagadas.get(datos['identificador'], 0), 'forma_pago': 'UNION QR',
        }}


CON_LIBELULA = {'APP_KEY': 'clave-de-prueba', 'API_URL': 'https://api.libelula.bo/rest/deuda/registrar', 'CALLBACK_URL': ''}
SIN_LIBELULA = {**CON_LIBELULA, 'APP_KEY': ''}


@override_settings(LIBELULA=CON_LIBELULA)
class LibelulaTestCase(PagosTestCase):
    def setUp(self):
        super().setUp()
        self.libelula = LibelulaSimulada()
        parche = mock.patch('apps.pagos.libelula._llamar', self.libelula)
        parche.start()
        self.addCleanup(parche.stop)
        cache.clear()

    def pagar_en_libelula(self, deuda):
        self.libelula.pagadas[deuda.identificador] = float(deuda.monto)


class LibelulaTests(LibelulaTestCase):
    """Pedidos y preventas QR registrados antes de pagar (flujo anterior o sin pasarela al crearlos)."""

    def pedido(self, token, metodo='QR', envio=RETIRO):
        with override_settings(LIBELULA=SIN_LIBELULA):
            return super().pedido(token, metodo, envio)

    def iniciar(self, token, **documento):
        return self.ok(self.gql(INICIAR, documento, token), 'iniciarPagoLibelula')

    def test_registra_una_sola_deuda_con_el_detalle_del_pedido(self):
        pedido = self.pedido(self.ana)
        deuda = self.iniciar(self.ana, v=pedido['id'])
        self.assertEqual((deuda['estado'], deuda['monto'], deuda['urlQr']), ('PENDIENTE', pedido['montoTotal'], 'https://pagos.libelula.bo/QrImages/1.png'))
        servicio, enviado = self.libelula.llamadas[0]
        self.assertEqual(servicio, 'registrar')
        self.assertEqual(enviado['lineas_detalle_deuda'], [{'concepto': 'Mouse', 'cantidad': 2, 'costo_unitario': 150.0, 'codigo_producto': 'P-MOU'}])
        self.assertEqual(enviado['email_cliente'], 'ana@c.bo')
        self.assertTrue(enviado['identificador'].startswith('EMSERTEC-'))
        self.assertIn(pedido['codigo'], enviado['descripcion'])
        self.assertTrue(enviado['callback_url'].endswith('/pagos/libelula/pago-exitoso'))
        self.assertIn('fecha_vencimiento', enviado)
        otra_vez = self.iniciar(self.ana, v=pedido['id'])
        self.assertEqual((otra_vez['id'], len(self.libelula.llamadas)), (deuda['id'], 1), 'Reutiliza la deuda vigente')

    def test_reglas(self):
        pedido = self.pedido(self.ana)
        self.assertEqual(self.error(self.gql(INICIAR, {'v': pedido['id']}, self.beto)), 'El pedido no existe.')
        efectivo = self.pedido(self.ana, metodo='EFECTIVO')
        self.assertIn('efectivo', self.error(self.gql(INICIAR, {'v': efectivo['id']}, self.ana)))
        with override_settings(LIBELULA={'APP_KEY': '', 'API_URL': '', 'CALLBACK_URL': ''}):
            self.assertIn('comprobante', self.error(self.gql(INICIAR, {'v': pedido['id']}, self.ana)))
            self.assertFalse(self.ok(self.gql('{ libelulaDisponible }'), 'libelulaDisponible'))

    def test_el_pago_se_confirma_consultando_a_libelula(self):
        pedido = self.pedido(self.ana)
        self.iniciar(self.ana, v=pedido['id'])
        deuda = DeudaLibelula.objects.get()
        self.assertEqual(self.ok(self.gql(VERIFICAR_LIBELULA, {'v': pedido['id']}, self.ana), 'verificarPagoLibelula')['estado'], 'PENDIENTE')
        self.pagar_en_libelula(deuda)
        cache.clear()  # pasó el tiempo mínimo entre consultas
        verificada = self.ok(self.gql(VERIFICAR_LIBELULA, {'v': pedido['id']}, self.ana), 'verificarPagoLibelula')
        self.assertEqual((verificada['estado'], verificada['formaPago']), ('PAGADA', 'UNION QR'))
        venta = NotaVenta.objects.get(pk=pedido['id'])
        self.assertEqual((venta.estado, venta.estado_pago), ('CONFIRMADA', 'PAGADO'))
        pago = Pago.objects.get(venta=venta)
        self.assertEqual((pago.estado, pago.referencia_externa, pago.monto), ('VERIFICADO', deuda.id_transaccion, deuda.monto))

    def test_aviso_de_libelula_se_verifica_antes_de_confirmar(self):
        pedido = self.pedido(self.ana)
        self.iniciar(self.ana, v=pedido['id'])
        deuda = DeudaLibelula.objects.get()
        # Un aviso falso (la deuda no está pagada en Libélula) no confirma nada
        respuesta = self.client.get('/pagos/libelula/pago-exitoso', {'transaction_id': deuda.id_transaccion})
        self.assertEqual((respuesta.status_code, NotaVenta.objects.get(pk=pedido['id']).estado_pago), (200, 'PENDIENTE'))
        self.pagar_en_libelula(deuda)
        self.client.get('/pagos/libelula/pago-exitoso', {'transaction_id': deuda.id_transaccion})
        self.assertEqual(NotaVenta.objects.get(pk=pedido['id']).estado_pago, 'PAGADO')
        self.assertFalse(self.client.get('/pagos/libelula/pago-exitoso', {'transaction_id': 'otra'}).json()['recibido'])

    def test_monto_distinto_no_confirma(self):
        pedido = self.pedido(self.ana)
        self.iniciar(self.ana, v=pedido['id'])
        deuda = DeudaLibelula.objects.get()
        self.libelula.pagadas[deuda.identificador] = 1.0
        self.client.get('/pagos/libelula/pago-exitoso', {'transaction_id': deuda.id_transaccion})
        self.assertEqual(NotaVenta.objects.get(pk=pedido['id']).estado_pago, 'PENDIENTE')

    def test_preventa_por_libelula(self):
        datos = {'lineas': [{'productoId': self.consola.pk, 'cantidad': 1}], 'envio': RETIRO, 'metodoPago': 'QR'}
        with override_settings(LIBELULA=SIN_LIBELULA):
            preventa = self.ok(self.gql(PREVENTA, {'d': datos}, self.ana), 'crearPreventa')
        self.iniciar(self.ana, p=preventa['id'])
        self.assertIn('fecha_vencimiento', self.libelula.llamadas[0][1], 'La reserva por QR también tiene plazo')
        self.pagar_en_libelula(DeudaLibelula.objects.get())
        self.ok(self.gql(VERIFICAR_LIBELULA, {'p': preventa['id']}, self.ana), 'verificarPagoLibelula')
        self.assertEqual(Preventa.objects.get(pk=preventa['id']).estado, 'CONFIRMADA')

    def test_antes_de_vencer_se_pregunta_a_libelula(self):
        pedido = self.pedido(self.ana)
        self.iniciar(self.ana, v=pedido['id'])
        self.pagar_en_libelula(DeudaLibelula.objects.get())
        NotaVenta.objects.filter(pk=pedido['id']).update(creado_en=timezone.now() - timedelta(days=2))
        ventas_services.expirar_pendientes()
        venta = NotaVenta.objects.get(pk=pedido['id'])
        self.assertEqual((venta.estado, venta.estado_pago), ('CONFIRMADA', 'PAGADO'), 'Pagó a tiempo: no se cancela')


INICIAR_COMPRA = ('mutation($d:PedidoInput!, $p:Boolean){ iniciarCompra(datos:$d, preventa:$p){ id estado montoTotal ventaId preventaId '
                  'lineas{ concepto cantidad precioUnitario subtotal } deuda{ estado urlQr urlPasarela } } }')
VERIFICAR_COMPRA = 'mutation($id:ID!){ verificarCompra(id:$id){ estado ventaId preventaId observacion } }'


class CompraConPagoPrevioTests(LibelulaTestCase):
    """Con QR primero se paga: el pedido (y el descuento de stock) se crea recién cuando Libélula confirma el pago."""

    def datos(self, cantidad=2, producto=None, metodo='QR'):
        return {'lineas': [{'productoId': (producto or self.mouse).pk, 'cantidad': cantidad}], 'envio': RETIRO, 'metodoPago': metodo}

    def comprar(self, token, preventa=False, **kwargs):
        return self.ok(self.gql(INICIAR_COMPRA, {'d': self.datos(**kwargs), 'p': preventa}, token), 'iniciarCompra')

    def verificar(self, token, compra):
        cache.clear()  # pasó el tiempo mínimo entre consultas
        return self.ok(self.gql(VERIFICAR_COMPRA, {'id': compra['id']}, token), 'verificarCompra')

    def test_el_pedido_se_crea_recien_al_pagar(self):
        self.assertIn('primero se paga', self.error(self.gql(PEDIDO, {'d': self.datos()}, self.ana)))
        compra = self.comprar(self.ana)
        self.assertEqual((compra['estado'], compra['montoTotal'], compra['ventaId']), ('PENDIENTE', '300.00', None))
        self.assertEqual(compra['lineas'], [{'concepto': 'Mouse', 'cantidad': 2, 'precioUnitario': '150.00', 'subtotal': '300.00'}])
        self.assertTrue(compra['deuda']['urlQr'])
        self.assertEqual((NotaVenta.objects.count(), self.stock(self.mouse)), (0, 50), 'Sin pagar no hay pedido ni stock apartado')
        self.assertEqual(self.verificar(self.ana, compra)['estado'], 'PENDIENTE')

        self.pagar_en_libelula(DeudaLibelula.objects.get())
        pagada = self.verificar(self.ana, compra)
        self.assertEqual(pagada['estado'], 'COMPLETADO')
        venta = NotaVenta.objects.get(pk=pagada['ventaId'])
        self.assertEqual((venta.estado, venta.estado_pago, venta.monto_total, venta.cliente.usuario.email), ('CONFIRMADA', 'PAGADO', 300, 'ana@c.bo'))
        self.assertEqual(Pago.objects.get(venta=venta).estado, 'VERIFICADO')
        self.assertEqual(DeudaLibelula.objects.get().venta, venta)
        self.assertEqual(self.stock(self.mouse), 48)

    def test_reutiliza_el_qr_de_la_misma_compra(self):
        primera = self.comprar(self.ana)
        self.assertEqual(self.comprar(self.ana)['id'], primera['id'])
        self.assertNotEqual(self.comprar(self.ana, cantidad=3)['id'], primera['id'])
        self.assertEqual(len([s for s, _ in self.libelula.llamadas if s == 'registrar']), 2)

    def test_reglas(self):
        self.assertIn('Solo quedan 50', self.error(self.gql(INICIAR_COMPRA, {'d': self.datos(cantidad=51)}, self.ana)))
        self.assertIn('solo para compras con QR', self.error(self.gql(INICIAR_COMPRA, {'d': self.datos(metodo='EFECTIVO')}, self.ana)))
        compra = self.comprar(self.ana)
        self.assertEqual(self.error(self.gql(VERIFICAR_COMPRA, {'id': compra['id']}, self.beto)), 'La compra no existe.')
        efectivo = self.ok(self.gql(PEDIDO, {'d': self.datos(metodo='EFECTIVO')}, self.ana), 'crearPedido')
        self.assertTrue(efectivo['id'], 'El efectivo se sigue registrando al confirmar')

    def test_se_cobra_el_precio_del_momento_de_la_compra(self):
        compra = self.comprar(self.ana)
        type(self.mouse).objects.filter(pk=self.mouse.pk).update(precio_venta=999)
        self.pagar_en_libelula(DeudaLibelula.objects.get())
        venta = NotaVenta.objects.get(pk=self.verificar(self.ana, compra)['ventaId'])
        self.assertEqual((venta.monto_total, venta.detalles.first().precio_unitario), (300, 150))

    def test_sin_stock_al_pagar_queda_para_devolver(self):
        compra = self.comprar(self.ana)
        ControlProducto.objects.filter(producto=self.mouse).update(stock_actual=0)
        deuda = DeudaLibelula.objects.get()
        self.pagar_en_libelula(deuda)
        self.client.get('/pagos/libelula/pago-exitoso', {'transaction_id': deuda.id_transaccion})
        intento = IntentoCompra.objects.get(pk=compra['id'])
        self.assertEqual((intento.estado, NotaVenta.objects.count()), ('PAGADO_SIN_PEDIDO', 0))
        self.assertIn(deuda.id_transaccion, intento.observacion)
        por_devolver = self.ok(self.gql('{ comprasPorDevolver{ id montoTotal } }', token=self.vendedor), 'comprasPorDevolver')
        self.assertEqual(por_devolver, [{'id': compra['id'], 'montoTotal': '300.00'}])
        self.assertSinPermiso(self.gql('{ comprasPorDevolver{ id } }', token=self.ana))

    def test_reserva_pagada_primero(self):
        compra = self.comprar(self.ana, preventa=True, producto=self.consola, cantidad=1)
        self.assertEqual(Preventa.objects.count(), 0)
        self.pagar_en_libelula(DeudaLibelula.objects.get())
        preventa = Preventa.objects.get(pk=self.verificar(self.ana, compra)['preventaId'])
        self.assertEqual((preventa.estado, preventa.monto_total), ('CONFIRMADA', 5000))

    def test_revision_periodica_por_si_no_llega_el_aviso(self):
        from apps.pagos import libelula

        compra = self.comprar(self.ana)
        self.pagar_en_libelula(DeudaLibelula.objects.get())
        self.assertEqual(libelula.verificar_compras_pendientes(), 1)
        self.assertEqual(IntentoCompra.objects.get(pk=compra['id']).estado, 'COMPLETADO')


QR_TIENDA = '{ qrCobroTienda{ titular entidad validoHasta imagenUrl } }'
QR_PANEL = '{ qrCobro{ titular vigente diasParaVencer gestionadoPor{ nombreCompleto } } alertaQrCobro }'
GUARDAR_QR = ('mutation($t:String!,$e:String!,$v:Date,$img:Upload){ guardarQrCobro(titular:$t, entidad:$e, validoHasta:$v, imagen:$img)'
              '{ titular entidad validoHasta vigente diasParaVencer imagenUrl } }')


class QrCobroTests(ApiTestCase):
    """QR de la tienda para pagar sin Libélula: se carga en el panel y el cliente lo ve solo si está vigente."""

    def setUp(self):
        _, self.admin = self.crear_admin()
        _, self.vendedor = self.crear_personal('vera', 'Vendedor')

    def guardar(self, titular='Tienda Emsertec', entidad='Yape', valido_hasta=None, imagen=True, token=None):
        variables = {'t': titular, 'e': entidad, 'v': valido_hasta.isoformat() if valido_hasta else None}
        return self.gql(GUARDAR_QR, variables, token or self.admin, archivos={'img': png('qr.png')} if imagen else None)

    def test_cargar_y_mostrar_al_cliente(self):
        # Sin QR: el cliente no ve nada y el panel avisa
        self.assertIsNone(self.ok(self.gql(QR_TIENDA), 'qrCobroTienda'))
        self.assertEqual(self.ok(self.gql(QR_PANEL, token=self.admin), 'alertaQrCobro'), 1)
        self.assertIn('imagen del QR', self.error(self.guardar(imagen=False)))
        self.assertIn('a nombre de quién', self.error(self.guardar(titular=' ')))
        self.assertIn('ya pasó', self.error(self.guardar(valido_hasta=timezone.localdate() - timedelta(days=1))))

        vence = timezone.localdate() + timedelta(days=60)
        qr = self.ok(self.guardar(valido_hasta=vence), 'guardarQrCobro')
        self.assertEqual((qr['entidad'], qr['validoHasta'], qr['vigente'], qr['diasParaVencer']), ('Yape', vence.isoformat(), True, 60))
        publico = self.ok(self.gql(QR_TIENDA), 'qrCobroTienda')  # sin iniciar sesión
        self.assertEqual(publico['titular'], 'Tienda Emsertec')
        self.assertTrue(publico['imagenUrl'].startswith('http'))
        panel = self.ok(self.gql(QR_PANEL, token=self.admin), 'qrCobro')
        self.assertEqual(panel['gestionadoPor']['nombreCompleto'], 'Admin Prueba')
        self.assertEqual(self.ok(self.gql(QR_PANEL, token=self.admin), 'alertaQrCobro'), 0)

        # Cambiar solo los datos conserva la imagen; una imagen nueva reemplaza a la anterior
        anterior = self.ok(self.gql(QR_TIENDA), 'qrCobroTienda')['imagenUrl']
        self.assertEqual(self.ok(self.guardar(titular='Otra cuenta', imagen=False), 'guardarQrCobro')['imagenUrl'], anterior)
        self.assertNotEqual(self.ok(self.guardar(), 'guardarQrCobro')['imagenUrl'], anterior)

    def test_aviso_y_vencimiento(self):
        from apps.pagos.models import QrCobro

        self.ok(self.guardar(valido_hasta=timezone.localdate() + timedelta(days=5)), 'guardarQrCobro')
        self.assertEqual(self.ok(self.gql(QR_PANEL, token=self.admin), 'alertaQrCobro'), 1)  # vence pronto
        self.assertIsNotNone(self.ok(self.gql(QR_TIENDA), 'qrCobroTienda'))
        # Vencido: el cliente ya no lo ve, el panel sí (para reemplazarlo)
        QrCobro.objects.update(valido_hasta=timezone.localdate() - timedelta(days=1))
        self.assertIsNone(self.ok(self.gql(QR_TIENDA), 'qrCobroTienda'))
        panel = self.ok(self.gql(QR_PANEL, token=self.admin), 'qrCobro')
        self.assertEqual((panel['vigente'], panel['diasParaVencer']), (False, -1))
        # Un QR sin vencimiento no avisa
        self.ok(self.guardar(imagen=False), 'guardarQrCobro')
        self.assertEqual(self.ok(self.gql(QR_PANEL, token=self.admin), 'alertaQrCobro'), 0)

    def test_con_libelula_no_hace_falta(self):
        with override_settings(LIBELULA={'APP_KEY': 'clave', 'API_URL': 'https://api.libelula.bo/rest/deuda/registrar', 'CALLBACK_URL': ''}):
            self.assertEqual(self.ok(self.gql(QR_PANEL, token=self.admin), 'alertaQrCobro'), 0)

    def test_permisos(self):
        self.assertSinPermiso(self.guardar(token=self.vendedor))
        self.assertSinPermiso(self.gql(QR_PANEL, token=self.vendedor))
