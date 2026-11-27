from django.contrib.auth.models import AnonymousUser
from django.utils.functional import SimpleLazyObject

from .errors import ErrorNegocio
from .jwt import ACCESS, usuario_desde_token

RUTA_GRAPHQL = '/graphql/'


def _usuario_jwt(request):
    cabecera = request.headers.get('Authorization', '')
    if not cabecera.startswith('Bearer '):
        return AnonymousUser()
    try:
        return usuario_desde_token(cabecera.removeprefix('Bearer ').strip(), ACCESS)
    except ErrorNegocio:
        return AnonymousUser()


class JWTAuthenticationMiddleware:
    """En /graphql/ el usuario sale únicamente del header Authorization: Bearer <token>.

    Se ignora la cookie de sesión del admin de Django para que la API no quede expuesta
    a CSRF (la vista de GraphQL no usa token CSRF porque se autentica por JWT).
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.path.startswith(RUTA_GRAPHQL):
            request.user = SimpleLazyObject(lambda: _usuario_jwt(request))
        return self.get_response(request)
