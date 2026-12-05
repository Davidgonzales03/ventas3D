"""QR de cobro de la tienda (pago manual cuando Libélula no está configurada).

El cliente escanea el QR con la app de su banco, paga el monto exacto y sube el comprobante; la tienda lo revisa
en "Pagos en revisión". Hay un solo QR: se reemplaza desde el panel. Vencido, deja de mostrarse al cliente.
"""

from django.db import transaction
from django.utils import timezone

from apps.core.archivos import borrar_al_confirmar, reemplazar_archivo, validar_imagen
from apps.core.errors import ErrorNegocio

from . import libelula
from .models import QrCobro

DIAS_DE_AVISO = 7  # el panel avisa cuando falta esto o menos para que venza


def actual():
    return QrCobro.objects.select_related('usuario').first()


def vigente(qr):
    return qr.valido_hasta is None or timezone.localdate() <= qr.valido_hasta


def dias_para_vencer(qr):
    """Días que le quedan (0 = vence hoy, negativo = ya venció); None si no vence."""
    if qr.valido_hasta is None:
        return None
    return (qr.valido_hasta - timezone.localdate()).days


def para_cliente():
    """El QR que ve el cliente al pagar: solo si está vigente."""
    qr = actual()
    return qr if qr is not None and vigente(qr) else None


def necesita_atencion():
    """Para el aviso del panel: sin Libélula, falta el QR, ya venció o vence pronto."""
    if libelula.configurada():
        return False
    qr = actual()
    if qr is None:
        return True
    dias = dias_para_vencer(qr)
    return dias is not None and dias <= DIAS_DE_AVISO


@transaction.atomic
def guardar(usuario, titular, entidad='', valido_hasta=None, imagen=None):
    titular = (titular or '').strip()
    if len(titular) < 3:
        raise ErrorNegocio('Indica a nombre de quién está la cuenta (se muestra al cliente).')
    if valido_hasta is not None and valido_hasta < timezone.localdate():
        raise ErrorNegocio('La fecha de vencimiento ya pasó: genera un QR nuevo en la app de tu banco.')
    qr = QrCobro.objects.select_for_update().first() or QrCobro()
    anterior = None
    if imagen:
        validar_imagen(imagen, 'La imagen del QR')
        anterior = reemplazar_archivo(qr, 'imagen', imagen)
    elif not qr.imagen:
        raise ErrorNegocio('Sube la imagen del QR.')
    qr.titular = titular[:120]
    qr.entidad = (entidad or '').strip()[:60]
    qr.valido_hasta = valido_hasta
    qr.usuario = usuario
    qr.save()
    borrar_al_confirmar(anterior)
    return qr
