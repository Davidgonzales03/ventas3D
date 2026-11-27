from datetime import datetime
from decimal import Decimal

import strawberry
import strawberry_django
from strawberry import auto

from apps.core.enums import DepartamentoEnum
from apps.roles.services import es_administrador
from apps.roles.types import RolType

from .models import Cliente, Usuario


@strawberry_django.type(Cliente, name='Cliente')
class ClienteType:
    id: auto
    nombre: auto
    apellido: auto
    ci: auto
    celular: auto
    departamento: DepartamentoEnum
    ciudad: auto
    direccion: auto
    latitud: Decimal | None
    longitud: Decimal | None
    creado_en: auto

    @strawberry_django.field(only=['usuario__email'], select_related=['usuario'])
    def correo(self) -> str:
        return self.usuario.email

    @strawberry_django.field(only=['usuario__is_active'], select_related=['usuario'])
    def activo(self) -> bool:
        return self.usuario.is_active


@strawberry_django.type(Usuario, name='Usuario')
class UsuarioType:
    id: auto
    username: auto
    correo: str = strawberry_django.field(field_name='email')
    nombre_completo: auto
    activo: bool = strawberry_django.field(field_name='is_active')
    es_personal: bool = strawberry_django.field(field_name='is_staff')
    fecha_registro: datetime = strawberry_django.field(field_name='date_joined')
    ultimo_acceso: datetime | None = strawberry_django.field(field_name='last_login')
    roles: list[RolType] = strawberry_django.field(field_name='groups')

    @strawberry_django.field
    def cliente(self) -> ClienteType | None:
        try:
            return self.cliente
        except Cliente.DoesNotExist:
            return None

    @strawberry_django.field
    def es_administrador(self) -> bool:
        return es_administrador(self)

    @strawberry_django.field(description='Permisos efectivos ("app.codename") para mostrar u ocultar opciones del panel')
    def permisos(self) -> list[str]:
        return sorted(self.get_all_permissions())


@strawberry.type
class AuthPayload:
    access: str
    refresh: str
    usuario: UsuarioType
