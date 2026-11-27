from django.contrib.auth.models import Group, Permission
from django.db import connection
from django.test.utils import CaptureQueriesContext

from apps.core.testing import ApiTestCase, envio_departamental, pdf, png
from apps.entregas.models import Entrega
from apps.pagos import services as pagos_services
from apps.ventas.models import NotaVenta

PEDIDO = 'mutation($d:PedidoInput!){ crearPedido(datos:$d){ id montoTotal entrega{ id } } }'
ESTADO = 'mutation($id:ID!,$e:EstadoVenta!){ cambiarEstadoVenta(id:$id, estado:$e){ estado } }'
ASIGNAR = 'mutation($id:ID!,$r:ID!){ asignarRepartidor(id:$id, repartidorId:$r){ repartidor{ nombreCompleto } fechaAsignacion } }'
DESPACHAR = ('mutation($id:ID!, $f:Upload, $c:Upload, $e:String, $g:String){ despacharEntrega(id:$id, fotoPaquete:$f, '
             'comprobanteEnvio:$c, empresaTransportadora:$e, numeroGuia:$g){ estado fechaDespacho fotoPaqueteUrl comprobanteEnvioUrl numeroGuia } }')
CONFIRMAR = ('mutation($id:ID!, $ev:Upload, $cobrar:Boolean!){ confirmarEntrega(id:$id, evidencia:$ev, cobrarEfectivo:$cobrar, '
             'observacion:"Recibió el titular"){ estado fechaEntrega evidenciaUrl montoACobrar } }')
SEGUIMIENTO = 'query($id:ID!){ miPedido(id:$id){ entrega{ repartidor{ nombreCompleto } seguimiento{ clave titulo completado fecha } } } }'
DOMICILIO = {'tipoEntrega': 'DOMICILIO_CIUDAD', 'latitud': '-17.7733', 'longitud': '-63.1821', 'direccion': 'Calle 1 #20'}


class EntregasTestCase(ApiTestCase):
    def setUp(self):
        # Como en una instalación nueva del seed (en una BD existente se asigna desde Roles y Permisos)
        Group.objects.get(name='Vendedor').permissions.add(Permission.objects.get(codename='asignar_repartidor'))
        self.vendedor_obj, self.vendedor = self.crear_personal('vende', 'Vendedor', 'Vera Vendedora')
        self.rep1_obj, self.rep1 = self.crear_personal('rep1', 'Repartidor', 'Rubén Uno')
        self.rep2_obj, self.rep2 = self.crear_personal('rep2', 'Repartidor', 'Raúl Dos')
        self.crear_admin()
        self.ana = self.registrar_cliente('ana@c.bo')
        self.monitor = self.crear_producto('E-1', 'Monitor', 1000)
        self.dar_stock(self.monitor, 20)

    def pedido(self, envio, metodo='EFECTIVO'):
        datos = {'lineas': [{'productoId': self.monitor.pk, 'cantidad': 1}], 'envio': envio, 'metodoPago': metodo}
        pedido = self.ok(self.gql(PEDIDO, {'d': datos}, self.ana), 'crearPedido')
        return pedido['id'], pedido['entrega']['id'], pedido['montoTotal']

    def seguimiento(self, pedido_id):
        return self.ok(self.gql(SEGUIMIENTO, {'id': pedido_id}, self.ana), 'miPedido')['entrega']


class AsignacionTests(EntregasTestCase):
    def test_lista_de_repartidores(self):
        r = self.gql('{ repartidores{ nombreCompleto } }', token=self.vendedor)
        self.assertEqual({x['nombreCompleto'] for x in self.ok(r, 'repartidores')}, {'Rubén Uno', 'Raúl Dos'})

    def test_reglas_de_asignacion(self):
        _, domicilio, _ = self.pedido(DOMICILIO)
        _, retiro, _ = self.pedido({'tipoEntrega': 'RETIRO_TIENDA'})
        self.assertSinPermiso(self.gql(ASIGNAR, {'id': domicilio, 'r': self.rep1_obj.pk}, self.rep1))
        self.assertIn('domicilio', self.error(self.gql(ASIGNAR, {'id': retiro, 'r': self.rep1_obj.pk}, self.vendedor)))
        self.assertIn('repartidor activo', self.error(self.gql(ASIGNAR, {'id': domicilio, 'r': self.vendedor_obj.pk}, self.vendedor)))
        asignada = self.ok(self.gql(ASIGNAR, {'id': domicilio, 'r': self.rep1_obj.pk}, self.vendedor), 'asignarRepartidor')
        self.assertEqual(asignada['repartidor']['nombreCompleto'], 'Rubén Uno')
        self.assertIsNotNone(asignada['fechaAsignacion'])

    def test_cada_repartidor_ve_solo_lo_suyo(self):
        _, domicilio, total = self.pedido(DOMICILIO)
        self.pedido({'tipoEntrega': 'RETIRO_TIENDA'})
        self.gql(ASIGNAR, {'id': domicilio, 'r': self.rep1_obj.pk}, self.vendedor)
        r = self.gql('{ entregas{ totalCount } misEntregas{ results{ montoACobrar metodoPago } } }', token=self.rep1)
        self.assertEqual(self.ok(r, 'entregas')['totalCount'], 1)
        self.assertEqual(r['data']['misEntregas']['results'], [{'montoACobrar': total, 'metodoPago': 'EFECTIVO'}])
        self.assertIsNone(self.ok(self.gql('query($id:ID!){ entrega(id:$id){ id } }', {'id': domicilio}, self.rep2), 'entrega'))
        self.assertEqual(self.ok(self.gql('{ entregas{ totalCount } }', token=self.vendedor), 'entregas')['totalCount'], 2)


class DomicilioTests(EntregasTestCase):
    def test_despacho_y_entrega_cobrando_en_efectivo(self):
        pedido, entrega, _ = self.pedido(DOMICILIO)
        self.gql(ASIGNAR, {'id': entrega, 'r': self.rep1_obj.pk}, self.vendedor)
        self.assertIn('No se puede pasar', self.error(self.gql(DESPACHAR, {'id': entrega}, self.rep1, {'f': png()})))
        self.gql(ESTADO, {'id': pedido, 'e': 'EN_PREPARACION'}, self.vendedor)
        self.assertEqual(self.error(self.gql(DESPACHAR, {'id': entrega}, self.rep2, {'f': png()})), 'Esta entrega no está asignada a ti.')
        despacho = self.ok(self.gql(DESPACHAR, {'id': entrega}, self.rep1, {'f': png('paquete.png')}), 'despacharEntrega')
        self.assertEqual(despacho['estado'], 'DESPACHADO')
        self.assertIn('/media/entregas/paquetes/', despacho['fotoPaqueteUrl'])
        self.assertEqual(NotaVenta.objects.get(pk=pedido).estado, 'ENVIADA')
        self.assertIn('despachado', self.error(self.gql(ASIGNAR, {'id': entrega, 'r': self.rep2_obj.pk}, self.vendedor)).lower())

        self.assertIn('evidencia', self.error(self.gql(CONFIRMAR, {'id': entrega, 'cobrar': True}, self.rep1)))
        self.assertIn('Registra el pago', self.error(self.gql(CONFIRMAR, {'id': entrega, 'cobrar': False}, self.rep1, {'ev': png()})))
        self.assertFalse(Entrega.objects.get(pk=entrega).evidencia_entrega)
        final = self.ok(self.gql(CONFIRMAR, {'id': entrega, 'cobrar': True}, self.rep1, {'ev': png('evidencia.png')}), 'confirmarEntrega')
        self.assertEqual((final['estado'], final['montoACobrar']), ('ENTREGADO', '0.00'))
        venta = NotaVenta.objects.get(pk=pedido)
        self.assertEqual((venta.estado, venta.estado_pago, venta.pagos.get().usuario), ('ENTREGADA', 'PAGADO', self.rep1_obj))

        seguimiento = self.seguimiento(pedido)
        pasos = seguimiento['seguimiento']
        self.assertEqual([p['clave'] for p in pasos], ['RECIBIDO', 'PAGO', 'PREPARACION', 'DESPACHADO', 'ENTREGADO'])
        self.assertTrue(all(p['completado'] for p in pasos))
        self.assertEqual((pasos[1]['titulo'], pasos[3]['titulo']), ('Pago al recibir', 'En camino'))
        self.assertEqual(seguimiento['repartidor']['nombreCompleto'], 'Rubén Uno')


class RetiroYDepartamentalTests(EntregasTestCase):
    def test_retiro_en_tienda(self):
        pedido, entrega, _ = self.pedido({'tipoEntrega': 'RETIRO_TIENDA'})
        self.gql(ESTADO, {'id': pedido, 'e': 'EN_PREPARACION'}, self.vendedor)
        pasos = self.seguimiento(pedido)['seguimiento']
        self.assertEqual([(p['clave'], p['completado']) for p in pasos][-2:], [('LISTO', True), ('ENTREGADO', False)])
        self.assertIsNotNone(self.gql(DESPACHAR, {'id': entrega}, self.vendedor).get('errors'))
        self.assertEqual(self.ok(self.gql(CONFIRMAR, {'id': entrega, 'cobrar': True}, self.vendedor), 'confirmarEntrega')['estado'], 'ENTREGADO')

    def test_envio_por_transportadora(self):
        departamental = envio_departamental('Tarija')
        pedido, entrega, _ = self.pedido(departamental, 'QR')
        pagos_services.registrar_pago_efectivo(self.vendedor_obj, venta_id=pedido)
        self.gql(ESTADO, {'id': pedido, 'e': 'EN_PREPARACION'}, self.vendedor)
        Group.objects.get(name='Vendedor').permissions.add(Permission.objects.get(codename='despachar_entrega'))
        self.assertIn('transportadora', self.error(self.gql(DESPACHAR, {'id': entrega}, self.vendedor)))
        despacho = self.ok(self.gql(DESPACHAR, {'id': entrega, 'e': 'Trans Copacabana', 'g': 'TC-55120'}, self.vendedor, {'c': pdf('guia.pdf')}), 'despacharEntrega')
        self.assertEqual(despacho['numeroGuia'], 'TC-55120')
        self.assertIsNotNone(despacho['comprobanteEnvioUrl'])
        self.assertEqual(self.seguimiento(pedido)['seguimiento'][3]['titulo'], 'Enviado por transportadora')
        r = self.gql('mutation($id:ID!){ actualizarEntrega(id:$id, datos:{observacion:"Llega el jueves"}){ observacion } }', {'id': entrega}, self.vendedor)
        self.assertEqual(self.ok(r, 'actualizarEntrega')['observacion'], 'Llega el jueves')
        self.assertEqual(self.ok(self.gql(CONFIRMAR, {'id': entrega, 'cobrar': False}, self.vendedor), 'confirmarEntrega')['estado'], 'ENTREGADO')
        r = self.gql('mutation($id:ID!){ actualizarEntrega(id:$id, datos:{observacion:"x"}){ id } }', {'id': entrega}, self.vendedor)
        self.assertIn('entregado', self.error(r).lower())

    def test_seguimiento_de_pedido_cancelado_y_listado_sin_n_mas_1(self):
        pedido, _, _ = self.pedido({'tipoEntrega': 'RETIRO_TIENDA'}, 'QR')
        self.gql('mutation($id:ID!){ cancelarMiPedido(id:$id){ estado } }', {'id': pedido}, self.ana)
        self.assertEqual([p['clave'] for p in self.seguimiento(pedido)['seguimiento']], ['RECIBIDO', 'CANCELADO'])
        self.pedido(DOMICILIO)
        self.pedido(DOMICILIO)
        with CaptureQueriesContext(connection) as consultas:
            r = self.gql('{ entregas{ results{ ventaId codigoVenta montoACobrar repartidor{ nombreCompleto } seguimiento{ clave } } } }', token=self.vendedor)
        self.assertLessEqual(len(consultas), 8)
        self.assertIn(pedido, [e['ventaId'] for e in self.ok(r, 'entregas')['results']])
