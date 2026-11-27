import strawberry
import strawberry_django
from django.contrib.auth.models import Group, Permission
from django.db.models import Count
from strawberry import auto

from . import services
from .models import RolDetalle


@strawberry_django.type(Permission, name='Permiso')
class PermisoType:
    id: auto
    codigo: str = strawberry_django.field(field_name='codename')

    @strawberry_django.field(
        select_related=['content_type'],
        description='Código completo para verificar en el frontend, p. ej. "catalogo.add_producto"',
    )
    def clave(self) -> str:
        return f'{self.content_type.app_label}.{self.codename}'

    @strawberry_django.field(select_related=['content_type'])
    def nombre(self) -> str:
        return services.nombre_permiso(self)

    @strawberry_django.field(select_related=['content_type'])
    def modulo(self) -> str:
        return services.nombre_modulo(self)


@strawberry.type
class ModuloPermisos:
    modulo: str
    permisos: list[PermisoType]


@strawberry_django.type(Group, name='Rol')
class RolType:
    id: auto
    nombre: str = strawberry_django.field(field_name='name')
    permisos: list[PermisoType] = strawberry_django.field(field_name='permissions')

    @strawberry_django.field(select_related=['detalle'])
    def descripcion(self) -> str:
        try:
            return self.detalle.descripcion
        except RolDetalle.DoesNotExist:
            return ''

    @strawberry_django.field(
        select_related=['detalle'],
        description='Los roles protegidos (Administrador) no se pueden editar ni eliminar',
    )
    def es_protegido(self) -> bool:
        return services.es_rol_protegido(self)

    cantidad_usuarios: int = strawberry_django.field(annotate=Count('user'))
