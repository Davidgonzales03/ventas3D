"""Emisión y validación de tokens JWT (access + refresh)."""

import uuid

import jwt
from django.conf import settings
from django.contrib.auth import get_user_model
from django.utils import timezone
from django.utils.crypto import constant_time_compare, salted_hmac

from .errors import ErrorNegocio

ACCESS = 'access'
REFRESH = 'refresh'


def _huella_password(usuario):
    # Si el usuario cambia su contraseña, la huella cambia y sus tokens anteriores dejan de servir
    return salted_hmac('jwt-password', usuario.password).hexdigest()[:16]


def _generar(usuario, tipo, duracion):
    ahora = timezone.now()
    payload = {
        'sub': str(usuario.pk),
        'tipo': tipo,
        'pwd': _huella_password(usuario),
        'iat': ahora,
        'exp': ahora + duracion,
        'jti': uuid.uuid4().hex,
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.JWT['ALGORITHM'])


def generar_tokens(usuario):
    return {
        'access': _generar(usuario, ACCESS, settings.JWT['ACCESS_TOKEN_LIFETIME']),
        'refresh': _generar(usuario, REFRESH, settings.JWT['REFRESH_TOKEN_LIFETIME']),
    }


def usuario_desde_token(token, tipo_esperado):
    """Devuelve el usuario dueño del token o lanza ErrorNegocio si no es válido."""
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.JWT['ALGORITHM']])
    except jwt.ExpiredSignatureError:
        raise ErrorNegocio('La sesión expiró, vuelve a iniciar sesión.')
    except jwt.InvalidTokenError:
        raise ErrorNegocio('Token inválido.')

    if payload.get('tipo') != tipo_esperado:
        raise ErrorNegocio('Token inválido.')

    Usuario = get_user_model()
    usuario = Usuario.objects.filter(pk=payload.get('sub'), is_active=True).first()
    if usuario is None or not constant_time_compare(payload.get('pwd', ''), _huella_password(usuario)):
        raise ErrorNegocio('La sesión ya no es válida, vuelve a iniciar sesión.')
    return usuario
