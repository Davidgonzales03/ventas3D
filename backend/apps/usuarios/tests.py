import re
from datetime import datetime, timedelta
from unittest import mock

from django.contrib.auth.models import Group
from django.contrib.auth.tokens import PasswordResetTokenGenerator
from django.core import mail

from apps.core.testing import CLAVE, LOGIN, REGISTRO, ApiTestCase
from apps.usuarios.models import Usuario

ME = '{ me { username nombreCompleto esAdministrador roles { nombre } } }'
CREAR_USUARIO = '''mutation($d:CrearUsuarioInput!){ crearUsuario(datos:$d){ id correo roles{ nombre } permisos } }'''
ASIGNAR_ROLES = 'mutation($id:ID!,$r:[ID!]!){ asignarRolesUsuario(id:$id, rolesIds:$r){ id roles{ nombre } } }'


class AutenticacionTests(ApiTestCase):
    def setUp(self):
        self.admin, self.token = self.crear_admin()

    def test_login_por_correo_y_por_usuario(self):
        for identificador in ('admin_prueba', 'ADMIN_PRUEBA@prueba.bo'):
            self.ok(self.gql(LOGIN, {'i': identificador, 'p': CLAVE}), 'login')

    def test_superusuario_queda_en_rol_administrador(self):
        me = self.ok(self.gql(ME, token=self.token), 'me')
        self.assertTrue(me['esAdministrador'])
        self.assertEqual([r['nombre'] for r in me['roles']], ['Administrador'])

    def test_login_incorrecto(self):
        self.assertEqual(self.error(self.gql(LOGIN, {'i': 'admin_prueba', 'p': 'mala'})), 'Usuario o contraseña incorrectos.')
        self.assertEqual(self.error(self.gql(LOGIN, {'i': 'nadie', 'p': 'x'})), 'Usuario o contraseña incorrectos.')

    def test_usuario_desactivado_no_inicia_sesion(self):
        Usuario.objects.filter(pk=self.admin.pk).update(is_active=False)
        self.assertError(self.gql(LOGIN, {'i': 'admin_prueba', 'p': CLAVE}), 'desactivada')

    def test_me_sin_token_es_null(self):
        self.assertIsNone(self.ok(self.gql(ME), 'me'))

    def test_refrescar_token(self):
        tokens = self.ok(self.gql(LOGIN, {'i': 'admin_prueba', 'p': CLAVE}), 'login')
        refrescar = 'mutation($t:String!){ refrescarToken(refresh:$t){ access } }'
        self.ok(self.gql(refrescar, {'t': tokens['refresh']}), 'refrescarToken')
        self.assertEqual(self.error(self.gql(refrescar, {'t': tokens['access']})), 'Token inválido.')

    def test_cambiar_password_invalida_tokens_anteriores(self):
        cliente = self.registrar_cliente('ana@cliente.bo')
        nuevo = self.ok(self.gql('mutation{ cambiarPassword(actual:"MiClave#2026", nueva:"OtraClave#2027"){ access } }', token=cliente), 'cambiarPassword')['access']
        self.assertIsNone(self.ok(self.gql(ME, token=cliente), 'me'))
        self.assertIsNotNone(self.ok(self.gql(ME, token=nuevo), 'me'))

    def test_cambiar_password_exige_la_actual(self):
        cliente = self.registrar_cliente('ana@cliente.bo')
        r = self.gql('mutation{ cambiarPassword(actual:"incorrecta", nueva:"OtraClave#2027"){ access } }', token=cliente)
        self.assertEqual(self.error(r), 'La contraseña actual no es correcta.')


class RegistroClienteTests(ApiTestCase):
    def test_registro_con_valores_por_defecto(self):
        r = self.gql('mutation($d:RegistroClienteInput!){ registrarCliente(datos:$d){ usuario{ esPersonal cliente{ departamento ciudad correo } } } }',
                     {'d': {'nombre': 'Ana', 'apellido': 'Rojas', 'correo': 'Ana@Cliente.bo', 'password': 'MiClave#2026', 'celular': '700'}})
        usuario = self.ok(r, 'registrarCliente')['usuario']
        self.assertFalse(usuario['esPersonal'])
        self.assertEqual(usuario['cliente'], {'departamento': 'SANTA_CRUZ', 'ciudad': 'Santa Cruz de la Sierra', 'correo': 'ana@cliente.bo'})

    def test_correo_duplicado_sin_importar_mayusculas(self):
        self.registrar_cliente('ana@cliente.bo')
        r = self.gql(REGISTRO, {'d': {'nombre': 'A', 'apellido': 'B', 'correo': 'ANA@cliente.bo', 'password': 'MiClave#2026', 'celular': '7'}})
        self.assertIn('Ya existe una cuenta con ese correo', self.error(r))

    def test_contrasena_debil_rechazada(self):
        r = self.gql(REGISTRO, {'d': {'nombre': 'A', 'apellido': 'B', 'correo': 'x@c.bo', 'password': '123', 'celular': '7'}})
        self.assertIn('demasiado corta', self.error(r))

    def test_actualizar_mi_perfil(self):
        cliente = self.registrar_cliente('ana@cliente.bo')
        r = self.gql('mutation{ actualizarMiPerfil(datos:{departamento:LA_PAZ, ciudad:"El Alto", apellido:"Rojas Paz", ci:""}){ nombreCompleto cliente{ departamento ci } } }', token=cliente)
        datos = self.ok(r, 'actualizarMiPerfil')
        self.assertEqual(datos['nombreCompleto'], 'Ana Rojas Paz')
        self.assertEqual(datos['cliente'], {'departamento': 'LA_PAZ', 'ci': None})

    def test_ci_duplicado_rechazado_pero_vacios_permitidos(self):
        a = self.registrar_cliente('a@c.bo')
        b = self.registrar_cliente('b@c.bo', nombre='Beto')
        self.ok(self.gql('mutation{ actualizarMiPerfil(datos:{ci:"1234567"}){ id } }', token=a), 'actualizarMiPerfil')
        self.assertIn('CI', self.error(self.gql('mutation{ actualizarMiPerfil(datos:{ci:"1234567"}){ id } }', token=b)))

    def test_cliente_no_ve_al_personal(self):
        cliente = self.registrar_cliente('ana@cliente.bo')
        self.assertSinPermiso(self.gql('{ usuarios { username } }', token=cliente))

    def test_vendedor_ve_clientes(self):
        self.registrar_cliente('ana@cliente.bo')
        _, vendedor = self.crear_personal('vera', 'Vendedor')
        clientes = self.ok(self.gql('{ clientes(busqueda:"rojas") { nombre correo activo } }', token=vendedor), 'clientes')
        self.assertEqual(clientes, [{'nombre': 'Ana', 'correo': 'ana@cliente.bo', 'activo': True}])


class GestionPersonalTests(ApiTestCase):
    def setUp(self):
        self.admin, self.token = self.crear_admin()
        self.rol = {g.name: str(g.pk) for g in Group.objects.all()}

    def crear_vendedor(self, token=None):
        datos = {'nombreCompleto': 'Vera Vendedora', 'username': 'vera', 'correo': 'VERA@prueba.bo',
                 'password': 'Ventas#2026x', 'rolesIds': [self.rol['Vendedor']]}
        return self.gql(CREAR_USUARIO, {'d': datos}, token or self.token)

    def test_crear_usuario_con_rol(self):
        usuario = self.ok(self.crear_vendedor(), 'crearUsuario')
        self.assertEqual(usuario['correo'], 'vera@prueba.bo')
        self.assertEqual(usuario['roles'], [{'nombre': 'Vendedor'}])
        self.assertIn('ventas.view_notaventa', usuario['permisos'])
        self.assertTrue(Usuario.objects.get(username='vera').is_staff)

    def test_contrasena_debil_rechazada_en_espanol(self):
        datos = {'nombreCompleto': 'X', 'username': 'x1', 'correo': 'x1@p.bo', 'password': '123', 'rolesIds': []}
        mensaje = self.error(self.gql(CREAR_USUARIO, {'d': datos}, self.token))
        self.assertIn('La contraseña es demasiado corta', mensaje)

    def test_vendedor_no_puede_crear_usuarios_ni_asignarse_administrador(self):
        vendedor_id = self.ok(self.crear_vendedor(), 'crearUsuario')['id']
        token_vendedor = self.login('vera', 'Ventas#2026x')
        self.assertSinPermiso(self.gql('mutation{ crearRol(datos:{nombre:"Hack"}){ id } }', token=token_vendedor))
        r = self.gql(ASIGNAR_ROLES, {'id': vendedor_id, 'r': [self.rol['Administrador']]}, token_vendedor)
        self.assertIsNotNone(r.get('errors'))
        self.assertFalse(Usuario.objects.get(username='vera').groups.filter(name='Administrador').exists())

    def test_no_puede_desactivarse_a_si_mismo(self):
        r = self.gql('mutation($id:ID!){ cambiarEstadoUsuario(id:$id, activo:false){ id } }', {'id': self.admin.pk}, self.token)
        self.assertEqual(self.error(r), 'No puedes desactivar tu propia cuenta.')

    def test_no_se_quita_el_rol_al_ultimo_administrador(self):
        Usuario.objects.filter(pk=self.admin.pk).update(is_active=False)  # sin superusuario activo
        unico = Usuario.objects.create_user('unico', 'unico@p.bo', CLAVE, nombre_completo='Único Admin', is_staff=True)
        unico.groups.add(Group.objects.get(name='Administrador'))
        token = self.login('unico')
        r = self.gql(ASIGNAR_ROLES, {'id': unico.pk, 'r': [self.rol['Vendedor']]}, token)
        self.assertIn('último administrador', self.error(r))

    def test_desactivar_usuario_impide_su_sesion(self):
        vendedor_id = self.ok(self.crear_vendedor(), 'crearUsuario')['id']
        token_vendedor = self.login('vera', 'Ventas#2026x')
        self.ok(self.gql('mutation($id:ID!){ cambiarEstadoUsuario(id:$id, activo:false){ activo } }', {'id': vendedor_id}, self.token), 'cambiarEstadoUsuario')
        self.assertIsNone(self.ok(self.gql(ME, token=token_vendedor), 'me'))


SOLICITAR = 'mutation($c:String!){ solicitarRecuperacion(correo:$c) }'
RESTABLECER = 'mutation($u:String!,$t:String!,$n:String!){ restablecerPassword(uid:$u, token:$t, nueva:$n){ access usuario{ id } } }'


class RecuperarPasswordTests(ApiTestCase):
    def setUp(self):
        self.registrar_cliente(correo='ana@prueba.bo')
        mail.outbox.clear()

    def enlace(self):
        """uid y token del enlace que llegó por correo."""
        self.assertEqual(len(mail.outbox), 1)
        cuerpo = mail.outbox[0].body
        uid, token = re.search(r'/restablecer/([^/\s]+)/([^/\s]+)', cuerpo).groups()
        return uid, token

    def test_envia_el_enlace_y_permite_elegir_otra_contrasena(self):
        self.assertTrue(self.ok(self.gql(SOLICITAR, {'c': ' ANA@prueba.bo '}), 'solicitarRecuperacion'))
        correo = mail.outbox[0]
        self.assertEqual(correo.to, ['ana@prueba.bo'])
        self.assertIn('http://localhost:5173/restablecer/', correo.body)
        self.assertIn('Elegir contraseña nueva', correo.alternatives[0].content)
        uid, token = self.enlace()

        r = self.gql(RESTABLECER, {'u': uid, 't': token, 'n': 'OtraClave-2026'})
        self.assertTrue(self.ok(r, 'restablecerPassword')['access'], 'Queda con la sesión iniciada')
        self.ok(self.gql(LOGIN, {'i': 'ana@prueba.bo', 'p': 'OtraClave-2026'}), 'login')
        # El enlace se usa una sola vez
        self.assertError(self.gql(RESTABLECER, {'u': uid, 't': token, 'n': 'Tercera-Clave-99'}), 'no es válido')

    def test_correo_inexistente_responde_igual_y_no_envia_nada(self):
        self.assertTrue(self.ok(self.gql(SOLICITAR, {'c': 'nadie@prueba.bo'}), 'solicitarRecuperacion'))
        self.assertEqual(mail.outbox, [])

    def test_cuenta_desactivada_no_recibe_enlace(self):
        Usuario.objects.filter(email='ana@prueba.bo').update(is_active=False)
        self.ok(self.gql(SOLICITAR, {'c': 'ana@prueba.bo'}), 'solicitarRecuperacion')
        self.assertEqual(mail.outbox, [])

    def test_enlace_alterado_o_contrasena_debil(self):
        self.gql(SOLICITAR, {'c': 'ana@prueba.bo'})
        uid, token = self.enlace()
        self.assertError(self.gql(RESTABLECER, {'u': uid, 't': token[:-2] + 'xx', 'n': 'OtraClave-2026'}), 'no es válido')
        self.assertError(self.gql(RESTABLECER, {'u': 'basura', 't': token, 'n': 'OtraClave-2026'}), 'no es válido')
        self.assertTrue(self.error(self.gql(RESTABLECER, {'u': uid, 't': token, 'n': '123'})))

    def test_enlace_vence(self):
        self.gql(SOLICITAR, {'c': 'ana@prueba.bo'})
        uid, token = self.enlace()
        dentro_de_dos_horas = datetime.now() + timedelta(hours=2)
        with mock.patch.object(PasswordResetTokenGenerator, '_now', return_value=dentro_de_dos_horas):
            self.assertError(self.gql(RESTABLECER, {'u': uid, 't': token, 'n': 'OtraClave-2026'}), 'venció')
