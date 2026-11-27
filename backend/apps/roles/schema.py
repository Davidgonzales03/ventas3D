from itertools import groupby

import strawberry
import strawberry_django
from django.contrib.auth.models import Group

from apps.core.graphql import con_permiso, usuario_actual

from . import services
from .types import ModuloPermisos, RolType


@strawberry.input
class CrearRolInput:
    nombre: str
    descripcion: str = ''
    permisos_ids: list[strawberry.ID] = strawberry.field(default_factory=list)


@strawberry.input
class ActualizarRolInput:
    nombre: str | None = None
    descripcion: str | None = None
    permisos_ids: list[strawberry.ID] | None = None


@strawberry.type
class Query:
    @strawberry_django.field(extensions=con_permiso('auth.view_group'))
    def roles(self) -> list[RolType]:
        return Group.objects.order_by('name')

    @strawberry_django.field(extensions=con_permiso('auth.view_group'))
    def rol(self, id: strawberry.ID) -> RolType | None:
        return Group.objects.filter(pk=id).first()

    @strawberry_django.field(
        extensions=con_permiso('auth.view_group'),
        description='Permisos asignables a un rol, agrupados por módulo',
    )
    def permisos_por_modulo(self) -> list[ModuloPermisos]:
        permisos = sorted(services.permisos_asignables(), key=services.nombre_modulo)
        return [
            ModuloPermisos(modulo=modulo, permisos=list(grupo))
            for modulo, grupo in groupby(permisos, key=services.nombre_modulo)
        ]


@strawberry.type
class Mutation:
    @strawberry_django.mutation(extensions=con_permiso('auth.add_group'))
    def crear_rol(self, info: strawberry.Info, datos: CrearRolInput) -> RolType:
        return services.crear_rol(usuario_actual(info), datos.nombre, datos.descripcion, datos.permisos_ids)

    @strawberry_django.mutation(extensions=con_permiso('auth.change_group'))
    def actualizar_rol(self, info: strawberry.Info, id: strawberry.ID, datos: ActualizarRolInput) -> RolType:
        return services.actualizar_rol(
            usuario_actual(info), id, datos.nombre, datos.descripcion, datos.permisos_ids
        )

    @strawberry_django.mutation(extensions=con_permiso('auth.delete_group'))
    def eliminar_rol(self, info: strawberry.Info, id: strawberry.ID) -> bool:
        services.eliminar_rol(usuario_actual(info), id)
        return True
