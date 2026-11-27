import logging

from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.db import connection
from django.http import JsonResponse
from django.urls import path
from django.views.decorators.csrf import csrf_exempt
from strawberry.django.views import GraphQLView

from apps.pagos import libelula

from .schema import schema

logger = logging.getLogger(__name__)

admin.site.site_header = 'VENTA-3D · Administración'
admin.site.site_title = 'VENTA-3D'



def salud(request):
    """Para el healthcheck de Docker: responde si Django y la base de datos están vivos."""
    with connection.cursor() as cursor:
        cursor.execute('SELECT 1')
    return JsonResponse({'estado': 'ok'})


def pago_exitoso_libelula(request):
    """Libélula avisa aquí que se pagó una deuda (?transaction_id=…). El pago se confirma consultando su API."""
    try:
        encontrada = libelula.aviso_pago_exitoso(request.GET.get('transaction_id', ''))
    except Exception:  # Libélula no debe recibir errores 500 por un problema nuestro: se registra y se responde
        logger.exception('Error al procesar el aviso de Libélula')
        encontrada = False
    return JsonResponse({'recibido': encontrada})


urlpatterns = [
    path('salud/', salud),
    path('pagos/libelula/pago-exitoso', pago_exitoso_libelula),
    path('admin/', admin.site.urls),
    # Sin CSRF porque la API se autentica con JWT (ver apps.core.middleware)
    path(
        'graphql/',
        csrf_exempt(
            GraphQLView.as_view(
                schema=schema,
                graphql_ide='graphiql' if settings.DEBUG else None,
                multipart_uploads_enabled=True,
            )
        ),
    ),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
