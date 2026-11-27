"""Utilidades compartidas por los schemas GraphQL de cada módulo."""

import enum

import strawberry
from strawberry.extensions.field_extension import FieldExtension
from strawberry_django.permissions import HasPerm, IsAuthenticated

MENSAJE_SIN_SESION = 'Debes iniciar sesión.'
MENSAJE_SIN_PERMISO = 'No tienes permiso para realizar esta acción.'


def autenticado() -> list[FieldExtension]:
    """Extensiones para un campo que solo exige haber iniciado sesión."""
    return [IsAuthenticated(fail_silently=False, message=MENSAJE_SIN_SESION)]


def con_permiso(*permisos) -> list[FieldExtension]:
    """Extensiones para un campo que exige al menos uno de los permisos indicados ('app.codename')."""
    return [HasPerm(list(permisos), fail_silently=False, message=MENSAJE_SIN_PERMISO)]


def usuario_actual(info):
    return info.context.request.user


def _valor_plano(valor):
    if isinstance(valor, enum.Enum):
        return valor.value
    if isinstance(valor, list):
        return [_valor_plano(v) for v in valor]
    if hasattr(valor, '__strawberry_definition__'):
        return datos_de_input(valor)
    return valor


def datos_de_input(entrada):
    """Input de Strawberry -> dict, omitiendo los campos que no se enviaron (UNSET).

    Así una actualización solo toca los campos enviados, y enviar null limpia un campo opcional.
    """
    return {
        campo: _valor_plano(valor)
        for campo, valor in vars(entrada).items()
        if valor is not strawberry.UNSET
    }
