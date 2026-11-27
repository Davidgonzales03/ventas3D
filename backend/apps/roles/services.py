from django.contrib.auth.models import Group, Permission
from django.db import transaction
from django.db.models import Q

from apps.core.errors import ErrorNegocio

from .models import RolDetalle

ROL_ADMINISTRADOR = 'Administrador'

# Apps cuyos permisos se pueden asignar a un rol, con el nombre del módulo que ve el usuario
MODULOS = {
    'usuarios': 'Usuarios y clientes',
    'auth': 'Roles y permisos',
    'catalogo': 'Catálogo',
    'inventario': 'Inventario',
    'compras': 'Compras',
    'ventas': 'Ventas y preventas',
    'pagos': 'Pagos',
    'entregas': 'Entregas',
    'reportes': 'Reportes',
}

ACCIONES = {'add': 'Crear', 'change': 'Editar', 'delete': 'Eliminar', 'view': 'Ver'}

# Nombres que Django no trae en español o que en este sistema se llaman distinto
NOMBRES_MODELO = {'group': 'rol'}


def permisos_asignables():
    return (
        Permission.objects.select_related('content_type')
        .filter(content_type__app_label__in=MODULOS)
        # De la app auth solo interesan los roles (Group)
        .exclude(Q(content_type__app_label='auth') & ~Q(content_type__model='group'))
        .order_by('content_type__app_label', 'content_type__model', 'codename')
    )


def nombre_modulo(permiso):
    return MODULOS.get(permiso.content_type.app_label, permiso.content_type.app_label)


def nombre_permiso(permiso):
    """'add_producto' -> 'Crear producto'. Los permisos personalizados ya tienen nombre en español."""
    accion, _, modelo = permiso.codename.partition('_')
    if accion not in ACCIONES or modelo != permiso.content_type.model:
        return permiso.name
    clase = permiso.content_type.model_class()
    verbose = NOMBRES_MODELO.get(modelo) or (str(clase._meta.verbose_name) if clase else modelo)
    return f'{ACCIONES[accion]} {verbose}'


def es_rol_protegido(rol):
    try:
        return rol.detalle.es_protegido
    except RolDetalle.DoesNotExist:
        return False


def es_administrador(usuario):
    if not usuario.is_authenticated:
        return False
    return usuario.is_superuser or usuario.groups.filter(detalle__es_protegido=True).exists()


def asegurar_rol_administrador():
    """Crea el rol Administrador si no existe y le asigna TODOS los permisos del sistema."""
    rol, _ = Group.objects.get_or_create(name=ROL_ADMINISTRADOR)
    RolDetalle.objects.update_or_create(
        rol=rol,
        defaults={'es_protegido': True, 'descripcion': 'Acceso total al sistema. No se puede modificar.'},
    )
    rol.permissions.set(Permission.objects.all())
    return rol


def _validar_permisos(actor, permisos_ids):
    ids = set(permisos_ids)
    permisos = list(permisos_asignables().filter(pk__in=ids))
    if len(permisos) != len(ids):
        raise ErrorNegocio('Alguno de los permisos indicados no existe o no se puede asignar.')
    if not es_administrador(actor):
        propios = actor.get_all_permissions()
        if any(f'{p.content_type.app_label}.{p.codename}' not in propios for p in permisos):
            raise ErrorNegocio('No puedes otorgar permisos que tú mismo no tienes.')
    return permisos


def _validar_nombre(nombre, excluir_id=None):
    nombre = (nombre or '').strip()
    if not nombre:
        raise ErrorNegocio('El nombre del rol es obligatorio.')
    if len(nombre) > 150:
        raise ErrorNegocio('El nombre del rol no puede superar los 150 caracteres.')
    repetido = Group.objects.filter(name__iexact=nombre)
    if excluir_id is not None:
        repetido = repetido.exclude(pk=excluir_id)
    if repetido.exists():
        raise ErrorNegocio(f'Ya existe un rol llamado "{nombre}".')
    return nombre


def _obtener_rol_editable(rol_id):
    rol = Group.objects.filter(pk=rol_id).first()
    if rol is None:
        raise ErrorNegocio('El rol no existe.')
    if es_rol_protegido(rol):
        raise ErrorNegocio(f'El rol {rol.name} está protegido: no se puede modificar ni eliminar.')
    return rol


@transaction.atomic
def crear_rol(actor, nombre, descripcion='', permisos_ids=()):
    nombre = _validar_nombre(nombre)
    permisos = _validar_permisos(actor, permisos_ids)
    rol = Group.objects.create(name=nombre)
    RolDetalle.objects.create(rol=rol, descripcion=(descripcion or '').strip())
    rol.permissions.set(permisos)
    return rol


@transaction.atomic
def actualizar_rol(actor, rol_id, nombre=None, descripcion=None, permisos_ids=None):
    rol = _obtener_rol_editable(rol_id)
    if nombre is not None:
        rol.name = _validar_nombre(nombre, excluir_id=rol.pk)
        rol.save(update_fields=['name'])
    if descripcion is not None:
        RolDetalle.objects.update_or_create(rol=rol, defaults={'descripcion': descripcion.strip()})
    if permisos_ids is not None:
        rol.permissions.set(_validar_permisos(actor, permisos_ids))
    return rol


@transaction.atomic
def eliminar_rol(actor, rol_id):
    rol = _obtener_rol_editable(rol_id)
    if rol.user_set.exists():
        raise ErrorNegocio('No se puede eliminar un rol que tiene usuarios asignados. Reasígnalos primero.')
    rol.delete()
