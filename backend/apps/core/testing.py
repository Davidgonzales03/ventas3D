"""Utilidades para las pruebas de la API GraphQL (se usan desde apps/*/tests.py)."""

import io
import json
import shutil
import struct
import tempfile
from decimal import Decimal

from django.contrib.auth.models import Group
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import TestCase, TransactionTestCase, override_settings
from PIL import Image

from apps.catalogo.models import Categoria, Marca, Producto, UnidadMedida
from apps.core.graphql import MENSAJE_SIN_PERMISO
from apps.inventario.models import Almacen, ControlProducto
from apps.usuarios.models import Usuario

CLAVE = 'ClaveSegura#2026'
TIENDA_LAT, TIENDA_LNG = Decimal('-17.783300'), Decimal('-63.182100')
MEDIA_PRUEBAS = tempfile.mkdtemp(prefix='venta3d_media_pruebas_')

LOGIN = 'mutation($i:String!,$p:String!){ login(identificador:$i,password:$p){ access refresh } }'
REGISTRO = 'mutation($d:RegistroClienteInput!){ registrarCliente(datos:$d){ access usuario{ id } } }'


# ---------------------------------------------------------------- Archivos de prueba

def png(nombre='imagen.png', color=(200, 30, 30)):
    buffer = io.BytesIO()
    Image.new('RGB', (40, 40), color).save(buffer, 'PNG')
    return SimpleUploadedFile(nombre, buffer.getvalue(), content_type='image/png')


def pdf(nombre='documento.pdf', valido=True):
    contenido = (b'%PDF-1.4\n' if valido else b'no es pdf') + b'contenido'
    return SimpleUploadedFile(nombre, contenido, content_type='application/pdf')


def glb(nombre='modelo.glb', valido=True):
    contenido = (b'glTF' if valido else b'NOPE') + struct.pack('<II', 2, 12)
    return SimpleUploadedFile(nombre, contenido, content_type='model/gltf-binary')


# ---------------------------------------------------------------- Fábricas

def tienda():
    return Almacen.objects.get(es_tienda=True)


def crear_producto(codigo, nombre='Producto', precio=100, **extra):
    return Producto.objects.create(
        codigo=codigo, nombre=nombre, precio_venta=precio, categoria=extra.pop('categoria', Categoria.objects.first()),
        marca=Marca.objects.first(), unidad_medida=UnidadMedida.objects.first(), **extra,
    )


def envio_departamental(ciudad='Cochabamba', flota='Trans Copacabana S.A.', ci='7654321'):
    """EnvioInput para mandar un pedido a la terminal de buses de otra ciudad (datos del seed inicial)."""
    from apps.ventas.models import Flota, TerminalBuses

    return {
        'tipoEntrega': 'ENVIO_DEPARTAMENTAL',
        'terminalId': str(TerminalBuses.objects.get(ciudad=ciudad).pk),
        'flotaId': str(Flota.objects.get(nombre=flota).pk),
        'ciReceptor': ci,
    }


# ---------------------------------------------------------------- Cliente GraphQL

class ApiMixin:
    def gql(self, query, variables=None, token=None, archivos=None):
        """Ejecuta una operación. `archivos` = {variable: archivo} usa el GraphQL multipart request spec."""
        cabeceras = {'HTTP_AUTHORIZATION': f'Bearer {token}'} if token else {}
        if archivos:
            variables = dict(variables or {})
            mapa, datos = {}, {}
            for i, (variable, archivo) in enumerate(archivos.items()):
                variables[variable] = None
                mapa[str(i)] = [f'variables.{variable}']
                datos[str(i)] = archivo
            datos['operations'] = json.dumps({'query': query, 'variables': variables}, default=str)
            datos['map'] = json.dumps(mapa)
            return self.client.post('/graphql/', datos, **cabeceras).json()
        cuerpo = json.dumps({'query': query, 'variables': variables or {}}, default=str)
        return self.client.post('/graphql/', cuerpo, content_type='application/json', **cabeceras).json()

    def ok(self, respuesta, campo):
        """Devuelve data[campo] y falla mostrando el error si la operación no tuvo éxito."""
        self.assertIsNone(respuesta.get('errors'), respuesta.get('errors'))
        return respuesta['data'][campo]

    def error(self, respuesta):
        self.assertTrue(respuesta.get('errors'), f'Se esperaba un error y la respuesta fue: {respuesta}')
        return respuesta['errors'][0]['message']

    def assertError(self, respuesta, contiene):
        self.assertIn(contiene, self.error(respuesta))

    def assertSinPermiso(self, respuesta):
        self.assertEqual(self.error(respuesta), MENSAJE_SIN_PERMISO)

    def login(self, identificador, password=CLAVE):
        return self.ok(self.gql(LOGIN, {'i': identificador, 'p': password}), 'login')['access']

    def crear_admin(self, username='admin_prueba'):
        usuario = Usuario.objects.create_superuser(username, f'{username}@prueba.bo', CLAVE, nombre_completo='Admin Prueba')
        return usuario, self.login(username)

    def crear_personal(self, username, rol, nombre_completo=None):
        usuario = Usuario.objects.create_user(
            username, f'{username}@prueba.bo', CLAVE, nombre_completo=nombre_completo or username.capitalize(), is_staff=True
        )
        usuario.groups.add(Group.objects.get(name=rol))
        return usuario, self.login(username)

    def registrar_cliente(self, correo, nombre='Ana', apellido='Rojas', celular='70011122'):
        datos = {'nombre': nombre, 'apellido': apellido, 'correo': correo, 'password': 'MiClave#2026', 'celular': celular}
        return self.ok(self.gql(REGISTRO, {'d': datos}), 'registrarCliente')['access']

    @property
    def tienda(self):
        return tienda()

    def crear_producto(self, codigo, nombre='Producto', precio=100, **extra):
        return crear_producto(codigo, nombre, precio, **extra)

    def dar_stock(self, producto, cantidad, almacen=None, minimo=0):
        return ControlProducto.objects.create(
            producto=producto, almacen=almacen or self.tienda, stock_actual=cantidad, stock_minimo=minimo
        )

    def stock(self, producto, almacen=None):
        control = ControlProducto.objects.filter(producto=producto, almacen=almacen or self.tienda).first()
        return control.stock_actual if control else None


def cargar_datos_iniciales():
    call_command('seed_inicial', stdout=io.StringIO())
    Almacen.objects.filter(es_tienda=True).update(latitud=TIENDA_LAT, longitud=TIENDA_LNG)


CONFIG_PRUEBAS = override_settings(
    MEDIA_ROOT=MEDIA_PRUEBAS,
    PASSWORD_HASHERS=['django.contrib.auth.hashers.MD5PasswordHasher'],  # rápido: solo para pruebas
    # Sin Libélula: las pruebas nunca llaman a la pasarela real (las de Libélula la simulan)
    LIBELULA={'APP_KEY': '', 'API_URL': 'https://api.libelula.bo/rest/deuda/registrar', 'CALLBACK_URL': ''},
)


@CONFIG_PRUEBAS
class ApiTestCase(ApiMixin, TestCase):
    """Cada prueba corre en una transacción que se revierte; los datos del seed se cargan una vez por clase."""

    @classmethod
    def setUpTestData(cls):
        cargar_datos_iniciales()

    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(MEDIA_PRUEBAS, ignore_errors=True)


@CONFIG_PRUEBAS
class ConcurrenciaTestCase(ApiMixin, TransactionTestCase):
    """Para pruebas con hilos: necesitan commits reales (cada hilo usa su propia conexión)."""

    def setUp(self):
        cargar_datos_iniciales()
