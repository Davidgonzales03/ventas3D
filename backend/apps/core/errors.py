from django.core.exceptions import NON_FIELD_ERRORS, ValidationError


class ErrorNegocio(Exception):
    """Error de una regla de negocio. Su mensaje se muestra tal cual al usuario en GraphQL."""


def mensaje_validacion(error, modelo=None):
    """Convierte un ValidationError de Django en un texto legible ('Campo: mensaje')."""
    if not hasattr(error, 'message_dict'):
        return ' '.join(error.messages)
    partes = []
    for campo, mensajes in error.message_dict.items():
        etiqueta = None
        if modelo is not None and campo != NON_FIELD_ERRORS:
            try:
                etiqueta = str(modelo._meta.get_field(campo).verbose_name)
                etiqueta = etiqueta[:1].upper() + etiqueta[1:]  # 'NIT' sigue siendo 'NIT'
            except Exception:
                etiqueta = campo
        for mensaje in mensajes:
            partes.append(f'{etiqueta}: {mensaje}' if etiqueta else mensaje)
    return ' '.join(partes)


def validar_modelo(instancia, **kwargs):
    """Ejecuta full_clean() y traduce los errores a ErrorNegocio."""
    try:
        instancia.full_clean(**kwargs)
    except ValidationError as error:
        raise ErrorNegocio(mensaje_validacion(error, instancia)) from error
