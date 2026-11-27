from decimal import Decimal

from apps.compras.models import Proveedor
from apps.core.testing import ApiTestCase
from apps.inventario.models import Almacen, ControlProducto

CREAR = ('mutation($d:CompraInput!){ crearCompra(datos:$d){ id codigo total estado totalUnidades '
         'detalles{ cantidad precioUnitario subtotal } } }')
ANULAR = 'mutation($id:ID!,$m:String!){ anularCompra(id:$id, motivo:$m){ estado motivoAnulacion anuladoPor{ nombreCompleto } } }'


class ProveedorTests(ApiTestCase):
    def setUp(self):
        _, self.almacenero = self.crear_personal('alma', 'Almacenero')

    def crear(self, **datos):
        return self.gql('mutation($d:ProveedorInput!){ crearProveedor(datos:$d){ id activo } }', {'d': {'empresa': 'TecnoBol', **datos}}, self.almacenero)

    def test_crear_y_validar(self):
        self.ok(self.crear(nit='1020304050', correo='ventas@tecnobol.bo'), 'crearProveedor')
        self.assertEqual(self.error(self.crear(empresa='Otra', nit='1020304050')), 'NIT: Ya existe Proveedor con este NIT.')
        self.ok(self.crear(empresa='Sin NIT 1', nit=''), 'crearProveedor')
        self.ok(self.crear(empresa='Sin NIT 2'), 'crearProveedor')
        self.assertIn('correo', self.error(self.crear(empresa='Mal', correo='no-es-correo')).lower())

    def test_busqueda_y_permisos(self):
        self.crear(nit='1020304050')
        r = self.gql('{ proveedores(busqueda:"tecno"){ empresa cantidadCompras } }', token=self.almacenero)
        self.assertEqual(self.ok(r, 'proveedores'), [{'empresa': 'TecnoBol', 'cantidadCompras': 0}])
        _, vendedor = self.crear_personal('vera', 'Vendedor')
        self.assertSinPermiso(self.gql('mutation{ crearProveedor(datos:{empresa:"X"}){ id } }', token=vendedor))


class CompraTests(ApiTestCase):
    def setUp(self):
        _, self.almacenero = self.crear_personal('alma', 'Almacenero')
        _, self.admin = self.crear_admin()
        self.proveedor = Proveedor.objects.create(empresa='Importadora TecnoBol')
        self.norte = Almacen.objects.create(nombre='Almacén Norte', ubicacion='8vo anillo')
        self.laptop = self.crear_producto('CMP-1', 'Laptop', 8000, precio_compra=6000)
        self.ssd = self.crear_producto('CMP-2', 'SSD 1TB', 600)

    def comprar(self, *lineas, **extra):
        detalles = [{'productoId': p.pk, 'almacenId': a.pk, 'cantidad': c, 'precioUnitario': precio} for p, a, c, precio in lineas]
        return self.gql(CREAR, {'d': {'proveedorId': extra.pop('proveedor', self.proveedor.pk), 'detalles': detalles, **extra}}, self.almacenero)

    def compra_base(self):
        return self.ok(self.comprar((self.laptop, self.tienda, 3, '6200.00'), (self.laptop, self.tienda, 2, '6200.00'),
                                    (self.ssd, self.norte, 10, '450.50'), observacion='Factura 5541'), 'crearCompra')

    def test_compra_suma_stock_y_calcula_total(self):
        compra = self.compra_base()
        self.assertEqual(compra['total'], '35505.00')
        self.assertEqual((len(compra['detalles']), compra['totalUnidades']), (2, 15))
        self.assertEqual(compra['codigo'], f"C-{int(compra['id']):06d}")
        self.assertEqual((self.stock(self.laptop), self.stock(self.ssd, self.norte)), (5, 10))
        self.laptop.refresh_from_db()
        self.assertEqual(self.laptop.precio_compra, Decimal('6200.00'))

    def test_opcion_de_no_actualizar_el_costo(self):
        self.ok(self.comprar((self.laptop, self.tienda, 1, '9999'), actualizarPrecioCompra=False), 'crearCompra')
        self.laptop.refresh_from_db()
        self.assertEqual(self.laptop.precio_compra, Decimal('6000.00'))

    def test_validaciones(self):
        self.assertIn('precios distintos', self.error(self.comprar((self.laptop, self.tienda, 1, '100'), (self.laptop, self.tienda, 1, '200'))))
        self.assertIn('negativo', self.error(self.comprar((self.laptop, self.tienda, 1, '-5'))))
        self.assertEqual(self.error(self.comprar((self.laptop, self.tienda, 1, '1'), proveedor=999999)), 'El proveedor no existe.')
        Proveedor.objects.filter(pk=self.proveedor.pk).update(activo=False)
        self.assertIn('inactivo', self.error(self.comprar((self.laptop, self.tienda, 1, '1'))))

    def test_compra_invalida_no_toca_el_stock(self):
        detalles = [{'productoId': self.laptop.pk, 'almacenId': self.tienda.pk, 'cantidad': 1, 'precioUnitario': '1'},
                    {'productoId': 999999, 'almacenId': self.tienda.pk, 'cantidad': 1, 'precioUnitario': '1'}]
        r = self.gql(CREAR, {'d': {'proveedorId': self.proveedor.pk, 'detalles': detalles}}, self.almacenero)
        self.assertEqual(self.error(r), 'El producto no existe.')
        self.assertIsNone(self.stock(self.laptop))

    def test_consultas_y_permisos(self):
        self.compra_base()
        _, vendedor = self.crear_personal('vera', 'Vendedor')
        self.assertSinPermiso(self.gql('{ compras{ totalCount } }', token=vendedor))
        r = self.gql('query($p:ID!,$x:ID!){ compras(filtro:{proveedorId:$p, productoId:$x}){ totalCount } }', {'p': self.proveedor.pk, 'x': self.ssd.pk}, self.almacenero)
        self.assertEqual(self.ok(r, 'compras')['totalCount'], 1)

    def test_anular_compra(self):
        compra = self.compra_base()
        self.assertSinPermiso(self.gql(ANULAR, {'id': compra['id'], 'm': 'x'}, self.almacenero))
        ControlProducto.objects.filter(producto=self.ssd).update(stock_actual=4)  # simula que salieron 6
        self.assertIn('ya salió', self.error(self.gql(ANULAR, {'id': compra['id'], 'm': 'Proveedor equivocado'}, self.admin)))
        self.assertEqual(self.stock(self.laptop), 5)
        ControlProducto.objects.filter(producto=self.ssd).update(stock_actual=10)
        anulada = self.ok(self.gql(ANULAR, {'id': compra['id'], 'm': 'Proveedor equivocado'}, self.admin), 'anularCompra')
        self.assertEqual(anulada['estado'], 'ANULADO')
        self.assertEqual((self.stock(self.laptop), self.stock(self.ssd, self.norte)), (0, 0))
        r = self.gql('mutation($id:ID!){ actualizarCompra(id:$id, observacion:"x"){ id } }', {'id': compra['id']}, self.almacenero)
        self.assertIn('anulada', self.error(r))
        r = self.gql('{ proveedores{ cantidadCompras } }', token=self.almacenero)
        self.assertEqual(self.ok(r, 'proveedores'), [{'cantidadCompras': 0}])

    def test_no_se_elimina_proveedor_con_compras(self):
        self.compra_base()
        self.assertIn('desactivar', self.error(self.gql('mutation($id:ID!){ eliminarProveedor(id:$id) }', {'id': self.proveedor.pk}, self.admin)))
        vacio = Proveedor.objects.create(empresa='Temporal')
        self.assertTrue(self.ok(self.gql('mutation($id:ID!){ eliminarProveedor(id:$id) }', {'id': vacio.pk}, self.admin), 'eliminarProveedor'))
