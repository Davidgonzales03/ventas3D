from decimal import Decimal

import strawberry
import strawberry_django
from django.db.models import Q

from apps.core.enums import DepartamentoEnum
from apps.core.graphql import autenticado, con_permiso, datos_de_input, usuario_actual
from apps.core.jwt import REFRESH, generar_tokens, usuario_desde_token

from . import services
from .models import Cliente, Usuario
from .types import AuthPayload, ClienteType, UsuarioType


def _payload(usuario):
    return AuthPayload(usuario=usuario, **generar_tokens(usuario))


# ---------------------------------------------------------------- Inputs

@strawberry.input
class RegistroClienteInput:
    nombre: str
    apellido: str
    correo: str
    password: str
    celular: str
    ci: str | None = None
    departamento: DepartamentoEnum | None = None
    ciudad: str | None = None
    direccion: str | None = None


@strawberry.input
class PerfilClienteInput:
    nombre: str | None = None
    apellido: str | None = None
    ci: str | None = None
    celular: str | None = None
    departamento: DepartamentoEnum | None = None
    ciudad: str | None = None
    direccion: str | None = None
    latitud: Decimal | None = None
    longitud: Decimal | None = None


@strawberry.input
class CrearUsuarioInput:
    nombre_completo: str
    username: str
    correo: str
    password: str
    roles_ids: list[strawberry.ID] = strawberry.field(default_factory=list)


@strawberry.input
class ActualizarUsuarioInput:
    nombre_completo: str | None = None
    username: str | None = None
    correo: str | None = None
    password: str | None = None


# ---------------------------------------------------------------- Queries

@strawberry.type
class Query:
    @strawberry_django.field(description='Usuario de la sesión actual (null si no inició sesión)')
    def me(self, info: strawberry.Info) -> UsuarioType | None:
        usuario = usuario_actual(info)
        return usuario if usuario.is_authenticated else None

    @strawberry_django.field(extensions=con_permiso('usuarios.view_usuario'))
    def usuarios(self, busqueda: str | None = None, activo: bool | None = None) -> list[UsuarioType]:
        qs = Usuario.objects.filter(is_staff=True)
        if busqueda:
            qs = qs.filter(
                Q(nombre_completo__icontains=busqueda) | Q(username__icontains=busqueda) | Q(email__icontains=busqueda)
            )
        if activo is not None:
            qs = qs.filter(is_active=activo)
        return qs

    @strawberry_django.field(extensions=con_permiso('usuarios.view_usuario'))
    def usuario(self, id: strawberry.ID) -> UsuarioType | None:
        return Usuario.objects.filter(pk=id, is_staff=True).first()

    @strawberry_django.field(extensions=con_permiso('usuarios.view_cliente'))
    def clientes(self, busqueda: str | None = None) -> list[ClienteType]:
        qs = Cliente.objects.select_related('usuario')
        if busqueda:
            qs = qs.filter(
                Q(nombre__icontains=busqueda)
                | Q(apellido__icontains=busqueda)
                | Q(ci__icontains=busqueda)
                | Q(usuario__email__icontains=busqueda)
            )
        return qs


# ---------------------------------------------------------------- Mutations

@strawberry.type
class Mutation:
    @strawberry_django.mutation(description='Inicia sesión con nombre de usuario o correo')
    def login(self, identificador: str, password: str) -> AuthPayload:
        return _payload(services.autenticar(identificador, password))

    @strawberry_django.mutation(description='Renueva el access token usando el refresh token')
    def refrescar_token(self, refresh: str) -> AuthPayload:
        return _payload(usuario_desde_token(refresh, REFRESH))

    @strawberry_django.mutation(description='Crea la cuenta de un cliente desde la tienda y deja la sesión iniciada')
    def registrar_cliente(self, datos: RegistroClienteInput) -> AuthPayload:
        return _payload(services.registrar_cliente(datos_de_input(datos)))

    @strawberry_django.mutation(description='Envía al correo el enlace para elegir una contraseña nueva (responde igual si el correo no existe)')
    def solicitar_recuperacion(self, correo: str) -> bool:
        return services.solicitar_recuperacion(correo)

    @strawberry_django.mutation(description='Fija la contraseña nueva con el enlace del correo y deja la sesión iniciada')
    def restablecer_password(self, uid: str, token: str, nueva: str) -> AuthPayload:
        return _payload(services.restablecer_password(uid, token, nueva))

    @strawberry_django.mutation(extensions=autenticado())
    def actualizar_mi_perfil(self, info: strawberry.Info, datos: PerfilClienteInput) -> UsuarioType:
        return services.actualizar_mi_perfil(usuario_actual(info), datos_de_input(datos))

    @strawberry_django.mutation(
        extensions=autenticado(),
        description='Cambia la contraseña y devuelve tokens nuevos (los anteriores dejan de servir)',
    )
    def cambiar_password(self, info: strawberry.Info, actual: str, nueva: str) -> AuthPayload:
        return _payload(services.cambiar_password(usuario_actual(info), actual, nueva))

    @strawberry_django.mutation(extensions=con_permiso('usuarios.add_usuario'))
    def crear_usuario(self, info: strawberry.Info, datos: CrearUsuarioInput) -> UsuarioType:
        return services.crear_usuario(usuario_actual(info), datos_de_input(datos))

    @strawberry_django.mutation(extensions=con_permiso('usuarios.change_usuario'))
    def actualizar_usuario(self, info: strawberry.Info, id: strawberry.ID, datos: ActualizarUsuarioInput) -> UsuarioType:
        return services.actualizar_usuario(usuario_actual(info), id, datos_de_input(datos))

    @strawberry_django.mutation(extensions=con_permiso('usuarios.change_usuario'))
    def asignar_roles_usuario(
        self, info: strawberry.Info, id: strawberry.ID, roles_ids: list[strawberry.ID]
    ) -> UsuarioType:
        return services.asignar_roles(usuario_actual(info), id, roles_ids)

    @strawberry_django.mutation(extensions=con_permiso('usuarios.change_usuario'))
    def cambiar_estado_usuario(self, info: strawberry.Info, id: strawberry.ID, activo: bool) -> UsuarioType:
        return services.cambiar_estado_usuario(usuario_actual(info), id, activo)

    @strawberry_django.mutation(extensions=con_permiso('usuarios.change_cliente'))
    def cambiar_estado_cliente(self, id: strawberry.ID, activo: bool) -> ClienteType:
        return services.cambiar_estado_cliente(id, activo)
