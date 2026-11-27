"""Tipos GraphQL compartidos entre módulos."""

import strawberry


@strawberry.type
class UsuarioResumen:
    """Datos mínimos de quien registró, gestionó o anuló un documento."""

    id: strawberry.ID
    nombre_completo: str


def resumen_usuario(usuario):
    return UsuarioResumen(id=usuario.pk, nombre_completo=usuario.nombre_completo) if usuario else None
