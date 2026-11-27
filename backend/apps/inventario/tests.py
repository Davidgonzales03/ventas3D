import threading

from apps.core.errors import ErrorNegocio
from apps.core.testing import ApiTestCase, ConcurrenciaTestCase
from apps.inventario import services
from apps.inventario.models import Almacen, ControlProducto, Egreso
from apps.usuarios.models import Usuario

INGRESO = ('mutation($d:MovimientoInput!){ crearIngreso(datos:$d){ id estado totalUnidades usuario{ nombreCompleto } '
           'detalles{ cantidad control{ stockActual almacen{ nombre } } } } }')
EGRESO = 'mutation($d:MovimientoInput!){ crearEgreso(datos:$d){ id estado totalUnidades } }'
ANULAR_EGRESO = 'mutation($id:ID!,$m:String!){ anularEgreso(id:$id, motivo:$m){ estado motivoAnulacion anuladoPor{ nombreCompleto } } }'


def linea(producto, almacen, cantidad):
    return {'productoId': producto.pk, 'almacenId': almacen.pk if hasattr(almacen, 'pk') else almacen, 'cantidad': cantidad}


class AlmacenTests(ApiTestCase):
    def setUp(self):
        _, self.almacenero = self.crear_personal('alma', 'Almacenero')
        _, self.admin = self.crear_admin()

    def crear(self, **datos):
        datos = {'nombre': 'Almacén Norte', 'ubicacion': '8vo anillo', **datos}
        return self.gql('mutation($d:AlmacenInput!){ crearAlmacen(datos:$d){ id esTienda } }', {'d': datos}, self.almacenero)

    def test_crear_almacen_y_validar_coordenadas(self):
        self.ok(self.crear(latitud='-17.73', longitud='-63.17'), 'crearAlmacen')
        self.assertIn('Latitud', self.error(self.crear(nombre='Malo', latitud='200')))

    def test_una_sola_tienda_principal(self):
        norte = self.ok(self.crear(), 'crearAlmacen')
        r = self.gql('mutation($id:ID!){ actualizarAlmacen(id:$id, datos:{esTienda:true}){ esTienda } }', {'id': norte['id']}, self.almacenero)
        self.assertTrue(self.ok(r, 'actualizarAlmacen')['esTienda'])
        self.assertEqual(Almacen.objects.filter(es_tienda=True).count(), 1)
        r = self.gql('mutation($id:ID!){ actualizarAlmacen(id:$id, datos:{esTienda:false}){ esTienda } }', {'id': norte['id']}, self.almacenero)
        self.assertIn('otro almacén', self.error(r))

    def test_eliminar(self):
        self.assertEqual(self.error(self.gql('mutation($id:ID!){ eliminarAlmacen(id:$id) }', {'id': self.tienda.pk}, self.admin)), 'No se puede eliminar la tienda principal.')
        norte = Almacen.objects.create(nombre='Norte', ubicacion='x')
        self.dar_stock(self.crear_producto('P1'), 0, norte)
        self.assertIn('desactivar', self.error(self.gql('mutation($id:ID!){ eliminarAlmacen(id:$id) }', {'id': norte.pk}, self.admin)))
        vacio = Almacen.objects.create(nombre='Temporal', ubicacion='x')
        self.assertTrue(self.ok(self.gql('mutation($id:ID!){ eliminarAlmacen(id:$id) }', {'id': vacio.pk}, self.admin), 'eliminarAlmacen'))


class MovimientosTests(ApiTestCase):
    def setUp(self):
        _, self.almacenero = self.crear_personal('alma', 'Almacenero', 'Alma Cenera')
        _, self.admin = self.crear_admin()
        self.norte = Almacen.objects.create(nombre='Almacén Norte', ubicacion='8vo anillo')
        self.mouse = self.crear_producto('INV-1', 'Mouse Gamer')
        self.teclado = self.crear_producto('INV-2', 'Teclado Mecánico')

    def ingresar(self, *lineas, **extra):
        return self.gql(INGRESO, {'d': {'motivo': 'Inventario inicial', 'detalles': list(lineas), **extra}}, self.almacenero)

    def egresar(self, *lineas):
        return self.gql(EGRESO, {'d': {'motivo': 'Producto dañado', 'detalles': list(lineas)}}, self.almacenero)

    def test_ingreso_suma_stock_y_une_lineas_repetidas(self):
        ingreso = self.ok(self.ingresar(linea(self.mouse, self.tienda, 10), linea(self.mouse, self.tienda, 5),
                                        linea(self.mouse, self.norte, 4), linea(self.teclado, self.tienda, 3)), 'crearIngreso')
        self.assertEqual((len(ingreso['detalles']), ingreso['totalUnidades']), (3, 22))
        self.assertEqual(ingreso['usuario']['nombreCompleto'], 'Alma Cenera')
        self.assertEqual((self.stock(self.mouse), self.stock(self.mouse, self.norte), self.stock(self.teclado)), (15, 4, 3))

    def test_validaciones_de_ingreso(self):
        self.assertEqual(self.error(self.ingresar(linea(self.mouse, self.tienda, 0))), 'Las cantidades deben ser mayores a cero.')
        self.assertEqual(self.error(self.ingresar()), 'Debes agregar al menos un producto.')
        self.assertIn('futura', self.error(self.ingresar(linea(self.mouse, self.tienda, 1), fecha='2099-01-01T10:00:00-04:00')))
        Almacen.objects.filter(pk=self.norte.pk).update(activo=False)
        self.assertIn('inactivo', self.error(self.ingresar(linea(self.mouse, self.norte, 1))))

    def test_almacen_inactivo_no_cuenta_en_la_tienda(self):
        self.ingresar(linea(self.mouse, self.tienda, 15), linea(self.mouse, self.norte, 4))
        Almacen.objects.filter(pk=self.norte.pk).update(activo=False)
        r = self.gql('query($p:ID!){ producto(id:$p){ stockTotal } }', {'p': self.mouse.pk})
        self.assertEqual(self.ok(r, 'producto')['stockTotal'], 15)

    def test_egreso_es_atomico(self):
        self.ingresar(linea(self.mouse, self.tienda, 15), linea(self.teclado, self.tienda, 3))
        self.ok(self.egresar(linea(self.mouse, self.tienda, 2)), 'crearEgreso')
        self.assertEqual(self.stock(self.mouse), 13)
        mensaje = self.error(self.egresar(linea(self.mouse, self.tienda, 1), linea(self.teclado, self.tienda, 99)))
        self.assertEqual(mensaje, 'Stock insuficiente de "Teclado Mecánico" en Tienda Central: disponible 3, solicitado 99.')
        self.assertEqual((self.stock(self.mouse), self.stock(self.teclado)), (13, 3))
        self.assertIn('no está registrado', self.error(self.egresar(linea(self.teclado, self.norte, 1))))

    def test_anular_egreso(self):
        self.ingresar(linea(self.mouse, self.tienda, 15))
        egreso = self.ok(self.egresar(linea(self.mouse, self.tienda, 2)), 'crearEgreso')
        self.assertSinPermiso(self.gql(ANULAR_EGRESO, {'id': egreso['id'], 'm': 'Error'}, self.almacenero))
        self.assertIn('motivo', self.error(self.gql(ANULAR_EGRESO, {'id': egreso['id'], 'm': ''}, self.admin)))
        anulado = self.ok(self.gql(ANULAR_EGRESO, {'id': egreso['id'], 'm': 'Error de digitación'}, self.admin), 'anularEgreso')
        self.assertEqual((anulado['estado'], anulado['anuladoPor']['nombreCompleto']), ('ANULADO', 'Admin Prueba'))
        self.assertEqual(self.stock(self.mouse), 15)
        self.assertEqual(self.error(self.gql(ANULAR_EGRESO, {'id': egreso['id'], 'm': 'otra'}, self.admin)), 'El documento ya está anulado.')
        r = self.gql('mutation($id:ID!){ actualizarEgreso(id:$id, datos:{motivo:"x"}){ id } }', {'id': egreso['id']}, self.almacenero)
        self.assertIn('anulado', self.error(r))

    def test_no_se_anula_ingreso_cuyo_stock_ya_salio(self):
        ingreso = self.ok(self.ingresar(linea(self.teclado, self.tienda, 3)), 'crearIngreso')
        self.egresar(linea(self.teclado, self.tienda, 3))
        r = self.gql('mutation($id:ID!){ anularIngreso(id:$id, motivo:"Error"){ estado } }', {'id': ingreso['id']}, self.admin)
        self.assertIn('ya salió', self.error(r))
        self.assertEqual(self.stock(self.teclado), 0)

    def test_editar_observacion(self):
        ingreso = self.ok(self.ingresar(linea(self.mouse, self.tienda, 1)), 'crearIngreso')
        r = self.gql('mutation($id:ID!){ actualizarIngreso(id:$id, datos:{observacion:"Factura 123"}){ observacion } }', {'id': ingreso['id']}, self.almacenero)
        self.assertEqual(self.ok(r, 'actualizarIngreso')['observacion'], 'Factura 123')

    def test_consultas_de_stock_y_movimientos(self):
        self.ingresar(linea(self.mouse, self.tienda, 15), linea(self.teclado, self.tienda, 3))
        ControlProducto.objects.filter(producto=self.mouse).update(stock_minimo=20)
        r = self.gql('{ stock(filtro:{soloStockBajo:true}){ totalCount results{ producto{ codigo } stockBajo } } cantidadAlertasStock }', token=self.almacenero)
        self.assertEqual(self.ok(r, 'stock')['results'], [{'producto': {'codigo': 'INV-1'}, 'stockBajo': True}])
        self.assertEqual(r['data']['cantidadAlertasStock'], 1)
        r = self.gql('query($p:ID!){ ingresos(filtro:{productoId:$p}){ totalCount } }', {'p': self.teclado.pk}, self.almacenero)
        self.assertEqual(self.ok(r, 'ingresos')['totalCount'], 1)
        self.assertSinPermiso(self.gql('{ ingresos { totalCount } }'))

    def test_quitar_producto_del_almacen_solo_sin_stock(self):
        self.ingresar(linea(self.mouse, self.tienda, 1))
        control = ControlProducto.objects.get(producto=self.mouse)
        r = self.gql('mutation($id:ID!){ eliminarControlProducto(id:$id) }', {'id': control.pk}, self.admin)
        self.assertIn('stock es 0', self.error(r))


class ConcurrenciaInventarioTests(ConcurrenciaTestCase):
    def test_dos_egresos_simultaneos_no_dejan_stock_negativo(self):
        usuario = Usuario.objects.create_user('conc', 'conc@p.bo', 'x', nombre_completo='Conc', is_staff=True)
        producto = self.crear_producto('CONC-1')
        self.dar_stock(producto, 5)
        barrera, resultados = threading.Barrier(2), []

        def egreso():
            from django.db import connection
            try:
                barrera.wait()
                services.crear_egreso(usuario, {'motivo': 'conc', 'detalles': [{'producto_id': producto.pk, 'almacen_id': self.tienda.pk, 'cantidad': 3}]})
                resultados.append('ok')
            except ErrorNegocio:
                resultados.append('rechazado')
            finally:
                connection.close()

        hilos = [threading.Thread(target=egreso) for _ in range(2)]
        for hilo in hilos:
            hilo.start()
        for hilo in hilos:
            hilo.join()
        self.assertEqual(sorted(resultados), ['ok', 'rechazado'])
        self.assertEqual(self.stock(producto), 2)
        self.assertEqual(Egreso.objects.count(), 1)
