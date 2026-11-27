from django.contrib.auth.models import Group, Permission

from apps.core.testing import ApiTestCase
from apps.roles.models import RolDetalle

ROLES = '{ roles { id nombre esProtegido cantidadUsuarios permisos { clave } } }'
PERMISOS = '{ permisosPorModulo { modulo permisos { id clave nombre } } }'
CREAR_ROL = 'mutation($n:String!,$p:[ID!]!){ crearRol(datos:{nombre:$n, descripcion:"Prueba", permisosIds:$p}){ id nombre descripcion permisos{ clave } } }'


class RolesTests(ApiTestCase):
    def setUp(self):
        _, self.token = self.crear_admin()

    def permisos(self):
        return {m['modulo']: m['permisos'] for m in self.ok(self.gql(PERMISOS, token=self.token), 'permisosPorModulo')}

    def test_roles_sembrados_y_administrador_protegido(self):
        roles = {r['nombre']: r for r in self.ok(self.gql(ROLES, token=self.token), 'roles')}
        self.assertEqual(set(roles), {'Administrador', 'Vendedor', 'Almacenero', 'Repartidor'})
        self.assertTrue(roles['Administrador']['esProtegido'])
        self.assertFalse(roles['Vendedor']['esProtegido'])
        self.assertEqual(roles['Administrador']['cantidadUsuarios'], 1)

    def test_administrador_tiene_todos_los_permisos(self):
        self.assertEqual(Group.objects.get(name='Administrador').permissions.count(), Permission.objects.count())

    def test_permisos_agrupados_y_en_espanol(self):
        permisos = self.permisos()
        self.assertIn('Reportes', permisos)
        nombres_pagos = [p['nombre'] for p in permisos['Pagos']]
        self.assertIn('Verificar o rechazar pagos', nombres_pagos)
        self.assertIn('Crear pago', nombres_pagos)
        self.assertIn('Crear rol', [p['nombre'] for p in permisos['Roles y permisos']])

    def test_sin_token_no_hay_roles(self):
        self.assertSinPermiso(self.gql(ROLES))

    def test_administrador_no_se_edita_ni_elimina(self):
        admin_id = Group.objects.get(name='Administrador').pk
        r = self.gql('mutation($id:ID!){ actualizarRol(id:$id, datos:{descripcion:"x"}){ nombre } }', {'id': admin_id}, self.token)
        self.assertIn('protegido', self.error(r))
        self.assertIn('protegido', self.error(self.gql('mutation($id:ID!){ eliminarRol(id:$id) }', {'id': admin_id}, self.token)))

    def test_crear_editar_y_eliminar_rol(self):
        ids_pagos = [p['id'] for p in self.permisos()['Pagos']]
        rol = self.ok(self.gql(CREAR_ROL, {'n': 'Cajero', 'p': ids_pagos}, self.token), 'crearRol')
        self.assertEqual(len(rol['permisos']), len(ids_pagos))
        editado = self.ok(self.gql('mutation($id:ID!){ actualizarRol(id:$id, datos:{nombre:"Caja", permisosIds:[]}){ nombre permisos{ clave } } }', {'id': rol['id']}, self.token), 'actualizarRol')
        self.assertEqual(editado, {'nombre': 'Caja', 'permisos': []})
        self.assertTrue(self.ok(self.gql('mutation($id:ID!){ eliminarRol(id:$id) }', {'id': rol['id']}, self.token), 'eliminarRol'))
        self.assertFalse(RolDetalle.objects.filter(rol_id=rol['id']).exists())

    def test_nombre_duplicado_sin_importar_mayusculas(self):
        self.assertIn('Ya existe', self.error(self.gql(CREAR_ROL, {'n': 'vendedor', 'p': []}, self.token)))

    def test_no_se_elimina_rol_con_usuarios(self):
        self.crear_personal('vera', 'Vendedor')
        r = self.gql('mutation($id:ID!){ eliminarRol(id:$id) }', {'id': Group.objects.get(name='Vendedor').pk}, self.token)
        self.assertIn('usuarios asignados', self.error(r))

    def test_no_se_otorgan_permisos_que_uno_no_tiene(self):
        supervisor = Group.objects.create(name='Supervisor')
        supervisor.permissions.set(Permission.objects.filter(content_type__app_label='auth', codename__in=['add_group', 'view_group']))
        usuario, token = self.crear_personal('sofia', 'Vendedor')
        usuario.groups.add(supervisor)
        borrar_producto = Permission.objects.get(codename='delete_producto')
        r = self.gql(CREAR_ROL, {'n': 'Escalada', 'p': [borrar_producto.pk]}, token)
        self.assertEqual(self.error(r), 'No puedes otorgar permisos que tú mismo no tienes.')
        ver_ventas = Permission.objects.get(codename='view_notaventa')  # este sí lo tiene como Vendedor
        self.ok(self.gql(CREAR_ROL, {'n': 'Consulta', 'p': [ver_ventas.pk]}, token), 'crearRol')
