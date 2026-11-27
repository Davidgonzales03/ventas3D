import os

from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import connection
from django.test.utils import CaptureQueriesContext

from apps.catalogo.models import Categoria, Marca, Producto, UnidadMedida
from apps.core.testing import MEDIA_PRUEBAS, ApiTestCase, crear_producto, glb, png

CAMPOS = ('id codigo nombre slug precioVenta precioCompra estado imagenUrl stockTotal disponible '
          'especificaciones{nombre valor} categoria{nombre} marca{nombre logoUrl} imagenes{url orden} '
          'modelo3d{archivoUrl entorno activo pesoBytes}')
CREAR = 'mutation($d:ProductoInput!, $img:Upload){ crearProducto(datos:$d, imagen:$img){ %s } }' % CAMPOS
LISTAR = ('query($f:FiltroProducto, $o:OrdenProducto!, $pag:OffsetPaginationInput){ '
          'productos(filtro:$f, orden:$o, pagination:$pag){ totalCount results{ %s } } }' % CAMPOS)
MODELO3D = ('mutation($p:ID!, $glb:Upload, $d:Modelo3DInput){ guardarModelo3d(productoId:$p, archivoGlb:$glb, datos:$d)'
            '{ id archivoUrl entorno pesoBytes colorFondo } }')
GALERIA = 'mutation($p:ID!, $img:Upload!){ agregarImagenProducto(productoId:$p, imagen:$img, textoAlternativo:"Vista"){ id url orden } }'


def datos_producto(**cambios):
    datos = {
        'codigo': 'LAP-001', 'nombre': 'Laptop Gamer Aorus 15', 'precioVenta': '12500.00', 'precioCompra': '10000',
        'categoriaId': Categoria.objects.get(nombre='Laptops').pk, 'marcaId': Marca.objects.get(nombre='MSI').pk,
        'unidadMedidaId': UnidadMedida.objects.get(nombre='Unidad').pk, 'garantiaMeses': 12, 'destacado': True,
        'especificaciones': [{'nombre': 'Procesador', 'valor': 'Intel i7'}, {'nombre': 'RAM', 'valor': '16 GB'},
                             {'nombre': 'GPU', 'valor': 'RTX 4060'}],
    }
    datos.update(cambios)
    return datos


class CatalogosBaseTests(ApiTestCase):
    def setUp(self):
        _, self.almacenero = self.crear_personal('alma', 'Almacenero')

    def test_publico_ve_categorias_y_marcas_activas(self):
        r = self.gql('{ categorias { nombre cantidadProductos } marcas { nombre } }')
        self.assertEqual(len(self.ok(r, 'categorias')), 8)
        self.assertEqual(len(r['data']['marcas']), 15)
        self.assertSinPermiso(self.gql('{ categorias(incluirInactivas:true){ nombre } }'))

    def test_marcas_cuentan_solo_productos_activos_sin_n_mas_1(self):
        marca = Marca.objects.first()
        crear_producto('CNT-1')
        crear_producto('CNT-2', estado=Producto.Estado.INACTIVO)
        with CaptureQueriesContext(connection) as consultas:
            r = self.gql('{ marcas { id cantidadProductos } }')
        conteos = {m['id']: m['cantidadProductos'] for m in self.ok(r, 'marcas')}
        self.assertEqual(conteos[str(marca.pk)], 1)
        self.assertLessEqual(len(consultas), 2)

    def test_crear_categoria_con_slug_y_sin_duplicados(self):
        categoria = self.ok(self.gql('mutation{ crearCategoria(datos:{nombre:"Tablets y Más"}){ slug activo } }', token=self.almacenero), 'crearCategoria')
        self.assertEqual(categoria, {'slug': 'tablets-y-mas', 'activo': True})
        self.assertIn('Ya existe', self.error(self.gql('mutation{ crearCategoria(datos:{nombre:"Tablets y Más"}){ id } }', token=self.almacenero)))

    def test_crear_marca_con_logo(self):
        r = self.gql('mutation($logo:Upload){ crearMarca(datos:{nombre:"Gigabyte", origen:"Taiwán"}, logo:$logo){ logoUrl } }',
                     token=self.almacenero, archivos={'logo': png()})
        self.assertTrue(self.ok(r, 'crearMarca')['logoUrl'].startswith('http://testserver/media/marcas/'))

    def test_crud_unidad_de_medida(self):
        unidad = self.ok(self.gql('mutation{ crearUnidadMedida(datos:{nombre:"Kit", abreviatura:"kit"}){ id } }', token=self.almacenero), 'crearUnidadMedida')
        r = self.gql('mutation($id:ID!){ actualizarUnidadMedida(id:$id, datos:{activo:false}){ activo } }', {'id': unidad['id']}, self.almacenero)
        self.assertFalse(self.ok(r, 'actualizarUnidadMedida')['activo'])

    def test_vendedor_no_gestiona_catalogo(self):
        _, vendedor = self.crear_personal('vera', 'Vendedor')
        self.assertSinPermiso(self.gql('mutation{ crearCategoria(datos:{nombre:"X"}){ id } }', token=vendedor))


class ProductoTests(ApiTestCase):
    def setUp(self):
        _, self.almacenero = self.crear_personal('alma', 'Almacenero')

    def crear(self, token=None, archivos=None, **cambios):
        return self.gql(CREAR, {'d': datos_producto(**cambios)}, token or self.almacenero, archivos)

    def test_crear_producto_con_imagen(self):
        producto = self.ok(self.crear(archivos={'img': png()}), 'crearProducto')
        self.assertEqual(producto['slug'], 'laptop-gamer-aorus-15')
        self.assertTrue(producto['imagenUrl'].startswith('http://testserver/media/productos/imagenes/'))
        self.assertEqual([e['nombre'] for e in producto['especificaciones']], ['Procesador', 'RAM', 'GPU'])
        self.assertEqual((producto['stockTotal'], producto['disponible']), (0, False))

    def test_validaciones(self):
        self.ok(self.crear(), 'crearProducto')
        self.assertIn('Código', self.error(self.crear(nombre='Otra')))
        self.assertIn('menor', self.error(self.crear(codigo='LAP-002', precioVenta='50')))
        self.assertIn('nombre y valor', self.error(self.crear(codigo='LAP-003', especificaciones=[{'nombre': 'RAM', 'valor': ''}])))

    def test_vendedor_no_crea_productos(self):
        _, vendedor = self.crear_personal('vera', 'Vendedor')
        self.assertSinPermiso(self.crear(token=vendedor))

    def test_actualizacion_parcial(self):
        producto = self.ok(self.crear(), 'crearProducto')
        r = self.gql('mutation($id:ID!){ actualizarProducto(id:$id, datos:{descripcion:"Nueva"}){ nombre precioVenta } }', {'id': producto['id']}, self.almacenero)
        self.assertEqual(self.ok(r, 'actualizarProducto'), {'nombre': 'Laptop Gamer Aorus 15', 'precioVenta': '12500.00'})


class ArchivosProductoTests(ApiTestCase):
    def setUp(self):
        _, self.almacenero = self.crear_personal('alma', 'Almacenero')
        self.producto = self.crear_producto('LAP-1', 'Laptop', 5000)

    def test_modelo3d_exige_glb_valido(self):
        p = {'p': self.producto.pk}
        self.assertIn('.glb', self.error(self.gql(MODELO3D, p, self.almacenero)))
        self.assertEqual(self.error(self.gql(MODELO3D, p, self.almacenero, {'glb': glb(valido=False)})), 'El archivo no es un modelo GLB válido.')
        self.assertIsNotNone(self.gql(MODELO3D, p, self.almacenero, {'glb': SimpleUploadedFile('virus.exe', b'glTFxxxx')}).get('errors'))

    def test_subir_y_configurar_modelo3d(self):
        datos = {'p': self.producto.pk, 'd': {'entorno': 'CITY', 'colorFondo': '#101820', 'autor': 'Autor CC', 'licencia': 'CC BY 4.0'}}
        modelo = self.ok(self.gql(MODELO3D, datos, self.almacenero, {'glb': glb()}), 'guardarModelo3d')
        self.assertTrue(modelo['archivoUrl'].endswith('.glb'))
        self.assertEqual((modelo['entorno'], modelo['pesoBytes']), ('CITY', 12))
        r = self.gql(MODELO3D, {'p': self.producto.pk, 'd': {'colorFondo': 'rojo'}}, self.almacenero)
        self.assertIn('hexadecimal', self.error(r))

    def test_reemplazar_glb_borra_el_anterior(self):
        self.ok(self.gql(MODELO3D, {'p': self.producto.pk}, self.almacenero, {'glb': glb('v1.glb')}), 'guardarModelo3d')
        anterior = self.producto.modelo3d.archivo_glb.path
        with self.captureOnCommitCallbacks(execute=True):
            self.ok(self.gql(MODELO3D, {'p': self.producto.pk}, self.almacenero, {'glb': glb('v2.glb')}), 'guardarModelo3d')
        self.assertFalse(os.path.exists(anterior))

    def test_galeria(self):
        imagen = self.ok(self.gql(GALERIA, {'p': self.producto.pk}, self.almacenero, {'img': png()}), 'agregarImagenProducto')
        self.assertEqual(imagen['orden'], 0)
        r = self.gql(GALERIA, {'p': self.producto.pk}, self.almacenero, {'img': SimpleUploadedFile('falsa.png', b'no es imagen')})
        self.assertEqual(self.error(r), 'La imagen no es un archivo de imagen válido.')


class VistaPublicaTests(ApiTestCase):
    def setUp(self):
        _, self.almacenero = self.crear_personal('alma', 'Almacenero')
        laptops = Categoria.objects.get(nombre='Laptops')
        self.laptop = self.crear_producto('LAP-1', 'Laptop Gamer Aorus', 12500, precio_compra=10000, destacado=True, categoria=laptops)
        self.monitor = self.crear_producto('MON-1', 'Monitor 27', 2500, categoria=laptops)
        self.preventa = self.crear_producto('PRE-1', 'GPU RTX 6090', 20000, es_preventa=True, categoria=laptops)
        self.dar_stock(self.laptop, 5)
        self.gql(MODELO3D, {'p': self.laptop.pk}, self.almacenero, {'glb': glb()})

    def listar(self, token=None, **variables):
        variables.setdefault('o', 'RECIENTES')
        return self.ok(self.gql(LISTAR, variables, token), 'productos')

    def test_orden_y_datos_publicos(self):
        res = self.listar(o='PRECIO_MAYOR')
        self.assertEqual([p['codigo'] for p in res['results']], ['PRE-1', 'LAP-1', 'MON-1'])
        laptop = res['results'][1]
        self.assertIsNone(laptop['precioCompra'], 'El público no debe ver el costo')
        self.assertEqual((laptop['stockTotal'], laptop['disponible']), (5, True))
        self.assertTrue(res['results'][0]['disponible'], 'La preventa se muestra disponible sin stock')

    def test_personal_ve_precio_de_compra(self):
        _, vendedor = self.crear_personal('vera', 'Vendedor')
        laptop = next(p for p in self.listar(vendedor)['results'] if p['codigo'] == 'LAP-1')
        self.assertEqual(laptop['precioCompra'], '10000.00')

    def test_filtros(self):
        self.assertEqual(self.listar(f={'busqueda': 'aorus'})['totalCount'], 1)
        self.assertEqual(self.listar(f={'conModelo3d': True})['totalCount'], 1)
        self.assertEqual(self.listar(f={'soloDisponibles': True})['totalCount'], 2)
        self.assertEqual(self.listar(f={'precioMin': '2000', 'precioMax': '13000'})['totalCount'], 2)

    def test_paginacion_y_detalle_por_slug(self):
        pagina = self.listar(o='NOMBRE', pag={'offset': 1, 'limit': 1})
        self.assertEqual((pagina['totalCount'], len(pagina['results'])), (3, 1))
        r = self.gql('query($s:String){ producto(slug:$s){ nombre } }', {'s': 'laptop-gamer-aorus'})
        self.assertEqual(self.ok(r, 'producto')['nombre'], 'Laptop Gamer Aorus')

    def test_estados_ocultan_productos(self):
        Producto.objects.filter(pk=self.monitor.pk).update(estado='INACTIVO')
        self.assertEqual(self.listar()['totalCount'], 2)
        _, vendedor = self.crear_personal('vera', 'Vendedor')
        r = self.gql('{ productos(incluirInactivos:true){ totalCount } }', token=vendedor)
        self.assertEqual(self.ok(r, 'productos')['totalCount'], 3)
        self.assertIsNotNone(self.gql('{ productos(incluirInactivos:true){ totalCount } }').get('errors'))
        Categoria.objects.filter(nombre='Laptops').update(activo=False)
        self.assertEqual(self.listar()['totalCount'], 0)

    def test_modelo3d_inactivo_oculto_al_publico(self):
        self.laptop.modelo3d.activo = False
        self.laptop.modelo3d.save()
        r = self.gql('query($id:ID!){ producto(id:$id){ modelo3d{ id } } }', {'id': self.laptop.pk})
        self.assertIsNone(self.ok(r, 'producto')['modelo3d'])

    def test_listado_sin_n_mas_1(self):
        with CaptureQueriesContext(connection) as consultas:
            self.listar(o='NOMBRE')
        self.assertLessEqual(len(consultas), 5, [q['sql'][:120] for q in consultas])


class EliminarTests(ApiTestCase):
    def setUp(self):
        _, self.admin = self.crear_admin()

    def test_no_elimina_lo_que_esta_en_uso(self):
        producto = self.crear_producto('LAP-1', 'Laptop', 5000)
        self.dar_stock(producto, 1)
        r = self.gql('mutation($id:ID!){ eliminarMarca(id:$id) }', {'id': producto.marca_id}, self.admin)
        self.assertIn('desactivar', self.error(r))
        self.assertIn('desactivar', self.error(self.gql('mutation($id:ID!){ eliminarProducto(id:$id) }', {'id': producto.pk}, self.admin)))

    def test_almacenero_no_elimina(self):
        _, almacenero = self.crear_personal('alma', 'Almacenero')
        producto = self.crear_producto('LAP-1')
        self.assertSinPermiso(self.gql('mutation($id:ID!){ eliminarProducto(id:$id) }', {'id': producto.pk}, almacenero))

    def test_eliminar_producto_borra_sus_archivos(self):
        producto = self.ok(self.gql(CREAR, {'d': datos_producto()}, self.admin, {'img': png()}), 'crearProducto')
        ruta = Producto.objects.get(pk=producto['id']).imagen.path
        self.assertTrue(os.path.exists(ruta))
        with self.captureOnCommitCallbacks(execute=True):
            self.assertTrue(self.ok(self.gql('mutation($id:ID!){ eliminarProducto(id:$id) }', {'id': producto['id']}, self.admin), 'eliminarProducto'))
        self.assertFalse(os.path.exists(ruta))
        self.assertTrue(ruta.startswith(MEDIA_PRUEBAS))
